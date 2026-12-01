//! The changing state of a strategy game: what a save file holds.

use crate::Id;
use hero_core::rng::Rng;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GameState {
    pub scenario: Id,
    pub world: u8,
    /// The seed the game started with (AI plans derive their randomness from it).
    pub seed: u64,
    /// 1 for the first turn.
    pub turn: u32,
    pub rng: Rng,
    /// The faction the player commands; `None` when every faction is run by the AI.
    pub player: Option<Id>,
    pub factions: BTreeMap<Id, FactionState>,
    pub cities: BTreeMap<Id, CityState>,
    pub officers: BTreeMap<Id, OfficerState>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FactionState {
    pub name: String,
    pub leader: Id,
    pub color: String,
    pub gold: i64,
    pub food: i64,
    /// Research points per technology not finished yet.
    #[serde(default)]
    pub research: BTreeMap<Id, i64>,
    #[serde(default)]
    pub techs: BTreeSet<Id>,
    /// False once the faction has lost its last city or its last officer.
    pub alive: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CityState {
    pub owner: Option<Id>,
    /// People (not units of 10 000).
    pub population: i64,
    /// 민심, 0..=100.
    pub support: i32,
    /// 치안, 0..=100.
    pub order: i32,
    pub farming: i32,
    pub commerce: i32,
    pub defense: i32,
    pub troops: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OfficerState {
    /// `None` for free officers (재야) and captives.
    pub faction: Option<Id>,
    /// Where the officer is: `None` for a free officer, the holding city for a captive.
    pub city: Option<Id>,
    /// 0..=100; a captive keeps the loyalty to the faction it served.
    pub loyalty: i32,
    pub status: Status,
    /// Already given a command this turn.
    #[serde(default)]
    pub acted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Status {
    Active,
    Injured { turns: u32 },
    Captive { holder: Id },
}

impl OfficerState {
    pub fn is_active(&self) -> bool {
        self.status == Status::Active
    }

    pub fn is_free(&self) -> bool {
        self.faction.is_none() && self.status == Status::Active
    }

    pub fn is_captive(&self) -> bool {
        matches!(self.status, Status::Captive { .. })
    }

    /// Serves `faction` (active, injured or busy), not as a captive.
    pub fn serves(&self, faction: &str) -> bool {
        self.faction.as_deref() == Some(faction) && !self.is_captive()
    }
}

impl GameState {
    pub fn alive_factions(&self) -> impl Iterator<Item = (&Id, &FactionState)> {
        self.factions.iter().filter(|(_, f)| f.alive)
    }

    pub fn cities_of<'a>(&'a self, faction: &'a str) -> impl Iterator<Item = &'a Id> + 'a {
        self.cities
            .iter()
            .filter(move |(_, c)| c.owner.as_deref() == Some(faction))
            .map(|(id, _)| id)
    }

    /// Officers serving `faction` stationed in `city` (any status but captive), by id.
    pub fn officers_in<'a>(
        &'a self,
        faction: &'a str,
        city: &'a str,
    ) -> impl Iterator<Item = &'a Id> + 'a {
        self.officers
            .iter()
            .filter(move |(_, o)| o.serves(faction) && o.city.as_deref() == Some(city))
            .map(|(id, _)| id)
    }

    /// Officers of `faction` in `city` that can still take a command this turn.
    pub fn ready_officers(&self, faction: &str, city: &str) -> Vec<Id> {
        self.officers_in(faction, city)
            .filter(|id| {
                let o = &self.officers[*id];
                o.is_active() && !o.acted
            })
            .cloned()
            .collect()
    }

    /// Free officers (재야), by id.
    pub fn free_officers(&self) -> impl Iterator<Item = &Id> {
        self.officers
            .iter()
            .filter(|(_, o)| o.is_free())
            .map(|(id, _)| id)
    }

    /// Captives held by `faction` in `city`.
    pub fn captives_in<'a>(
        &'a self,
        faction: &'a str,
        city: &'a str,
    ) -> impl Iterator<Item = &'a Id> + 'a {
        self.officers
            .iter()
            .filter(move |(_, o)| {
                o.city.as_deref() == Some(city)
                    && matches!(&o.status, Status::Captive { holder } if holder == faction)
            })
            .map(|(id, _)| id)
    }

    /// Total troops of a faction over its cities.
    pub fn troops_of(&self, faction: &str) -> i64 {
        self.cities
            .values()
            .filter(|c| c.owner.as_deref() == Some(faction))
            .map(|c| c.troops as i64)
            .sum()
    }
}
