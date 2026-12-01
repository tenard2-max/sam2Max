//! Whole games with every faction run by the AI, for balance checks (`hero-tools strategy`).

use crate::ai;
use crate::state::GameState;
use crate::turn::{play_turn, Event, Outcome};
use crate::world::World;
use crate::{Id, StrategyError};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SimSummary {
    pub seed: u64,
    pub turns: u32,
    pub outcome: Outcome,
    /// Cities per living faction at the end.
    pub cities: BTreeMap<Id, usize>,
    /// Officers per living faction at the end.
    pub officers: BTreeMap<Id, usize>,
    pub battles: u32,
    pub cities_taken: u32,
    pub captured: u32,
    pub recruited: u32,
    pub defected: u32,
    /// AI commands the turn refused: always 0 unless the AI plans something invalid.
    pub rejected: u32,
    /// Recruitments lost to another faction that recruited the same officer first.
    pub contested: u32,
    /// (turn, faction) of every fall.
    pub fallen: Vec<(u32, Id)>,
}

/// Play from a new game until one faction is left or `max_turns` have been played.
pub fn run(
    world: &World,
    seed: u64,
    max_turns: u32,
) -> Result<(SimSummary, GameState), StrategyError> {
    let mut state = world.new_game(seed, None)?;
    let mut summary = SimSummary {
        seed,
        turns: 0,
        outcome: Outcome::Continue,
        cities: BTreeMap::new(),
        officers: BTreeMap::new(),
        battles: 0,
        cities_taken: 0,
        captured: 0,
        recruited: 0,
        defected: 0,
        rejected: 0,
        contested: 0,
        fallen: Vec::new(),
    };
    while summary.turns < max_turns && summary.outcome == Outcome::Continue {
        let orders = ai::orders(world, &state);
        let report = play_turn(world, &mut state, &orders);
        summary.turns += 1;
        summary.outcome = report.outcome;
        for event in &report.events {
            match event {
                Event::Battle(b) => {
                    summary.battles += 1;
                    summary.cities_taken += b.outcome.attacker_won as u32;
                    summary.captured += b.captured.len() as u32;
                }
                Event::Recruited { success: true, .. } | Event::Persuaded { success: true, .. } => {
                    summary.recruited += 1
                }
                Event::Defected { .. } => summary.defected += 1,
                Event::Rejected { reason, .. } if ai::is_contested(reason) => {
                    summary.contested += 1
                }
                Event::Rejected { .. } => summary.rejected += 1,
                Event::Fell { faction } => summary.fallen.push((report.turn, faction.clone())),
                _ => {}
            }
        }
    }
    for (id, _) in state.alive_factions() {
        summary
            .cities
            .insert(id.clone(), state.cities_of(id).count());
        summary.officers.insert(
            id.clone(),
            state.officers.values().filter(|o| o.serves(id)).count(),
        );
    }
    Ok((summary, state))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    #[test]
    fn a_small_world_plays_out_reproducibly() {
        let world = testkit::world();
        let (a, _) = run(&world, 4, 60).unwrap();
        let (b, _) = run(&world, 4, 60).unwrap();
        assert_eq!(a, b);
        assert_eq!(a.rejected, 0, "{a:?}");
        assert!(a.battles > 0, "{a:?}");
    }
}
