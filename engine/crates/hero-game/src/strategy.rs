//! The Sam2Ex strategy game being played: the world loaded from the pack, the state, the
//! player's plan for the turn and the last turn's report ([`StrategyGame`], kept in
//! [`crate::app::Ctx::strategy`]), and its save slots in the key/value storage.
//!
//! A pack has a strategy game when it carries the strategy files (`extra_files` in its
//! `pack.toml`, read into `Pack::extra`). The strategy screens are in
//! [`crate::screens::strategy`].
//!
//! # Saves
//!
//! Every slot is three keys: the save itself (`sam2ex_strategy::save` JSON), the previous save
//! of the slot (`…-bak`, read when the save is damaged) and a small summary for the slot list
//! (`…-info`). The automatic slot is written at the end of every turn.

use crate::platform::storage::KeyValueStore;
use hero_core::pack::Pack;
use sam2ex_strategy::plan::Plan;
use sam2ex_strategy::state::GameState;
use sam2ex_strategy::turn::{self, Outcome, TurnReport};
use sam2ex_strategy::world::SCENARIO_FILE;
use sam2ex_strategy::{ai, save, World};
use serde::{Deserialize, Serialize};
use std::rc::Rc;

/// Whether `pack` carries strategy data (any layer lists the scenario file).
pub fn has_strategy(pack: &Pack) -> bool {
    pack.layers
        .iter()
        .any(|layer| pack.extra.contains_key(&layer.file(SCENARIO_FILE)))
}

/// The strategy world of `pack`, or why it cannot be played.
pub fn load_world(pack: &Pack) -> Result<World, String> {
    World::load(pack, &pack.extra).map_err(|e| e.to_string())
}

pub struct StrategyGame {
    pub world: Rc<World>,
    /// Id of the pack the game belongs to (its saves are kept per pack).
    pub pack_id: String,
    pub state: GameState,
    /// The player's commands for the current turn.
    pub plan: Plan,
    /// What happened in the last turn played.
    pub last_report: Option<TurnReport>,
    pub outcome: Outcome,
    /// A city an overlay (the info lists) asks the strategy screen to show; taken when the
    /// screen is back on top.
    pub focus_request: Option<sam2ex_strategy::Id>,
}

impl StrategyGame {
    /// A new game in which the player commands `faction`.
    pub fn new(
        world: Rc<World>,
        pack_id: &str,
        seed: u64,
        faction: &str,
    ) -> Result<StrategyGame, String> {
        let state = world
            .new_game(seed, Some(faction))
            .map_err(|e| e.to_string())?;
        Ok(StrategyGame::resume(world, pack_id, state))
    }

    /// Continue from a saved state.
    pub fn resume(world: Rc<World>, pack_id: &str, state: GameState) -> StrategyGame {
        let player = state.player.clone().unwrap_or_default();
        StrategyGame {
            plan: Plan::new(&state, &player),
            world,
            pack_id: pack_id.to_string(),
            outcome: Outcome::Continue,
            state,
            last_report: None,
            focus_request: None,
        }
    }

    /// The faction the player commands.
    pub fn player(&self) -> &str {
        self.plan.faction()
    }

    pub fn is_over(&self) -> bool {
        self.outcome != Outcome::Continue
    }

    /// Play the turn: the player's plan and the computer factions' orders, battles decided by
    /// formula. Starts a new plan for the next turn.
    pub fn end_turn(&mut self) -> &TurnReport {
        let mut orders = ai::orders(&self.world, &self.state);
        orders.insert(self.player().to_string(), self.plan.commands().to_vec());
        let report = turn::play_turn(&self.world, &mut self.state, &orders);
        self.outcome = report.outcome.clone();
        self.plan = Plan::new(&self.state, self.player());
        self.last_report.insert(report)
    }
}

/// A strategy save slot.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Slot {
    /// Written at the end of every turn.
    Auto,
    /// 1..=[`MANUAL_SLOTS`].
    Manual(u8),
}

pub const MANUAL_SLOTS: u8 = 5;

impl Slot {
    pub fn all() -> impl Iterator<Item = Slot> {
        std::iter::once(Slot::Auto).chain((1..=MANUAL_SLOTS).map(Slot::Manual))
    }

    pub fn name(self) -> String {
        match self {
            Slot::Auto => "자동 기록".into(),
            Slot::Manual(n) => format!("기록 {n}"),
        }
    }

    fn suffix(self) -> String {
        match self {
            Slot::Auto => "auto".into(),
            Slot::Manual(n) => n.to_string(),
        }
    }

    /// Storage key of the slot for `pack_id`; `part` is "" (the save), "-bak" or "-info".
    fn key(self, pack_id: &str, part: &str) -> String {
        let plain = !pack_id.is_empty()
            && pack_id.len() <= 40
            && pack_id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_');
        let pack = if plain {
            pack_id.to_string()
        } else {
            // FNV-1a: stable across runs, keeps keys valid for any pack id.
            let mut h: u64 = 0xcbf2_9ce4_8422_2325;
            for b in pack_id.bytes() {
                h = (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3);
            }
            format!("{h:016x}")
        };
        format!("strat_{pack}_{}{part}", self.suffix())
    }
}

/// What the slot list shows of a save without reading it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SlotInfo {
    pub turn: u32,
    pub faction: String,
    pub cities: usize,
    /// Seconds since the Unix epoch.
    pub saved_at: u64,
}

/// Write `game` into `slot`, keeping the slot's previous save as its backup.
pub fn save(store: &mut dyn KeyValueStore, slot: Slot, game: &StrategyGame) -> Result<(), String> {
    let pack = &game.pack_id;
    let err = |e: crate::platform::storage::StorageError| e.to_string();
    if let Some(previous) = store.get(&slot.key(pack, "")).map_err(err)? {
        store.set(&slot.key(pack, "-bak"), &previous).map_err(err)?;
    }
    store
        .set(&slot.key(pack, ""), &save::to_json(pack, &game.state))
        .map_err(err)?;
    let player = game.player();
    let info = SlotInfo {
        turn: game.state.turn,
        faction: game
            .state
            .factions
            .get(player)
            .map_or(player.to_string(), |f| f.name.clone()),
        cities: game.state.cities_of(player).count(),
        saved_at: crate::platform::unix_now(),
    };
    let info = serde_json::to_string(&info).expect("slot info serialises");
    store.set(&slot.key(pack, "-info"), &info).map_err(err)
}

/// The summary of the save in `slot`, if there is one.
pub fn slot_info(store: &dyn KeyValueStore, slot: Slot, pack_id: &str) -> Option<SlotInfo> {
    let text = store.get(&slot.key(pack_id, "-info")).ok()??;
    serde_json::from_str(&text).ok()
}

/// A save read back.
#[derive(Debug)]
pub struct Loaded {
    pub state: GameState,
    /// The save was damaged and the slot's previous save was read instead.
    pub from_backup: bool,
}

/// Read the save in `slot` for `pack_id`, falling back to its backup when it is damaged.
pub fn load(store: &dyn KeyValueStore, slot: Slot, pack_id: &str) -> Result<Loaded, String> {
    let read = |part: &str| -> Result<GameState, String> {
        let key = slot.key(pack_id, part);
        let text = store
            .get(&key)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| format!("{}에 기록이 없습니다.", slot.name()))?;
        let file = save::from_json(&key, &text).map_err(|e| e.to_string())?;
        if file.pack != pack_id {
            return Err(format!("다른 데이터 팩({})의 기록입니다.", file.pack));
        }
        Ok(file.state)
    };
    match read("") {
        Ok(state) => Ok(Loaded {
            state,
            from_backup: false,
        }),
        Err(first) => match read("-bak") {
            Ok(state) => Ok(Loaded {
                state,
                from_backup: true,
            }),
            Err(_) => Err(first),
        },
    }
}

/// A two-city world for tests: 낙양 (`a`, 위 with `cao`) next to 허창 (`b`, 촉 with `liu`), and
/// a free officer `wen`.
#[cfg(test)]
pub(crate) mod testkit {
    use super::*;

    const CITIES: &str = r#"
map_size = [100, 100]

[[city]]
id = "a"
name = "낙양"
country = "중국"
region = "중원"
grade = "large"
population = 50
farming = 600
commerce = 880
defense = 700
pos = [10, 10]
neighbors = ["b"]

[[city]]
id = "b"
name = "허창"
country = "중국"
region = "중원"
grade = "small"
population = 5
farming = 300
commerce = 300
defense = 200
pos = [30, 10]
neighbors = ["a"]
"#;

    const SCENARIO: &str = r##"
id = "test"
title = "테스트"
world = 1

[[faction]]
id = "wei"
name = "위"
leader = "cao"
color = "#c0392b"

[[faction]]
id = "shu"
name = "촉"
leader = "liu"
color = "#27ae60"

[[garrison]]
city = "a"
faction = "wei"
officers = ["cao"]

[[garrison]]
city = "b"
faction = "shu"
officers = ["liu"]
"##;

    const BALANCE: &str = include_str!("../../../../packs/sam2ex_core/strategy/balance.toml");

    pub(crate) fn world() -> Rc<World> {
        use hero_core::abilities::Abilities;
        use sam2ex_strategy::world::OfficerInfo;
        let officer = |id: &str| OfficerInfo {
            id: id.into(),
            name: id.into(),
            abilities: Abilities {
                force: 700,
                intel: 700,
                politics: 700,
                charm: 700,
                magic: 300,
                science: 300,
                stamina: 600,
            },
        };
        Rc::new(
            World::from_files(
                ("cities.toml", CITIES),
                ("scenario.toml", SCENARIO),
                ("balance.toml", BALANCE),
                [officer("cao"), officer("liu"), officer("wen")],
            )
            .unwrap(),
        )
    }

    pub(crate) fn game() -> StrategyGame {
        StrategyGame::new(world(), "sam2ex_test", 3, "wei").unwrap()
    }
}

#[cfg(test)]
mod tests {
    use super::testkit::world;
    use super::*;
    use crate::platform::storage::MemoryStore;

    #[test]
    fn a_turn_runs_the_plan_and_starts_a_new_one() {
        let mut game = StrategyGame::new(world(), "sam2ex_test", 3, "wei").unwrap();
        assert_eq!(game.player(), "wei");
        let develop = sam2ex_strategy::command::Command::Develop {
            officer: "cao".into(),
            focus: sam2ex_strategy::command::Focus::Commerce,
        };
        game.plan.add(&game.world.clone(), develop).unwrap();
        let commerce = game.state.cities["a"].commerce;
        let report = game.end_turn();
        assert_eq!(report.turn, 1);
        assert!(game.state.cities["a"].commerce > commerce);
        assert_eq!(game.state.turn, 2);
        assert!(game.plan.is_empty());
    }

    #[test]
    fn saves_round_trip_and_fall_back_to_the_backup() {
        let mut store = MemoryStore::default();
        let mut game = StrategyGame::new(world(), "sam2ex_test", 3, "wei").unwrap();
        assert!(slot_info(&store, Slot::Manual(1), "sam2ex_test").is_none());
        save(&mut store, Slot::Manual(1), &game).unwrap();
        let first = game.state.clone();
        game.end_turn();
        save(&mut store, Slot::Manual(1), &game).unwrap();

        let info = slot_info(&store, Slot::Manual(1), "sam2ex_test").unwrap();
        assert_eq!(
            (info.turn, info.faction.as_str(), info.cities),
            (2, "위", 1)
        );
        let loaded = load(&store, Slot::Manual(1), "sam2ex_test").unwrap();
        assert!(!loaded.from_backup);
        assert_eq!(loaded.state, game.state);

        let key = Slot::Manual(1).key("sam2ex_test", "");
        store.set(&key, "{ damaged").unwrap();
        let loaded = load(&store, Slot::Manual(1), "sam2ex_test").unwrap();
        assert!(loaded.from_backup);
        assert_eq!(loaded.state, first);

        assert!(load(&store, Slot::Manual(2), "sam2ex_test").is_err());
        assert!(load(&store, Slot::Manual(1), "other").is_err());
    }

    #[test]
    fn slot_keys_are_valid_storage_keys() {
        for slot in Slot::all() {
            for pack in ["sam2ex_history", "Some Pack/../x", ""] {
                for part in ["", "-bak", "-info"] {
                    let key = slot.key(pack, part);
                    crate::platform::storage::validate_key(&key).unwrap();
                }
            }
        }
        assert_ne!(Slot::Auto.key("a", ""), Slot::Manual(1).key("a", ""));
    }
}
