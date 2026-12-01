//! Sam2Ex abilities: seven values on a `0..=999` scale (`abilities = { ... }` in `officers.toml`).
//!
//! The battle rules keep their original inputs (무력 / 지력 / 통솔 on a `0..=100` scale, see
//! `docs/RULES.md`). An officer that lists `abilities` gets those three inputs derived here:
//!
//! | battle input | raw value | raw maximum |
//! |---|---|---|
//! | attack (`str`) | 무력 | 999 |
//! | defence (`lead`) | 무력/2 + 내공/2 + 지력/3 + 법술/2 | 1831.5 |
//! | strategy (`int`) | 지력 + 법술 | 1998 |
//!
//! Each raw value is divided by its theoretical maximum (all seven abilities at 999) and scaled to
//! `0..=100`, rounded to the nearest integer. 정치·매력·과학 are not battle inputs; the strategy
//! layer uses them.

use serde::{Deserialize, Serialize};

/// Highest value of one ability.
pub const ABILITY_MAX: i32 = 999;

/// Highest raw attack, defence and strategy (all seven abilities at [`ABILITY_MAX`]), rounded down.
pub const ATTACK_RAW_MAX: i32 = ABILITY_MAX;
pub const DEFENSE_RAW_MAX: i32 = ABILITY_MAX * 11 / 6;
pub const STRATEGY_RAW_MAX: i32 = ABILITY_MAX * 2;

/// The battle inputs' scale (`0..=100`), as in the original rules.
const BATTLE_SCALE: i64 = 100;

/// Defence in sixths, so the halves and the third add up without rounding:
/// `무력/2 + 내공/2 + 지력/3 + 법술/2 = (3·무력 + 3·내공 + 2·지력 + 3·법술) / 6`.
const DEFENSE_WEIGHTS_SIXTHS: [i64; 4] = [3, 3, 2, 3];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Abilities {
    /// 무력
    pub force: i32,
    /// 지력
    pub intel: i32,
    /// 정치
    pub politics: i32,
    /// 매력
    pub charm: i32,
    /// 법술
    pub magic: i32,
    /// 과학
    pub science: i32,
    /// 내공
    pub stamina: i32,
}

/// The three battle inputs on the `0..=100` scale.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BattleInputs {
    /// Attack and counter chance (`OfficerDef::strength`).
    pub strength: i32,
    /// MP and strategies (`OfficerDef::int`).
    pub int: i32,
    /// Defence and strategy resistance (`OfficerDef::lead`).
    pub lead: i32,
}

/// `numerator / denominator` scaled to `0..=100`, rounded half up. Negative inputs count as 0.
fn scaled(numerator: i64, denominator: i64) -> i32 {
    let n = numerator.max(0) * BATTLE_SCALE;
    ((n + denominator / 2) / denominator).clamp(0, BATTLE_SCALE) as i32
}

impl Abilities {
    /// Every ability with its TOML key, in display order.
    pub fn named(&self) -> [(&'static str, i32); 7] {
        [
            ("force", self.force),
            ("intel", self.intel),
            ("politics", self.politics),
            ("charm", self.charm),
            ("magic", self.magic),
            ("science", self.science),
            ("stamina", self.stamina),
        ]
    }

    /// Abilities outside `0..=ABILITY_MAX`.
    pub fn out_of_range(&self) -> Vec<(&'static str, i32)> {
        self.named()
            .into_iter()
            .filter(|(_, v)| !(0..=ABILITY_MAX).contains(v))
            .collect()
    }

    /// Raw attack: 무력.
    pub fn attack_raw(&self) -> i32 {
        self.force
    }

    /// Raw defence in sixths (see [`DEFENSE_WEIGHTS_SIXTHS`]); divide by 6 for the value.
    fn defense_raw_sixths(&self) -> i64 {
        let [f, s, i, m] = DEFENSE_WEIGHTS_SIXTHS;
        f * self.force as i64
            + s * self.stamina as i64
            + i * self.intel as i64
            + m * self.magic as i64
    }

    /// Raw defence `무력/2 + 내공/2 + 지력/3 + 법술/2`, rounded down.
    pub fn defense_raw(&self) -> i32 {
        (self.defense_raw_sixths() / 6) as i32
    }

    /// Raw strategy: 지력 + 법술.
    pub fn strategy_raw(&self) -> i32 {
        self.intel + self.magic
    }

    /// The battle inputs, each raw value divided by its theoretical maximum.
    pub fn battle_inputs(&self) -> BattleInputs {
        let max = ABILITY_MAX as i64;
        let defense_max_sixths: i64 = DEFENSE_WEIGHTS_SIXTHS.iter().sum::<i64>() * max;
        BattleInputs {
            strength: scaled(self.attack_raw() as i64, max),
            int: scaled(self.strategy_raw() as i64, 2 * max),
            lead: scaled(self.defense_raw_sixths(), defense_max_sixths),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all(v: i32) -> Abilities {
        Abilities {
            force: v,
            intel: v,
            politics: v,
            charm: v,
            magic: v,
            science: v,
            stamina: v,
        }
    }

    #[test]
    fn extremes_map_to_the_ends_of_the_scale() {
        assert_eq!(
            all(0).battle_inputs(),
            BattleInputs {
                strength: 0,
                int: 0,
                lead: 0
            }
        );
        assert_eq!(
            all(ABILITY_MAX).battle_inputs(),
            BattleInputs {
                strength: 100,
                int: 100,
                lead: 100
            }
        );
    }

    #[test]
    fn raw_formulas() {
        let a = Abilities {
            force: 780,
            intel: 920,
            politics: 950,
            charm: 860,
            magic: 600,
            science: 720,
            stamina: 700,
        };
        assert_eq!(a.attack_raw(), 780);
        // 390 + 350 + 306.67 + 300 = 1346.67
        assert_eq!(a.defense_raw(), 1346);
        assert_eq!(a.strategy_raw(), 1520);
        let b = a.battle_inputs();
        assert_eq!(b.strength, 78); // 780 / 999
        assert_eq!(b.lead, 74); // 1346.67 / 1831.5 = 73.5 %
        assert_eq!(b.int, 76); // 1520 / 1998
    }

    #[test]
    fn raw_maxima_match_all_abilities_at_max() {
        let a = all(ABILITY_MAX);
        assert_eq!(a.attack_raw(), ATTACK_RAW_MAX);
        assert_eq!(a.defense_raw(), DEFENSE_RAW_MAX);
        assert_eq!(a.strategy_raw(), STRATEGY_RAW_MAX);
    }

    #[test]
    fn politics_charm_and_science_do_not_change_battle_inputs() {
        let mut a = all(500);
        let before = a.battle_inputs();
        a.politics = 999;
        a.charm = 0;
        a.science = 999;
        assert_eq!(a.battle_inputs(), before);
    }

    #[test]
    fn out_of_range_values_are_reported_and_clamped() {
        let mut a = all(500);
        a.force = 1200;
        a.magic = -3;
        assert_eq!(a.out_of_range(), vec![("force", 1200), ("magic", -3)]);
        assert_eq!(a.battle_inputs().strength, 100);
    }
}
