//! City battles: the marching army against the target city's troops, officers and walls.
//!
//! [`powers`] is the expected strength of both sides (the AI plans with it), [`auto_resolve`]
//! adds the random spread and decides the battle, [`apply`] carries out any outcome — one from
//! [`auto_resolve`] or one the tactical battle produced — on the state.

use crate::rules::{roll, share, stamina_factor};
use crate::state::{GameState, Status};
use crate::world::World;
use crate::Id;
use hero_core::abilities::{Abilities, ATTACK_RAW_MAX, DEFENSE_RAW_MAX, STRATEGY_RAW_MAX};
use serde::{Deserialize, Serialize};

/// An army on the march; its troops have already left `from`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BattleSetup {
    pub faction: Id,
    pub from: Id,
    pub target: Id,
    pub officers: Vec<Id>,
    pub troops: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Powers {
    pub attack: f64,
    pub defense: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BattleOutcome {
    pub attacker_won: bool,
    pub attacker_losses: i32,
    pub defender_losses: i32,
}

/// What [`apply`] did.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BattleReport {
    pub setup: BattleSetup,
    /// The city's owner when the battle was fought (`None`: local defenders).
    pub defender: Option<Id>,
    pub outcome: BattleOutcome,
    pub captured: Vec<Id>,
    pub injured: Vec<Id>,
    /// Defending officers that fell back to a neighbouring city of their faction.
    pub retreated: Vec<(Id, Id)>,
}

/// The officers defending a city: those of its owner stationed there and fit to fight.
pub fn defenders(state: &GameState, city: &str) -> Vec<Id> {
    match &state.cities[city].owner {
        Some(owner) => state
            .officers_in(owner, city)
            .filter(|id| state.officers[*id].is_active())
            .cloned()
            .collect(),
        None => Vec::new(),
    }
}

/// Mean of the three highest values (0 for none).
fn top3_mean(mut values: Vec<i32>) -> f64 {
    values.sort_unstable_by(|a, b| b.cmp(a));
    values.truncate(3);
    if values.is_empty() {
        0.0
    } else {
        values.iter().map(|&v| v as f64).sum::<f64>() / values.len() as f64
    }
}

fn best(officers: &[&Abilities], f: impl Fn(&Abilities) -> i32) -> i32 {
    officers.iter().map(|a| f(a)).max().unwrap_or(0)
}

/// Expected strength of both sides, without the random spread.
pub fn powers(world: &World, state: &GameState, setup: &BattleSetup) -> Powers {
    let b = &world.balance.battle;
    let city = &state.cities[&setup.target];
    let attackers: Vec<&Abilities> = setup.officers.iter().map(|o| world.abilities(o)).collect();
    let defending = defenders(state, &setup.target);
    let defenders: Vec<&Abilities> = defending.iter().map(|o| world.abilities(o)).collect();

    let attack_officers =
        top3_mean(attackers.iter().map(|a| a.attack_raw()).collect()) / ATTACK_RAW_MAX as f64;
    let defense_officers =
        top3_mean(defenders.iter().map(|a| a.defense_raw()).collect()) / DEFENSE_RAW_MAX as f64;
    let mut attack = setup.troops.max(0) as f64 * (1.0 + b.officer_attack * attack_officers);
    let mut defense = city.troops.max(0) as f64 * (1.0 + b.officer_defense * defense_officers);

    let mut wall = share(city.defense) * b.wall;
    if b.science_worlds.contains(&state.world) {
        wall *= (1.0 - share(best(&attackers, |a| a.science)) * b.siege).max(0.0);
    }
    defense *= 1.0 + wall;
    if b.magic_worlds.contains(&state.world) {
        attack *= 1.0 + share(best(&attackers, |a| a.magic)) * b.magic;
        defense *= 1.0 + share(best(&defenders, |a| a.magic)) * b.magic;
    }
    let edge = (best(&attackers, Abilities::strategy_raw)
        - best(&defenders, Abilities::strategy_raw)) as f64
        / STRATEGY_RAW_MAX as f64
        * b.strategy;
    if edge > 0.0 {
        defense *= 1.0 - edge;
    } else {
        attack *= 1.0 + edge;
    }
    Powers { attack, defense }
}

/// Decide a battle by formula: each side's power varies by ±`battle.spread` percent.
pub fn auto_resolve(world: &World, state: &mut GameState, setup: &BattleSetup) -> BattleOutcome {
    let b = &world.balance.battle;
    let expected = powers(world, state, setup);
    let defender_troops = state.cities[&setup.target].troops.max(0);
    if defender_troops == 0 && defenders(state, &setup.target).is_empty() {
        return BattleOutcome {
            attacker_won: true,
            attacker_losses: 0,
            defender_losses: 0,
        };
    }
    let mut vary = |p: f64| p * (100 + state.rng.range(-b.spread, b.spread)) as f64 / 100.0;
    let attack = vary(expected.attack);
    let defense = vary(expected.defense);
    let attacker_won = attack > defense;
    let (winner_troops, winner_power, loser_troops, loser_power) = if attacker_won {
        (setup.troops, attack, defender_troops, defense)
    } else {
        (defender_troops, defense, setup.troops, attack)
    };
    let pressure = if winner_power > 0.0 {
        (loser_power / winner_power).min(1.0)
    } else {
        1.0
    };
    let winner_losses = (winner_troops as f64 * b.winner_loss * pressure).floor() as i32;
    let loser_losses = (loser_troops as f64 * b.loser_loss).ceil() as i32;
    let (attacker_losses, defender_losses) = if attacker_won {
        (winner_losses, loser_losses)
    } else {
        (loser_losses, winner_losses)
    };
    BattleOutcome {
        attacker_won,
        attacker_losses: attacker_losses.min(setup.troops),
        defender_losses: defender_losses.min(defender_troops),
    }
}

/// A neighbouring city of `faction` a defeated officer of `from` can fall back to (the one with
/// the most troops, then by id).
fn retreat_city(world: &World, state: &GameState, faction: &str, from: &str) -> Option<Id> {
    world
        .neighbors(from)
        .filter(|n| state.cities[*n].owner.as_deref() == Some(faction))
        .max_by_key(|n| (state.cities[*n].troops, std::cmp::Reverse((*n).clone())))
        .cloned()
}

/// Carry out `outcome` on the state: losses, the city changing hands, captures, retreats,
/// injuries and the loyalty penalty of the losing side. Leaders and fallen factions are settled
/// afterwards by [`crate::turn::settle_factions`].
pub fn apply(
    world: &World,
    state: &mut GameState,
    setup: &BattleSetup,
    outcome: &BattleOutcome,
) -> BattleReport {
    let b = &world.balance.battle;
    let target = setup.target.clone();
    let defender = state.cities[&target].owner.clone();
    let defending: Vec<Id> = match &defender {
        Some(owner) => state.officers_in(owner, &target).cloned().collect(),
        None => Vec::new(),
    };
    let mut report = BattleReport {
        setup: setup.clone(),
        defender: defender.clone(),
        outcome: outcome.clone(),
        captured: Vec::new(),
        injured: Vec::new(),
        retreated: Vec::new(),
    };
    let survivors = (setup.troops - outcome.attacker_losses).max(0);
    {
        let city = state.cities.get_mut(&target).expect("battle target exists");
        city.troops = (city.troops - outcome.defender_losses).max(0);
    }

    let losers: Vec<Id> = if outcome.attacker_won {
        defending.clone()
    } else {
        setup.officers.clone()
    };
    if outcome.attacker_won {
        // Captives the old owner held here go free.
        if let Some(owner) = &defender {
            let freed: Vec<Id> = state.captives_in(owner, &target).cloned().collect();
            for id in freed {
                let o = state.officers.get_mut(&id).expect("captive exists");
                o.city = None;
                o.status = Status::Active;
            }
        }
        for id in &defending {
            let stamina = world.abilities(id).stamina;
            let owner = defender
                .as_deref()
                .expect("defending officers have an owner");
            let fallback = retreat_city(world, state, owner, &target);
            let caught = roll(
                &mut state.rng,
                b.capture as f64 / 100.0 * stamina_factor(b.stamina_relief, stamina),
            );
            let o = state.officers.get_mut(id).expect("defender exists");
            match fallback {
                Some(to) if !caught => {
                    o.city = Some(to.clone());
                    report.retreated.push((id.clone(), to));
                }
                _ => {
                    o.faction = None;
                    o.status = Status::Captive {
                        holder: setup.faction.clone(),
                    };
                    o.acted = true;
                    report.captured.push(id.clone());
                }
            }
        }
        let city = state.cities.get_mut(&target).expect("battle target exists");
        city.owner = Some(setup.faction.clone());
        city.troops = survivors;
        city.support = (city.support - b.capture_support_loss).max(0);
        for id in &setup.officers {
            state.officers.get_mut(id).expect("attacker exists").city = Some(target.clone());
        }
    } else {
        let home = if state.cities[&setup.from].owner.as_deref() == Some(setup.faction.as_str()) {
            Some(setup.from.clone())
        } else {
            retreat_city(world, state, &setup.faction, &target)
                .or_else(|| state.cities_of(&setup.faction).next().cloned())
        };
        match home {
            Some(home) => {
                state.cities.get_mut(&home).expect("home exists").troops += survivors;
                for id in &setup.officers {
                    state.officers.get_mut(id).expect("attacker exists").city = Some(home.clone());
                }
            }
            None => {
                // The faction has no city left to return to: the army disbands.
                for id in &setup.officers {
                    let o = state.officers.get_mut(id).expect("attacker exists");
                    o.faction = None;
                    o.city = None;
                }
            }
        }
    }

    for id in losers {
        let stamina = world.abilities(&id).stamina;
        let o = &state.officers[&id];
        if o.is_captive() || o.faction.is_none() {
            continue;
        }
        let chance = b.injury as f64 / 100.0 * stamina_factor(b.stamina_relief, stamina);
        let hurt = roll(&mut state.rng, chance);
        let turns = (b.injury_turns as f64 * stamina_factor(b.stamina_relief, stamina))
            .ceil()
            .max(1.0) as u32;
        let o = state.officers.get_mut(&id).expect("loser exists");
        o.loyalty = (o.loyalty - world.balance.loyalty.defeat_penalty).max(0);
        if hurt {
            o.status = Status::Injured { turns };
            report.injured.push(id.clone());
        }
    }
    report
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    fn march(
        state: &mut GameState,
        faction: &str,
        from: &str,
        target: &str,
        officers: &[&str],
        troops: i32,
    ) -> BattleSetup {
        state.cities.get_mut(from).unwrap().troops -= troops;
        BattleSetup {
            faction: faction.into(),
            from: from.into(),
            target: target.into(),
            officers: officers.iter().map(|s| s.to_string()).collect(),
            troops,
        }
    }

    #[test]
    fn walls_and_officers_strengthen_the_defense() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        state.cities.get_mut("c").unwrap().troops = 5_000;
        let setup = march(&mut state, "wei", "a", "c", &["cao"], 5_000);
        let open = powers(&world, &state, &setup);
        state.cities.get_mut("c").unwrap().defense = 999;
        let walled = powers(&world, &state, &setup);
        assert!(walled.defense > open.defense);
        assert!(
            open.attack > 5_000.0,
            "an officer adds to the troops' power"
        );
    }

    #[test]
    fn science_weakens_walls_only_in_science_worlds() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        state.cities.get_mut("c").unwrap().defense = 999;
        let setup = march(&mut state, "wei", "a", "c", &["xun"], 3_000);
        state.world = 1;
        let science = powers(&world, &state, &setup).defense;
        state.world = 3;
        let fantasy = powers(&world, &state, &setup).defense;
        assert!(science < fantasy, "xun's 과학 counts in a science world");
    }

    #[test]
    fn winning_takes_the_city_and_defenders_retreat_or_are_captured() {
        let world = testkit::world();
        let mut state = world.new_game(5, None).unwrap();
        // Shu holds d; wei attacks from c, which it now holds.
        state.cities.get_mut("c").unwrap().owner = Some("wei".into());
        state.cities.get_mut("c").unwrap().troops = 20_000;
        state.cities.get_mut("e").unwrap().owner = Some("shu".into());
        state.cities.get_mut("d").unwrap().troops = 100;
        let setup = march(&mut state, "wei", "c", "d", &["cao", "xun"], 20_000);
        let outcome = auto_resolve(&world, &mut state, &setup);
        assert!(outcome.attacker_won);
        let report = apply(&world, &mut state, &setup, &outcome);
        assert_eq!(state.cities["d"].owner.as_deref(), Some("wei"));
        assert_eq!(state.officers["cao"].city.as_deref(), Some("d"));
        let defenders = ["liu", "guan"];
        for id in defenders {
            let captured = report.captured.iter().any(|c| c == id);
            let retreated = report.retreated.iter().any(|(c, _)| c == id);
            assert!(captured ^ retreated, "{id} is either captured or gone");
            // d's only other neighbour is c (wei), so there is nowhere to go.
            assert!(captured, "{id}");
            assert!(state.officers[id].is_captive());
        }
    }

    #[test]
    fn a_failed_attack_returns_home() {
        let world = testkit::world();
        let mut state = world.new_game(2, None).unwrap();
        state.cities.get_mut("c").unwrap().troops = 50_000;
        let setup = march(&mut state, "wei", "a", "b", &["cao"], 100);
        state.cities.get_mut("b").unwrap().troops = 50_000;
        let home_before = state.cities["a"].troops;
        let outcome = auto_resolve(&world, &mut state, &setup);
        assert!(!outcome.attacker_won);
        apply(&world, &mut state, &setup, &outcome);
        assert_eq!(state.cities["b"].owner, None);
        assert_eq!(state.officers["cao"].city.as_deref(), Some("a"));
        assert!(state.cities["a"].troops >= home_before);
        assert!(state.officers["cao"].loyalty < 100);
    }

    #[test]
    fn empty_cities_fall_without_a_fight() {
        let world = testkit::world();
        let mut state = world.new_game(2, None).unwrap();
        state.cities.get_mut("b").unwrap().troops = 0;
        let setup = march(&mut state, "wei", "a", "b", &["xun"], 10);
        let outcome = auto_resolve(&world, &mut state, &setup);
        assert_eq!(
            outcome,
            BattleOutcome {
                attacker_won: true,
                attacker_losses: 0,
                defender_losses: 0
            }
        );
    }
}
