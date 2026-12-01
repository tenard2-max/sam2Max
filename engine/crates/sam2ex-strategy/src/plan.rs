//! The player's orders for one turn while they are being given.
//!
//! A [`Plan`] keeps the commands in the order they were given and the state as it will be once
//! they have run ([`Plan::projected`]): the turn carries commands out phase by phase (domestic,
//! movement, battle), so the projection replays them in that order on a copy of the turn's
//! state. A new command is checked against the projection, which catches what the plain
//! [`command::check`] cannot see: an officer who already has an order, the gold the plan has
//! already spent, troops that left with an earlier order or that a conscription raises first,
//! and two recruiters sent after the same officer.
//!
//! The projection is exact for everything but chance: recruiting and persuading only pay their
//! cost in it (whether they succeed is decided when the turn runs).

use crate::battle::{self, BattleSetup};
use crate::command::{self, Command, CommandError, Focus};
use crate::rules;
use crate::state::GameState;
use crate::turn;
use crate::world::World;
use crate::Id;

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PlanError {
    #[error(transparent)]
    Command(#[from] CommandError),
    /// Another planned recruit or persuade command already targets this officer.
    #[error("`{0}` is already the target of another order")]
    AlreadyTargeted(Id),
}

/// A command taken out of the plan, with the later commands that depended on it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Removed {
    pub command: Command,
    /// Commands that no longer pass without it (a march that needed the troops a removed
    /// conscription raised), dropped from the plan.
    pub dropped: Vec<(Command, PlanError)>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Plan {
    faction: Id,
    commands: Vec<Command>,
    /// The turn's state before any command.
    base: GameState,
    /// [`Plan::base`] after the planned commands.
    projected: GameState,
}

/// The officer a recruit or persuade command targets.
fn target(cmd: &Command) -> Option<&Id> {
    match cmd {
        Command::Recruit { target, .. } => Some(target),
        Command::Persuade { captive, .. } => Some(captive),
        _ => None,
    }
}

impl Plan {
    /// An empty plan for `faction` on the turn of `state`.
    pub fn new(state: &GameState, faction: &str) -> Plan {
        let mut base = state.clone();
        turn::begin_turn(&mut base);
        Plan {
            faction: faction.to_string(),
            commands: Vec::new(),
            projected: base.clone(),
            base,
        }
    }

    pub fn faction(&self) -> &str {
        &self.faction
    }

    /// The commands in the order they were given.
    pub fn commands(&self) -> &[Command] {
        &self.commands
    }

    pub fn is_empty(&self) -> bool {
        self.commands.is_empty()
    }

    /// The state once the planned commands have run (see the module docs).
    pub fn projected(&self) -> &GameState {
        &self.projected
    }

    /// Gold the faction keeps after the planned commands.
    pub fn gold_left(&self) -> i64 {
        self.projected.factions[&self.faction].gold
    }

    /// Gold the planned commands cost.
    pub fn gold_spent(&self) -> i64 {
        self.base.factions[&self.faction].gold - self.gold_left()
    }

    /// Whether `officer` already has a command in the plan.
    pub fn is_busy(&self, officer: &str) -> bool {
        self.commands
            .iter()
            .any(|c| c.officers().iter().any(|o| o.as_str() == officer))
    }

    /// Officers of the faction in `city` who can still be given a command.
    pub fn ready_officers(&self, city: &str) -> Vec<Id> {
        self.projected.ready_officers(&self.faction, city)
    }

    /// Whether `cmd` can be added to the plan.
    pub fn check(&self, world: &World, cmd: &Command) -> Result<(), PlanError> {
        if let Some(t) = target(cmd) {
            if self.commands.iter().any(|c| target(c) == Some(t)) {
                return Err(PlanError::AlreadyTargeted(t.clone()));
            }
        }
        command::check(world, &self.projected, &self.faction, cmd)?;
        Ok(())
    }

    /// Add `cmd` when it passes [`Plan::check`].
    pub fn add(&mut self, world: &World, cmd: Command) -> Result<(), PlanError> {
        self.check(world, &cmd)?;
        self.commands.push(cmd);
        self.project(world);
        Ok(())
    }

    /// Take out the command at `index`, and every later one that no longer passes without it.
    pub fn remove(&mut self, world: &World, index: usize) -> Option<Removed> {
        if index >= self.commands.len() {
            return None;
        }
        let command = self.commands.remove(index);
        let rest = std::mem::take(&mut self.commands);
        self.project(world);
        let mut dropped = Vec::new();
        for cmd in rest {
            if let Err(e) = self.add(world, cmd.clone()) {
                dropped.push((cmd, e));
            }
        }
        Some(Removed { command, dropped })
    }

    /// Take out every command.
    pub fn clear(&mut self) {
        self.commands.clear();
        self.projected = self.base.clone();
    }

    /// Rebuild [`Plan::projected`] from the base state, phase by phase.
    fn project(&mut self, world: &World) {
        let mut state = self.base.clone();
        let mut ordered: Vec<&Command> = self.commands.iter().collect();
        ordered.sort_by_key(|c| c.phase());
        let mut events = Vec::new();
        for cmd in ordered {
            if command::check(world, &state, &self.faction, cmd).is_err() {
                // Each command passed against the projection of all those before it, so this
                // should not happen; one that would fail is left out, as the turn would.
                continue;
            }
            if target(cmd).is_some() {
                state
                    .factions
                    .get_mut(&self.faction)
                    .expect("planning faction exists")
                    .gold -= cmd.cost(world);
                for id in cmd.officers() {
                    state.officers.get_mut(id).expect("checked").acted = true;
                }
            } else {
                turn::carry_out(world, &mut state, &self.faction, cmd, &mut events);
            }
        }
        self.projected = state;
    }
}

/// What a command is expected to do, for the screens to show before it is given.
#[derive(Debug, Clone, PartialEq)]
pub enum Effect {
    /// Farming, commerce or public order before and after; for order also support.
    Develop {
        focus: Focus,
        from: i32,
        to: i32,
        support: Option<(i32, i32)>,
    },
    Fortify {
        from: i32,
        to: i32,
    },
    /// Research points towards `tech`: progress before and after, out of `cost`.
    Research {
        tech: Id,
        progress: i64,
        after: i64,
        cost: i64,
    },
    Conscript {
        troops: i32,
        /// The most this officer can raise in the city.
        max: i32,
        support_loss: i32,
        gold: i64,
    },
    /// Chance of winning over a free officer or a captive.
    Recruit {
        chance: f64,
    },
    Move {
        troops: i32,
    },
    /// Expected strength of both sides (without the random spread).
    March {
        attack: f64,
        defense: f64,
    },
}

/// The expected effect of `cmd` given by `faction` in `state` (normally [`Plan::projected`]).
/// `None` when the command names something the state does not have.
pub fn effect(world: &World, state: &GameState, faction: &str, cmd: &Command) -> Option<Effect> {
    let b = &world.balance;
    let max = b.domestic.value_max;
    let city_of = |officer: &str| state.officers.get(officer)?.city.clone();
    Some(match cmd {
        Command::Develop { officer, focus } => {
            let city = state.cities.get(&city_of(officer)?)?;
            let a = world.officer(officer)?.abilities;
            match focus {
                Focus::Farming => Effect::Develop {
                    focus: *focus,
                    from: city.farming,
                    to: (city.farming + rules::develop_gain(&b.domestic, &a)).min(max),
                    support: None,
                },
                Focus::Commerce => Effect::Develop {
                    focus: *focus,
                    from: city.commerce,
                    to: (city.commerce + rules::develop_gain(&b.domestic, &a)).min(max),
                    support: None,
                },
                Focus::Order => {
                    let (order, support) = rules::order_gain(&b.domestic, &a);
                    Effect::Develop {
                        focus: *focus,
                        from: city.order,
                        to: (city.order + order).min(100),
                        support: Some((city.support, (city.support + support).min(100))),
                    }
                }
            }
        }
        Command::Fortify { officer } => {
            let city = state.cities.get(&city_of(officer)?)?;
            let a = world.officer(officer)?.abilities;
            Effect::Fortify {
                from: city.defense,
                to: (city.defense + rules::fortify_gain(&b.domestic, &a)).min(max),
            }
        }
        Command::Research { officer, tech } => {
            let a = world.officer(officer)?.abilities;
            let progress = state
                .factions
                .get(faction)?
                .research
                .get(tech)
                .copied()
                .unwrap_or(0);
            Effect::Research {
                tech: tech.clone(),
                progress,
                after: progress + rules::research_points(&b.domestic, &a),
                cost: b.tech(tech)?.cost,
            }
        }
        Command::Conscript { officer, troops } => {
            let city = state.cities.get(&city_of(officer)?)?;
            let charm = world.officer(officer)?.abilities.charm;
            let most = rules::conscript_max(&b.conscript, city.population, charm);
            Effect::Conscript {
                troops: *troops,
                max: most,
                support_loss: rules::conscript_support_loss(&b.conscript, *troops, most, charm),
                gold: cmd.cost(world),
            }
        }
        Command::Recruit { officer, target }
        | Command::Persuade {
            officer,
            captive: target,
        } => {
            let city = state.cities.get(&city_of(officer)?)?;
            let charm = world.officer(officer)?.abilities.charm;
            let loyalty = state.officers.get(target)?.loyalty;
            Effect::Recruit {
                chance: rules::recruit_chance(&b.recruit, charm, city.support, loyalty),
            }
        }
        Command::Move { troops, .. } => Effect::Move { troops: *troops },
        Command::March {
            from,
            to,
            officers,
            troops,
        } => {
            if !state.cities.contains_key(to) || officers.iter().any(|o| world.officer(o).is_none())
            {
                return None;
            }
            let setup = BattleSetup {
                faction: faction.to_string(),
                from: from.clone(),
                target: to.clone(),
                officers: officers.clone(),
                troops: *troops,
            };
            let p = battle::powers(world, state, &setup);
            Effect::March {
                attack: p.attack,
                defense: p.defense,
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    fn develop(officer: &str) -> Command {
        Command::Develop {
            officer: officer.into(),
            focus: Focus::Commerce,
        }
    }

    #[test]
    fn an_officer_gets_one_order_per_turn() {
        let world = testkit::world();
        let state = world.new_game(1, Some("wei")).unwrap();
        let mut plan = Plan::new(&state, "wei");
        assert_eq!(plan.ready_officers("a"), vec!["cao", "xun"]);
        plan.add(&world, develop("xun")).unwrap();
        assert!(plan.is_busy("xun"));
        assert_eq!(plan.ready_officers("a"), vec!["cao"]);
        assert_eq!(
            plan.add(
                &world,
                Command::Fortify {
                    officer: "xun".into()
                }
            ),
            Err(PlanError::Command(CommandError::OfficerBusy("xun".into())))
        );
        // Officers of other factions cannot be planned for.
        assert!(plan.check(&world, &develop("liu")).is_err());
    }

    #[test]
    fn the_plan_spends_from_one_budget() {
        let world = testkit::world();
        let mut state = world.new_game(1, Some("wei")).unwrap();
        let cost = world.balance.domestic.cost_gold;
        state.factions.get_mut("wei").unwrap().gold = cost + 10;
        let mut plan = Plan::new(&state, "wei");
        plan.add(&world, develop("xun")).unwrap();
        assert_eq!((plan.gold_spent(), plan.gold_left()), (cost, 10));
        assert_eq!(
            plan.check(&world, &develop("cao")),
            Err(PlanError::Command(CommandError::NotEnoughGold {
                need: cost,
                have: 10
            }))
        );
        plan.clear();
        assert_eq!(plan.gold_left(), cost + 10);
        assert!(plan.check(&world, &develop("cao")).is_ok());
    }

    #[test]
    fn troops_raised_first_can_march_and_troops_sent_are_gone() {
        let world = testkit::world();
        let state = world.new_game(1, Some("wei")).unwrap();
        let home = state.cities["a"].troops;
        let mut plan = Plan::new(&state, "wei");
        plan.add(
            &world,
            Command::Conscript {
                officer: "xun".into(),
                troops: 1_000,
            },
        )
        .unwrap();
        // The conscription runs in the domestic phase, before the march.
        let march = Command::March {
            from: "a".into(),
            to: "b".into(),
            officers: vec!["cao".into()],
            troops: home + 1_000,
        };
        plan.add(&world, march.clone()).unwrap();
        assert_eq!(plan.projected().cities["a"].troops, 0);
        // Without the conscription the march has too many troops and is dropped with it.
        let removed = plan.remove(&world, 0).unwrap();
        assert_eq!(removed.dropped.len(), 1);
        assert_eq!(removed.dropped[0].0, march);
        assert!(plan.is_empty());
        assert_eq!(plan.projected().cities["a"].troops, home);
    }

    #[test]
    fn two_recruiters_cannot_chase_the_same_officer() {
        let world = testkit::world();
        let state = world.new_game(1, Some("wei")).unwrap();
        let mut plan = Plan::new(&state, "wei");
        let recruit = |officer: &str| Command::Recruit {
            officer: officer.into(),
            target: "free1".into(),
        };
        plan.add(&world, recruit("cao")).unwrap();
        assert_eq!(
            plan.check(&world, &recruit("xun")),
            Err(PlanError::AlreadyTargeted("free1".into()))
        );
        // Chance is not projected: the target is still free.
        assert!(plan.projected().officers["free1"].is_free());
        assert_eq!(plan.gold_spent(), world.balance.recruit.cost_gold);
    }

    #[test]
    fn developing_twice_counts_the_first_gain() {
        let world = testkit::world();
        let mut state = world.new_game(1, Some("wei")).unwrap();
        let max = world.balance.domestic.value_max;
        state.cities.get_mut("a").unwrap().commerce = max - 1;
        let mut plan = Plan::new(&state, "wei");
        plan.add(&world, develop("xun")).unwrap();
        assert_eq!(plan.projected().cities["a"].commerce, max);
        assert_eq!(
            plan.check(&world, &develop("cao")),
            Err(PlanError::Command(CommandError::AtMaximum))
        );
    }

    #[test]
    fn effects_preview_the_rules() {
        let world = testkit::world();
        let state = world.new_game(1, Some("wei")).unwrap();
        let city = &state.cities["a"];
        let Some(Effect::Develop { from, to, .. }) = effect(&world, &state, "wei", &develop("xun"))
        else {
            panic!("develop has a develop effect");
        };
        let gain = rules::develop_gain(&world.balance.domestic, world.abilities("xun"));
        assert_eq!((from, to), (city.commerce, city.commerce + gain));
        let raise = Command::Conscript {
            officer: "xun".into(),
            troops: 1_000,
        };
        let Some(Effect::Conscript { gold, max, .. }) = effect(&world, &state, "wei", &raise)
        else {
            panic!("conscript has a conscript effect");
        };
        assert_eq!(gold, raise.cost(&world));
        assert!(max >= 1_000);
        let march = Command::March {
            from: "a".into(),
            to: "b".into(),
            officers: vec!["cao".into()],
            troops: 5_000,
        };
        assert!(matches!(
            effect(&world, &state, "wei", &march),
            Some(Effect::March { attack, defense }) if attack > defense
        ));
        assert_eq!(effect(&world, &state, "wei", &develop("nobody")), None);
    }

    #[test]
    fn a_planned_game_plays_like_the_turn_checks_it() {
        // Every command the plan accepts is carried out by the turn (none rejected).
        let world = testkit::world();
        let state = world.new_game(9, Some("wei")).unwrap();
        let mut plan = Plan::new(&state, "wei");
        for cmd in [
            develop("xun"),
            Command::Conscript {
                officer: "cao".into(),
                troops: 1_000,
            },
        ] {
            plan.add(&world, cmd).unwrap();
        }
        let mut played = state.clone();
        let orders = [("wei".to_string(), plan.commands().to_vec())].into();
        let report = turn::play_turn(&world, &mut played, &orders);
        assert!(
            !report
                .events
                .iter()
                .any(|e| matches!(e, turn::Event::Rejected { .. })),
            "{:?}",
            report.events
        );
    }
}
