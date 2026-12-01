//! The static world (cities, scenario, balance, officers) loaded from a pack, its checks, and
//! the start of a new game.

use crate::balance::Balance;
use crate::data::{CitiesFile, CityDef, ScenarioDef, PEOPLE_PER_UNIT};
use crate::state::{CityState, FactionState, GameState, OfficerState, Status};
use crate::Id;
use hero_core::abilities::{Abilities, ABILITY_MAX};
use hero_core::pack::{FileSource, Pack, PackError};
use hero_core::rng::Rng;
use serde::de::DeserializeOwned;
use std::collections::{BTreeMap, BTreeSet};

pub const CITIES_FILE: &str = "strategy/cities.toml";
pub const SCENARIO_FILE: &str = "strategy/scenario.toml";
pub const BALANCE_FILE: &str = "strategy/balance.toml";

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum StrategyError {
    #[error("{file}: file not found in any layer of the pack")]
    Missing { file: String },
    #[error("{file}: {msg}")]
    Parse { file: String, msg: String },
    #[error("strategy data is inconsistent:\n  - {}", .0.join("\n  - "))]
    Invalid(Vec<String>),
}

/// An officer as the strategy layer sees it: the pack officer's name and abilities.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OfficerInfo {
    pub id: Id,
    pub name: String,
    pub abilities: Abilities,
}

#[derive(Debug, Clone, PartialEq)]
pub struct World {
    pub map_size: [i32; 2],
    pub cities: BTreeMap<Id, CityDef>,
    pub scenario: ScenarioDef,
    pub balance: Balance,
    /// Every pack officer with `abilities` (officers without them stay out of the strategy layer).
    pub officers: BTreeMap<Id, OfficerInfo>,
}

fn parse<T: DeserializeOwned>(file: &str, text: &str) -> Result<T, StrategyError> {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    toml::from_str(text).map_err(|e| StrategyError::Parse {
        file: file.to_string(),
        msg: e.to_string().trim_end().to_string(),
    })
}

/// The file `rel` of the nearest layer that has it, with its path.
fn read_nearest(
    pack: &Pack,
    src: &dyn FileSource,
    rel: &str,
) -> Result<(String, String), StrategyError> {
    for layer in &pack.layers {
        let path = layer.file(rel);
        match src.read_text(&path) {
            Ok(text) => return Ok((path, text)),
            Err(PackError::Missing { .. }) => continue,
            Err(e) => {
                return Err(StrategyError::Parse {
                    file: path,
                    msg: e.to_string(),
                })
            }
        }
    }
    Err(StrategyError::Missing {
        file: rel.to_string(),
    })
}

impl World {
    /// Load the strategy files of `pack` (read through `src`, the source the pack was loaded
    /// from) and check them against each other and the pack's officers.
    pub fn load(pack: &Pack, src: &dyn FileSource) -> Result<World, StrategyError> {
        let (cities_path, cities) = read_nearest(pack, src, CITIES_FILE)?;
        let (scenario_path, scenario) = read_nearest(pack, src, SCENARIO_FILE)?;
        let (balance_path, balance) = read_nearest(pack, src, BALANCE_FILE)?;
        let officers = pack.officers.values().filter_map(|o| {
            o.abilities.map(|abilities| OfficerInfo {
                id: o.id.clone(),
                name: o.name.clone(),
                abilities,
            })
        });
        World::from_files(
            (&cities_path, &cities),
            (&scenario_path, &scenario),
            (&balance_path, &balance),
            officers,
        )
    }

    /// Build a world from the texts of the three files (each with its name for errors).
    pub fn from_files(
        cities: (&str, &str),
        scenario: (&str, &str),
        balance: (&str, &str),
        officers: impl IntoIterator<Item = OfficerInfo>,
    ) -> Result<World, StrategyError> {
        let cities_file: CitiesFile = parse(cities.0, cities.1)?;
        let scenario: ScenarioDef = parse(scenario.0, scenario.1)?;
        let balance: Balance = parse(balance.0, balance.1)?;
        let mut problems = Vec::new();
        let mut city_map = BTreeMap::new();
        for city in cities_file.city {
            if let Some(old) = city_map.insert(city.id.clone(), city) {
                problems.push(format!("city `{}` is defined twice", old.id));
            }
        }
        let world = World {
            map_size: cities_file.map_size,
            cities: city_map,
            scenario,
            balance,
            officers: officers.into_iter().map(|o| (o.id.clone(), o)).collect(),
        };
        problems.extend(world.problems());
        if problems.is_empty() {
            Ok(world)
        } else {
            Err(StrategyError::Invalid(problems))
        }
    }

    pub fn city(&self, id: &str) -> Option<&CityDef> {
        self.cities.get(id)
    }

    pub fn officer(&self, id: &str) -> Option<&OfficerInfo> {
        self.officers.get(id)
    }

    /// Abilities of an officer of this world. Panics for an unknown id: the state only ever
    /// holds officers of its world.
    pub fn abilities(&self, id: &str) -> &Abilities {
        &self.officers[id].abilities
    }

    pub fn are_neighbors(&self, a: &str, b: &str) -> bool {
        self.cities
            .get(a)
            .is_some_and(|c| c.neighbors.iter().any(|n| n == b))
    }

    pub fn neighbors<'a>(&'a self, city: &str) -> impl Iterator<Item = &'a Id> + 'a {
        self.cities
            .get(city)
            .into_iter()
            .flat_map(|c| c.neighbors.iter())
    }

    /// Everything that makes the data unusable, in a stable order.
    fn problems(&self) -> Vec<String> {
        let mut out: Vec<String> = self
            .balance
            .problems()
            .into_iter()
            .map(|p| format!("balance: {p}"))
            .collect();
        for (id, city) in &self.cities {
            let in_range = |v: i32| (0..=ABILITY_MAX).contains(&v);
            if !(in_range(city.farming) && in_range(city.commerce) && in_range(city.defense)) {
                out.push(format!(
                    "city `{id}`: farming, commerce and defense must be within 0..=999"
                ));
            }
            if city.population < 0 {
                out.push(format!("city `{id}`: negative population"));
            }
            if city.neighbors.is_empty() {
                out.push(format!("city `{id}` has no neighbours"));
            }
            for n in &city.neighbors {
                if n == id {
                    out.push(format!("city `{id}` lists itself as a neighbour"));
                } else if !self.cities.contains_key(n) {
                    out.push(format!("city `{id}`: unknown neighbour `{n}`"));
                } else if !self.are_neighbors(n, id) {
                    out.push(format!(
                        "city `{id}` lists `{n}` as a neighbour, but not the other way round"
                    ));
                }
            }
        }
        let scenario = &self.scenario;
        let mut faction_ids = BTreeSet::new();
        for f in &scenario.faction {
            if !faction_ids.insert(f.id.as_str()) {
                out.push(format!("scenario: faction `{}` is defined twice", f.id));
            }
        }
        let mut garrisoned: BTreeMap<&str, &str> = BTreeMap::new();
        let mut held = BTreeSet::new();
        for g in &scenario.garrison {
            if !self.cities.contains_key(&g.city) {
                out.push(format!("scenario: garrison in unknown city `{}`", g.city));
            }
            if !held.insert(g.city.as_str()) {
                out.push(format!("scenario: city `{}` is garrisoned twice", g.city));
            }
            if !faction_ids.contains(g.faction.as_str()) {
                out.push(format!(
                    "scenario: garrison of `{}` names unknown faction `{}`",
                    g.city, g.faction
                ));
            }
            for o in &g.officers {
                if !self.officers.contains_key(o) {
                    out.push(format!(
                        "scenario: `{o}` in `{}` is not an officer of this pack with abilities",
                        g.city
                    ));
                }
                if garrisoned.insert(o, &g.faction).is_some() {
                    out.push(format!("scenario: officer `{o}` is garrisoned twice"));
                }
            }
        }
        for f in &scenario.faction {
            if garrisoned.get(f.leader.as_str()) != Some(&f.id.as_str()) {
                out.push(format!(
                    "scenario: lord `{}` of `{}` is not garrisoned in a city of the faction",
                    f.leader, f.id
                ));
            }
        }
        out
    }

    /// The state at the first turn: scenario factions in their cities, every other officer free,
    /// unheld cities defended by local troops.
    pub fn new_game(&self, seed: u64, player: Option<&str>) -> Result<GameState, StrategyError> {
        if let Some(p) = player {
            if !self.scenario.faction.iter().any(|f| f.id == p) {
                return Err(StrategyError::Invalid(vec![format!(
                    "unknown player faction `{p}`"
                )]));
            }
        }
        let start = &self.balance.start;
        let factions = self
            .scenario
            .faction
            .iter()
            .map(|f| {
                let state = FactionState {
                    name: f.name.clone(),
                    leader: f.leader.clone(),
                    color: f.color.clone(),
                    gold: start.faction_gold,
                    food: start.faction_food,
                    research: BTreeMap::new(),
                    techs: BTreeSet::new(),
                    alive: true,
                };
                (f.id.clone(), state)
            })
            .collect();
        let garrisons: BTreeMap<&str, _> = self
            .scenario
            .garrison
            .iter()
            .map(|g| (g.city.as_str(), g))
            .collect();
        let cities = self
            .cities
            .iter()
            .map(|(id, def)| {
                let population = def.population * PEOPLE_PER_UNIT;
                let (owner, troops) = match garrisons.get(id.as_str()) {
                    Some(g) => (
                        Some(g.faction.clone()),
                        g.troops
                            .unwrap_or_else(|| start.garrison_troops.get(def.grade)),
                    ),
                    None => (
                        None,
                        (population as f64 * start.neutral_troops_per_person).floor() as i32,
                    ),
                };
                let state = CityState {
                    owner,
                    population,
                    support: start.support,
                    order: start.order,
                    farming: def.farming,
                    commerce: def.commerce,
                    defense: def.defense,
                    troops,
                };
                (id.clone(), state)
            })
            .collect();
        let mut officers: BTreeMap<Id, OfficerState> = self
            .officers
            .keys()
            .map(|id| {
                let free = OfficerState {
                    faction: None,
                    city: None,
                    loyalty: 0,
                    status: Status::Active,
                    acted: false,
                };
                (id.clone(), free)
            })
            .collect();
        for g in &self.scenario.garrison {
            for o in &g.officers {
                let officer = officers
                    .get_mut(o)
                    .expect("checked when the world was loaded");
                officer.faction = Some(g.faction.clone());
                officer.city = Some(g.city.clone());
                officer.loyalty = start.loyalty;
            }
        }
        for f in &self.scenario.faction {
            officers.get_mut(&f.leader).expect("checked").loyalty = 100;
        }
        Ok(GameState {
            scenario: self.scenario.id.clone(),
            world: self.scenario.world,
            seed,
            turn: 1,
            rng: Rng::new(seed),
            player: player.map(str::to_string),
            factions,
            cities,
            officers,
        })
    }
}

#[cfg(test)]
mod tests {
    use crate::testkit;
    use crate::StrategyError;

    #[test]
    fn the_test_world_loads_and_starts() {
        let world = testkit::world();
        let state = world.new_game(7, Some("wei")).unwrap();
        assert_eq!(state.turn, 1);
        assert_eq!(state.cities["a"].owner.as_deref(), Some("wei"));
        assert_eq!(state.cities["a"].population, 50 * 10_000);
        assert_eq!(state.officers["cao"].loyalty, 100, "a lord is fully loyal");
        assert_eq!(state.officers["xun"].loyalty, world.balance.start.loyalty);
        assert!(state.officers["free1"].is_free());
        let neutral = &state.cities["c"];
        assert_eq!(neutral.owner, None);
        assert!(neutral.troops > 0, "unheld cities have local defenders");
    }

    #[test]
    fn unknown_player_faction_is_rejected() {
        assert!(testkit::world().new_game(1, Some("han")).is_err());
    }

    #[test]
    fn inconsistent_data_lists_every_problem() {
        let cities =
            testkit::CITIES.replace(r#"neighbors = ["a", "c"]"#, r#"neighbors = ["a", "zz"]"#);
        let scenario = testkit::SCENARIO.replace(r#"leader = "liu""#, r#"leader = "xun""#);
        let err = testkit::world_from(&cities, &scenario).unwrap_err();
        let StrategyError::Invalid(problems) = err else {
            panic!("expected Invalid, got {err:?}");
        };
        let text = problems.join("\n");
        assert!(text.contains("unknown neighbour `zz`"), "{text}");
        assert!(
            text.contains("lists `b` as a neighbour, but not the other way round"),
            "{text}"
        );
        assert!(text.contains("lord `xun` of `shu`"), "{text}");
    }

    #[test]
    fn the_shipped_balance_is_consistent() {
        assert!(testkit::world().balance.problems().is_empty());
    }
}
