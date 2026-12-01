//! `strategy/balance.toml`: every coefficient of the strategy rules. The file documents each
//! formula next to its values; [`crate::rules`] implements them.

use crate::data::Grade;
use crate::Id;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Balance {
    pub start: StartBalance,
    pub economy: EconomyBalance,
    pub domestic: DomesticBalance,
    pub conscript: ConscriptBalance,
    pub recruit: RecruitBalance,
    pub loyalty: LoyaltyBalance,
    pub battle: BattleBalance,
    pub ai: AiBalance,
    #[serde(default)]
    pub tech: Vec<TechDef>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StartBalance {
    pub faction_gold: i64,
    pub faction_food: i64,
    pub support: i32,
    pub order: i32,
    pub loyalty: i32,
    pub garrison_troops: PerGrade,
    /// Defenders of a city no faction holds, per inhabitant.
    pub neutral_troops_per_person: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PerGrade {
    pub large: i32,
    pub medium: i32,
    pub small: i32,
}

impl PerGrade {
    pub fn get(&self, grade: Grade) -> i32 {
        match grade {
            Grade::Large => self.large,
            Grade::Medium => self.medium,
            Grade::Small => self.small,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EconomyBalance {
    pub tax: f64,
    pub harvest: f64,
    pub politics_bonus: f64,
    pub food_per_troop: f64,
    pub order_decay: i32,
    pub support_follow: f64,
    pub famine_support_loss: i32,
    pub famine_desertion: i32,
    pub growth_support: i32,
    /// Percent per turn.
    pub growth_rate: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DomesticBalance {
    pub cost_gold: i64,
    pub develop: f64,
    pub order: f64,
    pub order_support: f64,
    pub fortify: f64,
    pub research: f64,
    pub value_max: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ConscriptBalance {
    pub gold_per_troop: f64,
    pub max_ratio: f64,
    pub support_loss: i32,
    pub charm_relief: f64,
    pub min_order: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RecruitBalance {
    pub cost_gold: i64,
    pub charm: f64,
    pub support: f64,
    pub loyalty: f64,
    pub joined_loyalty: i32,
    pub joined_charm: i32,
    pub fail_loyalty: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct LoyaltyBalance {
    pub lord_charm: f64,
    pub support: f64,
    pub defeat_penalty: i32,
    pub defect_below: i32,
    /// Percent per turn.
    pub defect_chance: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BattleBalance {
    pub max_officers: usize,
    pub officer_attack: f64,
    pub officer_defense: f64,
    pub wall: f64,
    pub strategy: f64,
    pub magic: f64,
    pub magic_worlds: Vec<u8>,
    pub siege: f64,
    pub science_worlds: Vec<u8>,
    /// ± percent.
    pub spread: i32,
    pub winner_loss: f64,
    pub loser_loss: f64,
    /// Percent.
    pub capture: i32,
    /// Percent.
    pub injury: i32,
    pub injury_turns: u32,
    pub stamina_relief: f64,
    pub capture_support_loss: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AiBalance {
    pub attack_ratio: f64,
    pub keep_ratio: f64,
    pub gold_reserve: i64,
    pub reinforce_ratio: f64,
}

/// A technology: research points reaching `cost` unlock it. `unlocks` are unit classes the
/// tactical battles will allow.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TechDef {
    pub id: Id,
    pub name: String,
    pub cost: i64,
    #[serde(default)]
    pub unlocks: Vec<Id>,
}

impl Balance {
    pub fn tech(&self, id: &str) -> Option<&TechDef> {
        self.tech.iter().find(|t| t.id == id)
    }

    /// Values that would break the rules (negative costs, ratios outside their range, ...).
    pub fn problems(&self) -> Vec<String> {
        let mut out = Vec::new();
        let mut ratio = |name: &str, v: f64| {
            if !(0.0..=1.0).contains(&v) {
                out.push(format!("{name} {v} must be between 0 and 1"));
            }
        };
        ratio("ai.keep_ratio", self.ai.keep_ratio);
        ratio("ai.reinforce_ratio", self.ai.reinforce_ratio);
        ratio("battle.winner_loss", self.battle.winner_loss);
        ratio("battle.loser_loss", self.battle.loser_loss);
        ratio("battle.stamina_relief", self.battle.stamina_relief);
        ratio("conscript.charm_relief", self.conscript.charm_relief);
        ratio("economy.support_follow", self.economy.support_follow);
        if self.battle.max_officers == 0 {
            out.push("battle.max_officers must be at least 1".into());
        }
        if !(0..=50).contains(&self.battle.spread) {
            out.push(format!(
                "battle.spread {} must be within 0..=50",
                self.battle.spread
            ));
        }
        if self.domestic.value_max <= 0 {
            out.push("domestic.value_max must be positive".into());
        }
        let mut seen = std::collections::BTreeSet::new();
        for tech in &self.tech {
            if !seen.insert(tech.id.as_str()) {
                out.push(format!("tech `{}` is defined twice", tech.id));
            }
            if tech.cost <= 0 {
                out.push(format!("tech `{}` needs a positive cost", tech.id));
            }
        }
        out
    }
}
