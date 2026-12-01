//! The static world files: `strategy/cities.toml` and `strategy/scenario.toml`.

use crate::Id;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Grade {
    Large,
    Medium,
    Small,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CitiesFile {
    /// Width and height of the map the city positions are on.
    pub map_size: [i32; 2],
    #[serde(default)]
    pub city: Vec<CityDef>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CityDef {
    pub id: Id,
    pub name: String,
    pub country: String,
    pub region: String,
    pub grade: Grade,
    #[serde(default)]
    pub industry: String,
    /// In units of 10 000 people (만 명), as in the city database.
    pub population: i64,
    pub farming: i32,
    pub commerce: i32,
    /// Walls.
    pub defense: i32,
    pub pos: [i32; 2],
    pub neighbors: Vec<Id>,
}

/// People per unit of [`CityDef::population`].
pub const PEOPLE_PER_UNIT: i64 = 10_000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ScenarioDef {
    pub id: Id,
    pub title: String,
    /// 1 history, 2 myth, 3 fantasy, 4 modern: decides the magic and science battle bonuses.
    pub world: u8,
    #[serde(default)]
    pub faction: Vec<FactionDef>,
    #[serde(default)]
    pub garrison: Vec<GarrisonDef>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct FactionDef {
    pub id: Id,
    pub name: String,
    pub leader: Id,
    /// `#rrggbb`, the faction's colour on the map.
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GarrisonDef {
    pub city: Id,
    pub faction: Id,
    pub officers: Vec<Id>,
    /// Starting troops; by default `start.garrison_troops` of the city's grade.
    #[serde(default)]
    pub troops: Option<i32>,
}
