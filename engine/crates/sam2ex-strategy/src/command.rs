//! Commands a faction gives its officers for one turn, and the checks that decide whether a
//! command can be carried out in the current state.
//!
//! Every command is given by officers standing in a city of their faction, each officer at most
//! once per turn. [`check`] is what the screens and the AI ask before planning; the turn runs it
//! again before carrying a command out, because earlier commands of the turn change the state.

use crate::rules;
use crate::state::{GameState, Status};
use crate::world::World;
use crate::Id;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Focus {
    /// 농업 개발.
    Farming,
    /// 상업 개발.
    Commerce,
    /// 치안 유지: public order and support.
    Order,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Command {
    Develop {
        officer: Id,
        focus: Focus,
    },
    /// 방어 강화: repair and raise the walls.
    Fortify {
        officer: Id,
    },
    /// 기술 개발 towards `tech`.
    Research {
        officer: Id,
        tech: Id,
    },
    Conscript {
        officer: Id,
        troops: i32,
    },
    /// Recruit a free officer (재야).
    Recruit {
        officer: Id,
        target: Id,
    },
    /// Win over a captive held in the officer's city.
    Persuade {
        officer: Id,
        captive: Id,
    },
    /// Move officers and troops to a neighbouring city of the faction (officers may be empty).
    Move {
        from: Id,
        to: Id,
        officers: Vec<Id>,
        troops: i32,
    },
    /// Attack a neighbouring city that the faction does not hold.
    March {
        from: Id,
        to: Id,
        officers: Vec<Id>,
        troops: i32,
    },
}

/// When in the turn a command is carried out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Phase {
    Domestic,
    Movement,
    Battle,
}

impl Command {
    pub fn phase(&self) -> Phase {
        match self {
            Command::Move { .. } => Phase::Movement,
            Command::March { .. } => Phase::Battle,
            _ => Phase::Domestic,
        }
    }

    /// The officers the command occupies.
    pub fn officers(&self) -> Vec<&Id> {
        match self {
            Command::Develop { officer, .. }
            | Command::Fortify { officer }
            | Command::Research { officer, .. }
            | Command::Conscript { officer, .. }
            | Command::Recruit { officer, .. }
            | Command::Persuade { officer, .. } => vec![officer],
            Command::Move { officers, .. } | Command::March { officers, .. } => {
                officers.iter().collect()
            }
        }
    }

    /// Gold the command costs now (conscription: its troops; others: a flat cost or nothing).
    pub fn cost(&self, world: &World) -> i64 {
        let b = &world.balance;
        match self {
            Command::Develop { .. } | Command::Fortify { .. } | Command::Research { .. } => {
                b.domestic.cost_gold
            }
            Command::Conscript { troops, .. } => rules::conscript_cost(&b.conscript, *troops),
            Command::Recruit { .. } | Command::Persuade { .. } => b.recruit.cost_gold,
            Command::Move { .. } | Command::March { .. } => 0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error, Serialize, Deserialize)]
pub enum CommandError {
    #[error("`{0}` is not an officer of the faction")]
    NotOurOfficer(Id),
    #[error("`{0}` cannot act (injured, captive or already busy this turn)")]
    OfficerBusy(Id),
    #[error("`{officer}` is not in `{city}`")]
    NotThere { officer: Id, city: Id },
    #[error("`{0}` is not a city of the faction")]
    NotOurCity(Id),
    #[error("`{0}` already belongs to the faction")]
    AlreadyOurs(Id),
    #[error("`{from}` and `{to}` are not neighbours")]
    NotAdjacent { from: Id, to: Id },
    #[error("needs {need} gold, the faction has {have}")]
    NotEnoughGold { need: i64, have: i64 },
    #[error("needs between 1 and {max} troops")]
    BadTroops { max: i32 },
    #[error("at most {max} officers can march together")]
    TooManyOfficers { max: usize },
    #[error("an attack needs at least one officer")]
    NoOfficer,
    #[error("unknown technology `{0}`")]
    UnknownTech(Id),
    #[error("`{0}` is already researched")]
    TechDone(Id),
    #[error("`{0}` is not a free officer")]
    NotFree(Id),
    #[error("`{0}` is not a captive of the faction in this city")]
    NotOurCaptive(Id),
    #[error("public order {order} is below {min}: no conscription")]
    OrderTooLow { order: i32, min: i32 },
    #[error("this value is already at its maximum")]
    AtMaximum,
    #[error("the faction has fallen")]
    FactionFallen,
    #[error("the same officer is named twice")]
    DuplicateOfficer,
}

/// The city an officer of `faction` stands in, if it can act there now.
fn acting_city(state: &GameState, faction: &str, officer: &str) -> Result<Id, CommandError> {
    let o = state
        .officers
        .get(officer)
        .filter(|o| o.serves(faction))
        .ok_or_else(|| CommandError::NotOurOfficer(officer.into()))?;
    if o.status != Status::Active || o.acted {
        return Err(CommandError::OfficerBusy(officer.into()));
    }
    let city = o
        .city
        .clone()
        .ok_or_else(|| CommandError::NotOurOfficer(officer.into()))?;
    if state.cities[&city].owner.as_deref() != Some(faction) {
        return Err(CommandError::NotOurCity(city));
    }
    Ok(city)
}

fn afford(state: &GameState, faction: &str, need: i64) -> Result<(), CommandError> {
    let have = state.factions[faction].gold;
    if have < need {
        return Err(CommandError::NotEnoughGold { need, have });
    }
    Ok(())
}

/// Officers marching or moving together must all stand in `from`, each named once.
fn group(
    state: &GameState,
    faction: &str,
    from: &str,
    officers: &[Id],
) -> Result<(), CommandError> {
    let mut seen = std::collections::BTreeSet::new();
    for id in officers {
        if !seen.insert(id) {
            return Err(CommandError::DuplicateOfficer);
        }
        let city = acting_city(state, faction, id)?;
        if city != from {
            return Err(CommandError::NotThere {
                officer: id.clone(),
                city: from.into(),
            });
        }
    }
    Ok(())
}

/// Whether `faction` can carry out `command` now.
pub fn check(
    world: &World,
    state: &GameState,
    faction: &str,
    command: &Command,
) -> Result<(), CommandError> {
    if !state.factions.get(faction).is_some_and(|f| f.alive) {
        return Err(CommandError::FactionFallen);
    }
    afford(state, faction, command.cost(world))?;
    let max = world.balance.domestic.value_max;
    match command {
        Command::Develop { officer, focus } => {
            let city = &state.cities[&acting_city(state, faction, officer)?];
            let maxed = match focus {
                Focus::Farming => city.farming >= max,
                Focus::Commerce => city.commerce >= max,
                Focus::Order => city.order >= 100 && city.support >= 100,
            };
            if maxed {
                return Err(CommandError::AtMaximum);
            }
        }
        Command::Fortify { officer } => {
            if state.cities[&acting_city(state, faction, officer)?].defense >= max {
                return Err(CommandError::AtMaximum);
            }
        }
        Command::Research { officer, tech } => {
            acting_city(state, faction, officer)?;
            if world.balance.tech(tech).is_none() {
                return Err(CommandError::UnknownTech(tech.clone()));
            }
            if state.factions[faction].techs.contains(tech) {
                return Err(CommandError::TechDone(tech.clone()));
            }
        }
        Command::Conscript { officer, troops } => {
            let city_id = acting_city(state, faction, officer)?;
            let city = &state.cities[&city_id];
            let min = world.balance.conscript.min_order;
            if city.order < min {
                return Err(CommandError::OrderTooLow {
                    order: city.order,
                    min,
                });
            }
            let charm = world.abilities(officer).charm;
            let most = rules::conscript_max(&world.balance.conscript, city.population, charm);
            if *troops < 1 || *troops > most {
                return Err(CommandError::BadTroops { max: most });
            }
        }
        Command::Recruit { officer, target } => {
            acting_city(state, faction, officer)?;
            if !state.officers.get(target).is_some_and(|o| o.is_free()) {
                return Err(CommandError::NotFree(target.clone()));
            }
        }
        Command::Persuade { officer, captive } => {
            let city = acting_city(state, faction, officer)?;
            if !state.captives_in(faction, &city).any(|c| c == captive) {
                return Err(CommandError::NotOurCaptive(captive.clone()));
            }
        }
        Command::Move {
            from,
            to,
            officers,
            troops,
        }
        | Command::March {
            from,
            to,
            officers,
            troops,
        } => {
            let marching = matches!(command, Command::March { .. });
            let origin = state
                .cities
                .get(from)
                .ok_or_else(|| CommandError::NotOurCity(from.clone()))?;
            if origin.owner.as_deref() != Some(faction) {
                return Err(CommandError::NotOurCity(from.clone()));
            }
            if !world.are_neighbors(from, to) {
                return Err(CommandError::NotAdjacent {
                    from: from.clone(),
                    to: to.clone(),
                });
            }
            let ours = state.cities[to].owner.as_deref() == Some(faction);
            if marching && ours {
                return Err(CommandError::AlreadyOurs(to.clone()));
            }
            if !marching && !ours {
                return Err(CommandError::NotOurCity(to.clone()));
            }
            if marching && officers.is_empty() {
                return Err(CommandError::NoOfficer);
            }
            let limit = world.balance.battle.max_officers;
            if marching && officers.len() > limit {
                return Err(CommandError::TooManyOfficers { max: limit });
            }
            group(state, faction, from, officers)?;
            let least = if marching || officers.is_empty() {
                1
            } else {
                0
            };
            if *troops < least || *troops > origin.troops {
                return Err(CommandError::BadTroops { max: origin.troops });
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    #[test]
    fn officers_act_once_in_their_own_city() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        let develop = Command::Develop {
            officer: "xun".into(),
            focus: Focus::Commerce,
        };
        assert_eq!(check(&world, &state, "wei", &develop), Ok(()));
        assert_eq!(
            check(&world, &state, "shu", &develop),
            Err(CommandError::NotOurOfficer("xun".into()))
        );
        state.officers.get_mut("xun").unwrap().acted = true;
        assert_eq!(
            check(&world, &state, "wei", &develop),
            Err(CommandError::OfficerBusy("xun".into()))
        );
    }

    #[test]
    fn commands_cost_gold() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        state.factions.get_mut("wei").unwrap().gold = 10;
        let fortify = Command::Fortify {
            officer: "xun".into(),
        };
        assert!(matches!(
            check(&world, &state, "wei", &fortify),
            Err(CommandError::NotEnoughGold { need: 50, have: 10 })
        ));
    }

    #[test]
    fn marches_go_to_neighbouring_foreign_cities_with_an_officer() {
        let world = testkit::world();
        let state = world.new_game(1, None).unwrap();
        let march = |to: &str, officers: &[&str], troops| Command::March {
            from: "a".into(),
            to: to.into(),
            officers: officers.iter().map(|s| s.to_string()).collect(),
            troops,
        };
        assert_eq!(
            check(&world, &state, "wei", &march("b", &["cao"], 1_000)),
            Ok(())
        );
        assert!(matches!(
            check(&world, &state, "wei", &march("c", &["cao"], 1_000)),
            Err(CommandError::NotAdjacent { .. })
        ));
        assert_eq!(
            check(&world, &state, "wei", &march("b", &[], 1_000)),
            Err(CommandError::NoOfficer)
        );
        assert_eq!(
            check(&world, &state, "wei", &march("b", &["cao", "cao"], 1_000)),
            Err(CommandError::DuplicateOfficer)
        );
        assert!(matches!(
            check(&world, &state, "wei", &march("b", &["cao"], 1_000_000)),
            Err(CommandError::BadTroops { .. })
        ));
    }

    #[test]
    fn conscription_needs_order_and_has_a_ceiling() {
        let world = testkit::world();
        let mut state = world.new_game(1, None).unwrap();
        let raise = |troops| Command::Conscript {
            officer: "xun".into(),
            troops,
        };
        assert_eq!(check(&world, &state, "wei", &raise(1_000)), Ok(()));
        assert!(matches!(
            check(&world, &state, "wei", &raise(10_000)),
            Err(CommandError::BadTroops { .. })
        ));
        state.cities.get_mut("a").unwrap().order = 0;
        assert!(matches!(
            check(&world, &state, "wei", &raise(1_000)),
            Err(CommandError::OrderTooLow { .. })
        ));
    }

    #[test]
    fn recruiting_targets_free_officers_only() {
        let world = testkit::world();
        let state = world.new_game(1, None).unwrap();
        let recruit = |target: &str| Command::Recruit {
            officer: "cao".into(),
            target: target.into(),
        };
        assert_eq!(check(&world, &state, "wei", &recruit("free1")), Ok(()));
        assert_eq!(
            check(&world, &state, "wei", &recruit("liu")),
            Err(CommandError::NotFree("liu".into()))
        );
    }
}
