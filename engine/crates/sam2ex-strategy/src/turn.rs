//! One turn: the factions' orders in fixed phases, battles, settlement and the end check.
//!
//! ```text
//! begin_turn → execute_orders (domestic → diplomacy (nothing yet) → movement → marches)
//!            → resolve_battles (each march: auto_resolve or a tactical battle) → settle → end_turn
//! ```
//! [`play_turn`] runs the whole sequence with every battle decided by formula. The game runs
//! the steps itself so it can stop at a battle the player fights on the tactical map.
//!
//! Within a phase the factions take turns in an order shuffled every turn (no faction always
//! moves first); a faction's commands run in the order it gave them.

use crate::battle::{self, BattleOutcome, BattleReport, BattleSetup};
use crate::command::{self, Command, CommandError, Focus, Phase};
use crate::rules::{self, roll};
use crate::state::{GameState, Status};
use crate::world::World;
use crate::Id;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Commands per faction for one turn.
pub type Orders = BTreeMap<Id, Vec<Command>>;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    Rejected {
        faction: Id,
        command: Command,
        reason: CommandError,
    },
    Developed {
        faction: Id,
        city: Id,
        officer: Id,
        focus: Focus,
        gain: i32,
    },
    Fortified {
        faction: Id,
        city: Id,
        officer: Id,
        gain: i32,
    },
    Researched {
        faction: Id,
        officer: Id,
        tech: Id,
        points: i64,
        completed: bool,
    },
    Conscripted {
        faction: Id,
        city: Id,
        officer: Id,
        troops: i32,
        support_loss: i32,
    },
    Recruited {
        faction: Id,
        officer: Id,
        target: Id,
        chance: f64,
        success: bool,
    },
    Persuaded {
        faction: Id,
        officer: Id,
        captive: Id,
        chance: f64,
        success: bool,
    },
    Moved {
        faction: Id,
        from: Id,
        to: Id,
        officers: Vec<Id>,
        troops: i32,
    },
    Battle(BattleReport),
    Income {
        faction: Id,
        gold: i64,
        food: i64,
        upkeep: i64,
    },
    Famine {
        faction: Id,
    },
    Recovered {
        officer: Id,
    },
    Defected {
        officer: Id,
        faction: Id,
    },
    NewLeader {
        faction: Id,
        leader: Id,
    },
    Fell {
        faction: Id,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "outcome", rename_all = "snake_case")]
pub enum Outcome {
    Continue,
    /// Only one faction holds cities.
    Victory {
        faction: Id,
    },
    /// The player's faction has fallen.
    Defeat {
        faction: Id,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurnReport {
    /// The turn that was played.
    pub turn: u32,
    pub events: Vec<Event>,
    pub outcome: Outcome,
}

/// Every officer may act again.
pub fn begin_turn(state: &mut GameState) {
    for o in state.officers.values_mut() {
        o.acted = false;
    }
}

/// Alive factions that gave orders, in this turn's shuffled order.
fn faction_order(state: &mut GameState, orders: &Orders) -> Vec<Id> {
    let mut ids: Vec<Id> = orders
        .keys()
        .filter(|f| state.factions.get(*f).is_some_and(|s| s.alive))
        .cloned()
        .collect();
    for i in (1..ids.len()).rev() {
        let j = state.rng.below(i as u32 + 1) as usize;
        ids.swap(i, j);
    }
    ids
}

/// Run every order except the battles: returns the events and the armies now marching.
pub fn execute_orders(
    world: &World,
    state: &mut GameState,
    orders: &Orders,
) -> (Vec<Event>, Vec<BattleSetup>) {
    let order = faction_order(state, orders);
    let mut events = Vec::new();
    let mut marches = Vec::new();
    for phase in [Phase::Domestic, Phase::Movement, Phase::Battle] {
        for faction in &order {
            for cmd in orders[faction].iter().filter(|c| c.phase() == phase) {
                match command::check(world, state, faction, cmd) {
                    Ok(()) => {
                        if let Some(setup) = carry_out(world, state, faction, cmd, &mut events) {
                            marches.push(setup);
                        }
                    }
                    Err(reason) => events.push(Event::Rejected {
                        faction: faction.clone(),
                        command: cmd.clone(),
                        reason,
                    }),
                }
            }
        }
    }
    (events, marches)
}

/// Carry out a checked command. A march returns its army.
pub(crate) fn carry_out(
    world: &World,
    state: &mut GameState,
    faction: &str,
    cmd: &Command,
    events: &mut Vec<Event>,
) -> Option<BattleSetup> {
    let b = &world.balance;
    state.factions.get_mut(faction).expect("checked").gold -= cmd.cost(world);
    for id in cmd.officers() {
        state.officers.get_mut(id).expect("checked").acted = true;
    }
    let f = faction.to_string();
    let city_of =
        |state: &GameState, officer: &str| state.officers[officer].city.clone().expect("checked");
    match cmd {
        Command::Develop { officer, focus } => {
            let city_id = city_of(state, officer);
            let a = world.abilities(officer);
            let max = b.domestic.value_max;
            let city = state.cities.get_mut(&city_id).expect("checked");
            let gain = match focus {
                Focus::Farming => {
                    let gain = rules::develop_gain(&b.domestic, a).min(max - city.farming);
                    city.farming += gain;
                    gain
                }
                Focus::Commerce => {
                    let gain = rules::develop_gain(&b.domestic, a).min(max - city.commerce);
                    city.commerce += gain;
                    gain
                }
                Focus::Order => {
                    let (order, support) = rules::order_gain(&b.domestic, a);
                    let gain = order.min(100 - city.order);
                    city.order += gain;
                    city.support = (city.support + support).min(100);
                    gain
                }
            };
            events.push(Event::Developed {
                faction: f,
                city: city_id,
                officer: officer.clone(),
                focus: *focus,
                gain,
            });
        }
        Command::Fortify { officer } => {
            let city_id = city_of(state, officer);
            let city = state.cities.get_mut(&city_id).expect("checked");
            let gain = rules::fortify_gain(&b.domestic, world.abilities(officer))
                .min(b.domestic.value_max - city.defense);
            city.defense += gain;
            events.push(Event::Fortified {
                faction: f,
                city: city_id,
                officer: officer.clone(),
                gain,
            });
        }
        Command::Research { officer, tech } => {
            let points = rules::research_points(&b.domestic, world.abilities(officer));
            let cost = b.tech(tech).expect("checked").cost;
            let fs = state.factions.get_mut(faction).expect("checked");
            let progress = fs.research.entry(tech.clone()).or_insert(0);
            *progress += points;
            let completed = *progress >= cost;
            if completed {
                fs.research.remove(tech);
                fs.techs.insert(tech.clone());
            }
            events.push(Event::Researched {
                faction: f,
                officer: officer.clone(),
                tech: tech.clone(),
                points,
                completed,
            });
        }
        Command::Conscript { officer, troops } => {
            let city_id = city_of(state, officer);
            let charm = world.abilities(officer).charm;
            let city = state.cities.get_mut(&city_id).expect("checked");
            let most = rules::conscript_max(&b.conscript, city.population, charm);
            let support_loss = rules::conscript_support_loss(&b.conscript, *troops, most, charm);
            city.troops += troops;
            city.population = (city.population - *troops as i64).max(0);
            city.support = (city.support - support_loss).max(0);
            events.push(Event::Conscripted {
                faction: f,
                city: city_id,
                officer: officer.clone(),
                troops: *troops,
                support_loss,
            });
        }
        Command::Recruit { officer, target } => {
            let city_id = city_of(state, officer);
            let charm = world.abilities(officer).charm;
            let support = state.cities[&city_id].support;
            let chance =
                rules::recruit_chance(&b.recruit, charm, support, state.officers[target].loyalty);
            let success = roll(&mut state.rng, chance);
            let t = state.officers.get_mut(target).expect("checked");
            if success {
                t.faction = Some(f.clone());
                t.city = Some(city_id);
                t.loyalty = rules::joined_loyalty(&b.recruit, charm);
                t.acted = true;
            } else {
                t.loyalty = (t.loyalty + b.recruit.fail_loyalty).min(100);
            }
            events.push(Event::Recruited {
                faction: f,
                officer: officer.clone(),
                target: target.clone(),
                chance,
                success,
            });
        }
        Command::Persuade { officer, captive } => {
            let city_id = city_of(state, officer);
            let charm = world.abilities(officer).charm;
            let support = state.cities[&city_id].support;
            let chance =
                rules::recruit_chance(&b.recruit, charm, support, state.officers[captive].loyalty);
            let success = roll(&mut state.rng, chance);
            let c = state.officers.get_mut(captive).expect("checked");
            if success {
                c.faction = Some(f.clone());
                c.status = Status::Active;
                c.loyalty = rules::joined_loyalty(&b.recruit, charm);
                c.acted = true;
            } else {
                c.loyalty = (c.loyalty + b.recruit.fail_loyalty).min(100);
            }
            events.push(Event::Persuaded {
                faction: f,
                officer: officer.clone(),
                captive: captive.clone(),
                chance,
                success,
            });
        }
        Command::Move {
            from,
            to,
            officers,
            troops,
        } => {
            state.cities.get_mut(from).expect("checked").troops -= troops;
            state.cities.get_mut(to).expect("checked").troops += troops;
            for id in officers {
                state.officers.get_mut(id).expect("checked").city = Some(to.clone());
            }
            events.push(Event::Moved {
                faction: f,
                from: from.clone(),
                to: to.clone(),
                officers: officers.clone(),
                troops: *troops,
            });
        }
        Command::March {
            from,
            to,
            officers,
            troops,
        } => {
            state.cities.get_mut(from).expect("checked").troops -= troops;
            // On the road: neither defending `from` nor in any city until the battle ends.
            for id in officers {
                state.officers.get_mut(id).expect("checked").city = None;
            }
            return Some(BattleSetup {
                faction: f,
                from: from.clone(),
                target: to.clone(),
                officers: officers.clone(),
                troops: *troops,
            });
        }
    }
    None
}

/// Fight the marches in order, each decided by `resolve` (formula or tactical battle). An army
/// whose target its own faction took earlier this turn simply moves in.
pub fn resolve_battles(
    world: &World,
    state: &mut GameState,
    marches: &[BattleSetup],
    mut resolve: impl FnMut(&World, &mut GameState, &BattleSetup) -> BattleOutcome,
) -> Vec<Event> {
    let mut events = Vec::new();
    for setup in marches {
        if state.cities[&setup.target].owner.as_deref() == Some(setup.faction.as_str()) {
            state.cities.get_mut(&setup.target).expect("exists").troops += setup.troops;
            for id in &setup.officers {
                state.officers.get_mut(id).expect("exists").city = Some(setup.target.clone());
            }
            events.push(Event::Moved {
                faction: setup.faction.clone(),
                from: setup.from.clone(),
                to: setup.target.clone(),
                officers: setup.officers.clone(),
                troops: setup.troops,
            });
            continue;
        }
        let outcome = resolve(world, state, setup);
        events.push(Event::Battle(battle::apply(world, state, setup, &outcome)));
    }
    events.extend(settle_factions(world, state));
    events
}

/// A faction without cities falls; one whose lord is gone (captured, left) gets the officer with
/// the highest 매력 as its new lord, or falls when it has no officer left. A fallen faction's
/// officers and captives go free and its cities are left to their local defenders.
pub fn settle_factions(world: &World, state: &mut GameState) -> Vec<Event> {
    let mut events = Vec::new();
    let alive: Vec<Id> = state.alive_factions().map(|(id, _)| id.clone()).collect();
    for faction in alive {
        let has_city = state.cities_of(&faction).next().is_some();
        let leader = state.factions[&faction].leader.clone();
        let leader_serves = state
            .officers
            .get(&leader)
            .is_some_and(|o| o.serves(&faction));
        let mut fall = !has_city;
        if has_city && !leader_serves {
            let successor = state
                .officers
                .iter()
                .filter(|(_, o)| o.serves(&faction))
                .map(|(id, _)| id)
                .max_by_key(|id| (world.abilities(id).charm, std::cmp::Reverse((*id).clone())))
                .cloned();
            match successor {
                Some(new) => {
                    let fs = state.factions.get_mut(&faction).expect("alive");
                    fs.leader = new.clone();
                    state.officers.get_mut(&new).expect("exists").loyalty = 100;
                    events.push(Event::NewLeader {
                        faction: faction.clone(),
                        leader: new,
                    });
                }
                None => fall = true,
            }
        }
        if fall {
            state.factions.get_mut(&faction).expect("alive").alive = false;
            for o in state.officers.values_mut() {
                let held_by_us =
                    matches!(&o.status, Status::Captive { holder } if *holder == faction);
                if o.serves(&faction) || held_by_us {
                    o.faction = None;
                    o.city = None;
                    o.status = Status::Active;
                }
            }
            for c in state.cities.values_mut() {
                if c.owner.as_deref() == Some(faction.as_str()) {
                    c.owner = None;
                }
            }
            events.push(Event::Fell { faction });
        }
    }
    events
}

/// Income and upkeep, order and support, population, recovery, loyalty and defection.
pub fn settle(world: &World, state: &mut GameState) -> Vec<Event> {
    let b = &world.balance;
    let mut events = Vec::new();
    let factions: Vec<Id> = state.alive_factions().map(|(id, _)| id.clone()).collect();
    for faction in &factions {
        let cities: Vec<Id> = state.cities_of(faction).cloned().collect();
        let (mut gold, mut food, mut troops) = (0i64, 0i64, 0i32);
        for city in &cities {
            let best_politics = state
                .officers_in(faction, city)
                .map(|o| world.abilities(o).politics)
                .max()
                .unwrap_or(0);
            let (g, f) = rules::city_income(&b.economy, &state.cities[city], best_politics);
            gold += g;
            food += f;
            troops += state.cities[city].troops;
        }
        let upkeep = rules::food_upkeep(&b.economy, troops);
        let fs = state.factions.get_mut(faction).expect("alive");
        fs.gold += gold;
        fs.food += food - upkeep;
        events.push(Event::Income {
            faction: faction.clone(),
            gold,
            food,
            upkeep,
        });
        if fs.food < 0 {
            fs.food = 0;
            for city in &cities {
                let c = state.cities.get_mut(city).expect("exists");
                c.support = (c.support - b.economy.famine_support_loss).max(0);
                c.troops -= c.troops * b.economy.famine_desertion / 100;
            }
            events.push(Event::Famine {
                faction: faction.clone(),
            });
        }
    }
    for c in state.cities.values_mut().filter(|c| c.owner.is_some()) {
        c.order = (c.order - b.economy.order_decay).clamp(0, 100);
        c.support = (c.support
            + ((c.order - c.support) as f64 * b.economy.support_follow).round() as i32)
            .clamp(0, 100);
        if c.support >= b.economy.growth_support {
            c.population += (c.population as f64 * b.economy.growth_rate / 100.0).floor() as i64;
        }
    }

    let leaders: BTreeMap<Id, Id> = state
        .alive_factions()
        .map(|(id, f)| (id.clone(), f.leader.clone()))
        .collect();
    let ids: Vec<Id> = state.officers.keys().cloned().collect();
    for id in ids {
        if let Status::Injured { turns } = state.officers[&id].status {
            let o = state.officers.get_mut(&id).expect("exists");
            if turns <= 1 {
                o.status = Status::Active;
                events.push(Event::Recovered {
                    officer: id.clone(),
                });
            } else {
                o.status = Status::Injured { turns: turns - 1 };
            }
        }
        let o = &state.officers[&id];
        let Some(faction) = o.faction.clone().filter(|_| !o.is_captive()) else {
            continue;
        };
        let Some(leader) = leaders.get(&faction) else {
            continue;
        };
        if *leader == id {
            continue;
        }
        let support = o
            .city
            .as_ref()
            .map(|c| state.cities[c].support)
            .unwrap_or(50);
        let change = rules::loyalty_change(&b.loyalty, world.abilities(leader).charm, support);
        let loyalty = (o.loyalty + change).clamp(0, 100);
        let leaves = loyalty < b.loyalty.defect_below
            && roll(&mut state.rng, b.loyalty.defect_chance as f64 / 100.0);
        let o = state.officers.get_mut(&id).expect("exists");
        o.loyalty = loyalty;
        if leaves {
            o.faction = None;
            o.city = None;
            o.status = Status::Active;
            events.push(Event::Defected {
                officer: id,
                faction,
            });
        }
    }
    events.extend(settle_factions(world, state));
    events
}

/// Advance the turn counter and check for the end of the game.
pub fn end_turn(state: &mut GameState) -> Outcome {
    state.turn += 1;
    let holders: Vec<&Id> = state.alive_factions().map(|(id, _)| id).collect();
    if let Some(player) = &state.player {
        if !state.factions[player].alive {
            return Outcome::Defeat {
                faction: player.clone(),
            };
        }
    }
    match holders.as_slice() {
        [only] => Outcome::Victory {
            faction: (*only).clone(),
        },
        _ => Outcome::Continue,
    }
}

/// A whole turn with every battle decided by formula.
pub fn play_turn(world: &World, state: &mut GameState, orders: &Orders) -> TurnReport {
    let turn = state.turn;
    begin_turn(state);
    let (mut events, marches) = execute_orders(world, state, orders);
    events.extend(resolve_battles(
        world,
        state,
        &marches,
        battle::auto_resolve,
    ));
    events.extend(settle(world, state));
    let outcome = end_turn(state);
    TurnReport {
        turn,
        events,
        outcome,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    fn orders(faction: &str, commands: Vec<Command>) -> Orders {
        [(faction.to_string(), commands)].into()
    }

    #[test]
    fn an_empty_turn_advances_the_counter_and_pays_income() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        let gold = state.factions["wei"].gold;
        let report = play_turn(&world, &mut state, &Orders::new());
        assert_eq!(report.turn, 1);
        assert_eq!(state.turn, 2);
        assert_eq!(report.outcome, Outcome::Continue);
        assert!(state.factions["wei"].gold > gold);
    }

    #[test]
    fn same_seed_and_orders_give_the_same_game() {
        let world = testkit::world();
        let plan = orders(
            "wei",
            vec![
                Command::Recruit {
                    officer: "cao".into(),
                    target: "free1".into(),
                },
                Command::March {
                    from: "a".into(),
                    to: "b".into(),
                    officers: vec!["xun".into()],
                    troops: 6_000,
                },
            ],
        );
        let run = || {
            let mut state = world.new_game(42, None).unwrap();
            let report = play_turn(&world, &mut state, &plan);
            (state, report)
        };
        assert_eq!(run(), run());
    }

    #[test]
    fn develop_and_fortify_raise_the_city_and_cost_gold() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        let before = state.cities["a"].clone();
        let gold = state.factions["wei"].gold;
        begin_turn(&mut state);
        let (events, _) = execute_orders(
            &world,
            &mut state,
            &orders(
                "wei",
                vec![
                    Command::Develop {
                        officer: "xun".into(),
                        focus: Focus::Commerce,
                    },
                    Command::Fortify {
                        officer: "cao".into(),
                    },
                ],
            ),
        );
        assert!(
            events.iter().all(|e| !matches!(e, Event::Rejected { .. })),
            "{events:?}"
        );
        assert!(state.cities["a"].commerce > before.commerce);
        assert!(state.cities["a"].defense > before.defense);
        assert_eq!(
            state.factions["wei"].gold,
            gold - 2 * world.balance.domestic.cost_gold
        );
    }

    #[test]
    fn an_officer_acts_once_per_turn() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        begin_turn(&mut state);
        let twice = vec![
            Command::Fortify {
                officer: "xun".into(),
            },
            Command::Fortify {
                officer: "xun".into(),
            },
        ];
        let (events, _) = execute_orders(&world, &mut state, &orders("wei", twice));
        let rejected = events
            .iter()
            .filter(|e| matches!(e, Event::Rejected { .. }))
            .count();
        assert_eq!(rejected, 1);
    }

    #[test]
    fn research_completes_a_technology() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        let tech = world.balance.tech[0].id.clone();
        let mut turns = 0;
        while !state.factions["wei"].techs.contains(&tech) {
            play_turn(
                &world,
                &mut state,
                &orders(
                    "wei",
                    vec![Command::Research {
                        officer: "xun".into(),
                        tech: tech.clone(),
                    }],
                ),
            );
            turns += 1;
            assert!(turns < 50, "research never finishes");
        }
    }

    #[test]
    fn losing_the_last_city_ends_the_faction_and_frees_its_officers() {
        let world = testkit::world();
        let mut state = world.new_game(3, Some("shu")).unwrap();
        state.cities.get_mut("d").unwrap().owner = None;
        let report = play_turn(&world, &mut state, &Orders::new());
        assert!(!state.factions["shu"].alive);
        assert!(state.officers["liu"].is_free());
        assert_eq!(
            report.outcome,
            Outcome::Defeat {
                faction: "shu".into()
            }
        );
    }

    #[test]
    fn a_captured_lord_is_succeeded_by_the_most_charming_officer() {
        let world = testkit::world();
        let mut state = world.new_game(3, None).unwrap();
        let liu = state.officers.get_mut("liu").unwrap();
        liu.faction = None;
        liu.status = Status::Captive {
            holder: "wei".into(),
        };
        let events = settle(&world, &mut state);
        assert!(events.contains(&Event::NewLeader {
            faction: "shu".into(),
            leader: "guan".into()
        }));
        assert_eq!(state.factions["shu"].leader, "guan");
    }

    #[test]
    fn the_last_faction_standing_wins() {
        let world = testkit::world();
        let mut state = world.new_game(3, None).unwrap();
        state.cities.get_mut("d").unwrap().owner = None;
        let report = play_turn(&world, &mut state, &Orders::new());
        assert_eq!(
            report.outcome,
            Outcome::Victory {
                faction: "wei".into()
            }
        );
    }
}
