//! `hero-tools strategy`: whole Sam2Ex strategy games, AI against AI.

use hero_core::pack::DirSource;
use sam2ex_strategy::sim::{self, SimSummary};
use sam2ex_strategy::turn::Outcome;
use sam2ex_strategy::World;
use std::path::Path;

/// Run the games and print the report; `Ok(false)` when an AI command was refused.
pub fn run(dir: &Path, seeds: u32, turns: u32) -> Result<bool, String> {
    let pack = crate::load_pack(dir)?;
    let src = DirSource {
        root: dir.to_path_buf(),
    };
    let world = World::load(&pack, &src).map_err(|e| format!("{}: {e}", dir.display()))?;
    let garrisoned: usize = world
        .scenario
        .garrison
        .iter()
        .map(|g| g.officers.len())
        .sum();
    println!(
        "{} ({}): {} cities, {} factions, {} officers ({} garrisoned, the rest free)",
        world.scenario.title,
        pack.manifest.id,
        world.cities.len(),
        world.scenario.faction.len(),
        world.officers.len(),
        garrisoned
    );
    let name = |id: &str| {
        world
            .scenario
            .faction
            .iter()
            .find(|f| f.id == id)
            .map_or(id.to_string(), |f| f.name.clone())
    };
    let mut ok = true;
    let mut summaries: Vec<SimSummary> = Vec::new();
    for seed in 1..=seeds as u64 {
        let (summary, _) = sim::run(&world, seed, turns).map_err(|e| e.to_string())?;
        let end = match &summary.outcome {
            Outcome::Victory { faction } => format!("{} unified the world", name(faction)),
            Outcome::Defeat { faction } => format!("{} fell", name(faction)),
            Outcome::Continue => "no winner yet".to_string(),
        };
        let standing = summary
            .cities
            .iter()
            .map(|(f, c)| format!("{} {c} cities/{} officers", name(f), summary.officers[f]))
            .collect::<Vec<_>>()
            .join(", ");
        let fallen = summary
            .fallen
            .iter()
            .map(|(t, f)| format!("{} (turn {t})", name(f)))
            .collect::<Vec<_>>()
            .join(", ");
        println!("seed {seed}: {} turns, {end}", summary.turns);
        println!("  standing: {standing}");
        println!(
            "  battles {} (cities taken {}), captured {}, recruited {}, defected {}, contested recruitments {}",
            summary.battles, summary.cities_taken, summary.captured, summary.recruited, summary.defected, summary.contested
        );
        if !fallen.is_empty() {
            println!("  fallen: {fallen}");
        }
        if summary.rejected > 0 {
            println!(
                "  ERROR: the turn refused {} AI command(s)",
                summary.rejected
            );
            ok = false;
        }
        summaries.push(summary);
    }
    let won = summaries
        .iter()
        .filter(|s| matches!(s.outcome, Outcome::Victory { .. }))
        .count();
    let avg_turns =
        summaries.iter().map(|s| s.turns as f64).sum::<f64>() / summaries.len().max(1) as f64;
    println!(
        "\n{} game(s): {won} unified, {avg_turns:.1} turns on average: {}",
        summaries.len(),
        if ok { "OK" } else { "FAILED" }
    );
    Ok(ok)
}
