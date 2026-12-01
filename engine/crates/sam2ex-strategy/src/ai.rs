//! The computer factions: a simple, deterministic planner.
//!
//! Per city of the faction, in id order:
//! 1. persuade the captives held there;
//! 2. on the front line, attack the neighbour with the best expected odds if they reach
//!    `ai.attack_ratio` (keeping `ai.keep_ratio` of the troops at home);
//! 3. spread the officers: when an own neighbour has at least two officers fewer, send half the
//!    difference there (fighters towards the front, administrators elsewhere; never the lord);
//! 4. give every remaining officer one domestic command: conscript when a stronger enemy is next
//!    door or a front city is still too weak to attack, recruit free officers, research, fortify
//!    the front, restore order, or develop the weaker of farming and commerce;
//! 5. away from the front, send `ai.reinforce_ratio` of the troops one step towards it.
//!
//! Spending stops at `ai.gold_reserve` for anything but defensive conscription and development.

use crate::battle::{self, BattleSetup};
use crate::command::{self, Command, Focus};
use crate::rules;
use crate::state::GameState;
use crate::turn::Orders;
use crate::world::World;
use crate::Id;
use hero_core::rng::Rng;
use std::collections::{BTreeMap, BTreeSet, VecDeque};

/// Orders for every living faction the player does not command.
pub fn orders(world: &World, state: &GameState) -> Orders {
    state
        .alive_factions()
        .filter(|(id, _)| state.player.as_deref() != Some(id.as_str()))
        .map(|(id, _)| (id.clone(), plan(world, state, id)))
        .collect()
}

/// Randomness of a faction's plan for this turn, independent of the game's own RNG.
fn plan_rng(state: &GameState, faction: &str) -> Rng {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in faction.bytes() {
        h = (h ^ b as u64).wrapping_mul(0x0100_0000_01b3);
    }
    Rng::new(state.seed ^ h ^ (state.turn as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15))
}

/// Distance in steps over the faction's own cities to the nearest front-line city.
fn distance_to_front(
    world: &World,
    state: &GameState,
    faction: &str,
    front: &BTreeSet<Id>,
) -> BTreeMap<Id, u32> {
    let mut dist: BTreeMap<Id, u32> = front.iter().map(|c| (c.clone(), 0)).collect();
    let mut queue: VecDeque<Id> = front.iter().cloned().collect();
    while let Some(city) = queue.pop_front() {
        let d = dist[&city];
        for n in world.neighbors(&city) {
            if state.cities[n].owner.as_deref() == Some(faction) && !dist.contains_key(n) {
                dist.insert(n.clone(), d + 1);
                queue.push_back(n.clone());
            }
        }
    }
    dist
}

/// Sum of an officer's abilities, the AI's measure of who is worth recruiting.
fn worth(world: &World, id: &str) -> i32 {
    world.abilities(id).named().iter().map(|(_, v)| v).sum()
}

struct Planner<'a> {
    world: &'a World,
    state: &'a GameState,
    faction: &'a str,
    gold: i64,
    commands: Vec<Command>,
}

impl Planner<'_> {
    /// Add `cmd` if it is valid now and affordable (beyond `reserve` gold).
    fn push(&mut self, cmd: Command, reserve: i64) -> bool {
        let cost = cmd.cost(self.world);
        if self.gold - cost < reserve
            || command::check(self.world, self.state, self.faction, &cmd).is_err()
        {
            return false;
        }
        self.gold -= cost;
        self.commands.push(cmd);
        true
    }
}

/// The commands of one faction for this turn.
pub fn plan(world: &World, state: &GameState, faction: &str) -> Vec<Command> {
    let b = &world.balance;
    let mut rng = plan_rng(state, faction);
    let mut p = Planner {
        world,
        state,
        faction,
        gold: state.factions[faction].gold,
        commands: Vec::new(),
    };
    let reserve = b.ai.gold_reserve;
    let cities: Vec<Id> = state.cities_of(faction).cloned().collect();
    let foreign = |c: &str| state.cities[c].owner.as_deref() != Some(faction);
    let front: BTreeSet<Id> = cities
        .iter()
        .filter(|c| world.neighbors(c).any(|n| foreign(n)))
        .cloned()
        .collect();
    let to_front = distance_to_front(world, state, faction, &front);
    let mut free: Vec<Id> = state.free_officers().cloned().collect();
    free.sort_by_key(|id| (std::cmp::Reverse(worth(world, id)), id.clone()));
    let mut wanted = free.into_iter();
    let next_tech = b
        .tech
        .iter()
        .filter(|t| !state.factions[faction].techs.contains(&t.id))
        .min_by_key(|t| (t.cost, t.id.clone()))
        .map(|t| t.id.clone());
    // Points still missing for `next_tech`: research stops once the planned points cover them.
    let mut tech_missing = next_tech.as_ref().map_or(0, |t| {
        b.tech(t).expect("listed").cost
            - state.factions[faction]
                .research
                .get(t)
                .copied()
                .unwrap_or(0)
    });
    let lord = &state.factions[faction].leader;
    // Officers per own city once the moves planned so far arrive.
    let mut staffed: BTreeMap<Id, usize> = cities
        .iter()
        .map(|c| (c.clone(), state.officers_in(faction, c).count()))
        .collect();
    let front_distance = |c: &str| to_front.get(c).copied().unwrap_or(u32::MAX);

    for city_id in &cities {
        let city = &state.cities[city_id];
        let mut ready = state.ready_officers(faction, city_id);

        let captives: Vec<Id> = state.captives_in(faction, city_id).cloned().collect();
        for captive in captives {
            let Some(best) = ready
                .iter()
                .max_by_key(|o| world.abilities(o).charm)
                .cloned()
            else {
                break;
            };
            if p.push(
                Command::Persuade {
                    officer: best.clone(),
                    captive,
                },
                0,
            ) {
                ready.retain(|o| *o != best);
            }
        }

        // Whether this front city should raise troops for an attack it cannot make yet.
        let mut build_up = false;
        if front.contains(city_id) && !ready.is_empty() {
            let troops = (city.troops as f64 * (1.0 - b.ai.keep_ratio)).floor() as i32;
            let mut army = ready.clone();
            army.sort_by_key(|o| {
                (
                    std::cmp::Reverse(world.abilities(o).attack_raw()),
                    o.clone(),
                )
            });
            army.truncate(b.battle.max_officers.min(3));
            let best_target = world
                .neighbors(city_id)
                .filter(|n| foreign(n))
                .map(|n| {
                    let setup = BattleSetup {
                        faction: faction.to_string(),
                        from: city_id.clone(),
                        target: n.clone(),
                        officers: army.clone(),
                        troops,
                    };
                    let powers = battle::powers(world, state, &setup);
                    (powers.attack / powers.defense.max(1.0), n.clone())
                })
                .max_by(|a, b| a.0.total_cmp(&b.0).then_with(|| b.1.cmp(&a.1)));
            if let Some((odds, target)) = best_target {
                let march = Command::March {
                    from: city_id.clone(),
                    to: target,
                    officers: army.clone(),
                    troops,
                };
                if odds >= b.ai.attack_ratio && troops > 0 && p.push(march, 0) {
                    ready.retain(|o| !army.contains(o));
                } else {
                    build_up = true;
                }
            }
        }

        let neighbour = world
            .neighbors(city_id)
            .filter(|n| !foreign(n))
            .min_by_key(|n| (staffed[*n], front_distance(n), (*n).clone()))
            .cloned();
        if let Some(to) = neighbour {
            let gap = staffed[city_id].saturating_sub(staffed[&to]);
            let towards_front = front_distance(&to) < front_distance(city_id);
            let mut sent: Vec<Id> = ready.iter().filter(|o| *o != lord).cloned().collect();
            sent.sort_by_key(|o| {
                let a = world.abilities(o);
                let skill = if towards_front {
                    a.attack_raw()
                } else {
                    a.politics
                };
                (std::cmp::Reverse(skill), o.clone())
            });
            sent.truncate(if gap >= 2 { gap / 2 } else { 0 });
            let spread = Command::Move {
                from: city_id.clone(),
                to: to.clone(),
                officers: sent.clone(),
                troops: 0,
            };
            if !sent.is_empty() && p.push(spread, 0) {
                ready.retain(|o| !sent.contains(o));
                *staffed.get_mut(city_id).expect("own city") -= sent.len();
                *staffed.get_mut(&to).expect("own city") += sent.len();
            }
        }

        let threat = world
            .neighbors(city_id)
            .filter(|n| {
                state.cities[*n]
                    .owner
                    .as_ref()
                    .is_some_and(|o| o != faction)
            })
            .map(|n| state.cities[n].troops)
            .max()
            .unwrap_or(0);
        // One conscription per city and turn: the next one would be checked against the
        // population the first leaves.
        let mut conscripted = false;
        // The city as the commands planned so far will leave it, so no officer works on a value
        // another one already raises to its maximum.
        let mut planned = city.clone();
        let max = b.domestic.value_max;
        for officer in ready {
            let a = world.abilities(&officer);
            let most = rules::conscript_max(&b.conscript, city.population, a.charm);
            let threatened = threat > city.troops;
            // Building up for an attack must not eat the reserve; defending may.
            let spendable = if threatened { p.gold } else { p.gold - reserve };
            let affordable =
                ((spendable.max(0) as f64) / b.conscript.gold_per_troop.max(0.001)).floor() as i32;
            if !conscripted && (threatened || build_up) && most.min(affordable) > 0 {
                let raise = Command::Conscript {
                    officer: officer.clone(),
                    troops: most.min(affordable),
                };
                if p.push(raise, if threatened { 0 } else { reserve }) {
                    conscripted = true;
                    continue;
                }
            }
            if a.charm >= 400 {
                // Pick among the three best free officers still wanted.
                let pick = rng.below(3) as usize;
                let candidates: Vec<Id> = wanted.by_ref().take(3).collect();
                if let Some(target) = candidates
                    .get(pick.min(candidates.len().saturating_sub(1)))
                    .cloned()
                {
                    let recruit = Command::Recruit {
                        officer: officer.clone(),
                        target: target.clone(),
                    };
                    let pushed = p.push(recruit, reserve);
                    let rest: Vec<Id> = candidates
                        .into_iter()
                        .filter(|c| !pushed || *c != target)
                        .collect();
                    wanted = rest
                        .into_iter()
                        .chain(wanted)
                        .collect::<Vec<_>>()
                        .into_iter();
                    if pushed {
                        continue;
                    }
                }
            }
            if let Some(tech) = &next_tech {
                if a.science >= 600 && tech_missing > 0 {
                    let research = Command::Research {
                        officer: officer.clone(),
                        tech: tech.clone(),
                    };
                    if p.push(research, reserve) {
                        tech_missing -= rules::research_points(&b.domestic, a);
                        continue;
                    }
                }
            }
            if front.contains(city_id)
                && planned.defense < 600
                && p.push(
                    Command::Fortify {
                        officer: officer.clone(),
                    },
                    0,
                )
            {
                planned.defense += rules::fortify_gain(&b.domestic, a);
                continue;
            }
            let first = if planned.order < 50 {
                Focus::Order
            } else if planned.farming <= planned.commerce {
                Focus::Farming
            } else {
                Focus::Commerce
            };
            for focus in [first, Focus::Farming, Focus::Commerce, Focus::Order] {
                let room = match focus {
                    Focus::Farming => planned.farming < max,
                    Focus::Commerce => planned.commerce < max,
                    Focus::Order => planned.order < 100,
                };
                let develop = Command::Develop {
                    officer: officer.clone(),
                    focus,
                };
                if room && p.push(develop, 0) {
                    let gain = rules::develop_gain(&b.domestic, a);
                    match focus {
                        Focus::Farming => planned.farming = (planned.farming + gain).min(max),
                        Focus::Commerce => planned.commerce = (planned.commerce + gain).min(max),
                        Focus::Order => {
                            planned.order =
                                (planned.order + rules::order_gain(&b.domestic, a).0).min(100)
                        }
                    }
                    break;
                }
            }
        }

        if !front.contains(city_id) && city.troops > 1_000 {
            let here = to_front.get(city_id).copied().unwrap_or(u32::MAX);
            let step = world
                .neighbors(city_id)
                .filter(|n| to_front.get(*n).is_some_and(|d| *d < here))
                .min_by_key(|n| (to_front[*n], (*n).clone()))
                .cloned();
            if let Some(to) = step {
                let troops = (city.troops as f64 * b.ai.reinforce_ratio).floor() as i32;
                p.push(
                    Command::Move {
                        from: city_id.clone(),
                        to,
                        officers: Vec::new(),
                        troops,
                    },
                    0,
                );
            }
        }
    }
    p.commands
}

/// A refused command that a correct plan can still run into: another faction recruited the same
/// free officer earlier in the turn. Any other refusal of an AI command is a planning bug.
pub fn is_contested(reason: &command::CommandError) -> bool {
    matches!(reason, command::CommandError::NotFree(_))
}

#[cfg(test)]
pub(crate) fn is_unexpected_rejection(event: &crate::turn::Event) -> bool {
    matches!(event, crate::turn::Event::Rejected { reason, .. } if !is_contested(reason))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;
    use crate::turn::{play_turn, Event};

    #[test]
    fn plans_are_valid_and_deterministic() {
        let world = testkit::world();
        let state = world.new_game(9, None).unwrap();
        let plan_a = plan(&world, &state, "wei");
        assert_eq!(plan_a, plan(&world, &state, "wei"));
        assert!(!plan_a.is_empty());
        for cmd in &plan_a {
            assert_eq!(
                command::check(&world, &state, "wei", cmd),
                Ok(()),
                "{cmd:?}"
            );
        }
    }

    #[test]
    fn the_ai_attacks_a_weak_neighbour() {
        let world = testkit::world();
        let mut state = world.new_game(9, None).unwrap();
        state.cities.get_mut("b").unwrap().troops = 10;
        let plan = plan(&world, &state, "wei");
        assert!(
            plan.iter()
                .any(|c| matches!(c, Command::March { to, .. } if to == "b")),
            "{plan:?}"
        );
    }

    #[test]
    fn officers_spread_to_an_empty_own_city_but_the_lord_stays() {
        let world = testkit::world();
        let mut state = world.new_game(9, None).unwrap();
        state.cities.get_mut("b").unwrap().owner = Some("wei".into());
        let plan = plan(&world, &state, "wei");
        let spread = Command::Move {
            from: "a".into(),
            to: "b".into(),
            officers: vec!["xun".into()],
            troops: 0,
        };
        assert!(plan.contains(&spread), "{plan:?}");
    }

    #[test]
    fn the_player_faction_gets_no_ai_orders() {
        let world = testkit::world();
        let state = world.new_game(9, Some("wei")).unwrap();
        let orders = orders(&world, &state);
        assert!(!orders.contains_key("wei"));
        assert!(orders.contains_key("shu"));
    }

    #[test]
    fn ai_turns_run_without_rejected_commands() {
        let world = testkit::world();
        for seed in 0..8 {
            let mut state = world.new_game(seed, None).unwrap();
            for _ in 0..60 {
                let orders = orders(&world, &state);
                let report = play_turn(&world, &mut state, &orders);
                let rejected: Vec<&Event> = report
                    .events
                    .iter()
                    .filter(|e| is_unexpected_rejection(e))
                    .collect();
                assert!(
                    rejected.is_empty(),
                    "seed {seed}, turn {}: {rejected:?}",
                    report.turn
                );
            }
        }
    }
}
