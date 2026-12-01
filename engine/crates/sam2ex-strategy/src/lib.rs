//! Sam2Ex strategy layer: the world map of cities, factions and officers above the tactical
//! battles of `hero-core`.
//!
//! Data (in a world pack, nearest layer first):
//! - `strategy/cities.toml`: cities with population, farming, commerce, walls, map position and
//!   neighbours ([`data::CitiesFile`]);
//! - `strategy/scenario.toml`: factions, their lords and the officers garrisoned in their cities
//!   ([`data::ScenarioDef`]); every other officer of the pack that has `abilities` starts free;
//! - `strategy/balance.toml`: every coefficient of the rules ([`balance::Balance`]).
//!
//! A turn ([`turn`]) runs the factions' orders in fixed phases — domestic affairs, diplomacy (no
//! effect yet), movement, battles — then settles income, food, recovery, loyalty and support and
//! checks for the end of the game. Battles are handed back to the caller as
//! [`battle::BattleSetup`]s so the game can play them on the tactical map; [`battle::auto_resolve`]
//! settles them by formula (AI against AI, simulations). Everything random draws from the state's
//! [`hero_core::rng::Rng`], so the same seed and orders give the same game.
//!
//! The roles of the abilities that the battle formulas do not use:
//! - 정치 (politics): domestic gains, income bonus, public order and support;
//! - 매력 (charm): recruiting and persuading captives, loyalty, conscription size and support loss;
//! - 과학 (science): research, siege (weakens the walls' bonus), wall repair.

pub mod ai;
pub mod balance;
pub mod battle;
pub mod command;
pub mod data;
pub mod plan;
pub mod rules;
pub mod save;
pub mod sim;
pub mod state;
pub mod text;
pub mod turn;
pub mod world;

#[cfg(test)]
pub(crate) mod testkit;

pub use hero_core::data::Id;
pub use world::{StrategyError, World};
