//! The strategy formulas, as pure functions of the balance and the values involved. Each one
//! matches the comment of its coefficients in `strategy/balance.toml`.

use crate::balance::{
    ConscriptBalance, DomesticBalance, EconomyBalance, LoyaltyBalance, RecruitBalance,
};
use crate::data::PEOPLE_PER_UNIT;
use crate::state::CityState;
use hero_core::abilities::{Abilities, ABILITY_MAX};
use hero_core::rng::Rng;

/// An ability as a share of its maximum, `0.0..=1.0`.
pub fn share(ability: i32) -> f64 {
    ability.clamp(0, ABILITY_MAX) as f64 / ABILITY_MAX as f64
}

/// True with probability `p` (clamped to `0..=1`), to a hundredth of a percent.
pub fn roll(rng: &mut Rng, p: f64) -> bool {
    let p = p.clamp(0.0, 1.0);
    (rng.below(10_000) as f64) < p * 10_000.0
}

/// Farming or commerce gained by one develop command (정치 × 지력).
pub fn develop_gain(b: &DomesticBalance, a: &Abilities) -> i32 {
    (a.politics as f64 * a.intel as f64 * b.develop).floor() as i32
}

/// Public order and support gained by one order command (정치).
pub fn order_gain(b: &DomesticBalance, a: &Abilities) -> (i32, i32) {
    let p = a.politics as f64;
    (
        (p * b.order).floor() as i32,
        (p * b.order_support).floor() as i32,
    )
}

/// Walls gained by one fortify command (과학 × 지력).
pub fn fortify_gain(b: &DomesticBalance, a: &Abilities) -> i32 {
    (a.science as f64 * a.intel as f64 * b.fortify).floor() as i32
}

/// Research points of one research command (과학 × 지력).
pub fn research_points(b: &DomesticBalance, a: &Abilities) -> i64 {
    (a.science as f64 * a.intel as f64 * b.research).floor() as i64
}

/// Most troops one conscription can raise in a city of `population` people (매력 raises it).
pub fn conscript_max(b: &ConscriptBalance, population: i64, charm: i32) -> i32 {
    (population as f64 * b.max_ratio * (0.5 + share(charm) * 0.5)).floor() as i32
}

/// Support lost by raising `troops` out of at most `max` (매력 softens it).
pub fn conscript_support_loss(b: &ConscriptBalance, troops: i32, max: i32, charm: i32) -> i32 {
    if max <= 0 || troops <= 0 {
        return 0;
    }
    let part = (troops as f64 / max as f64).min(1.0);
    (b.support_loss as f64 * part * (1.0 - share(charm) * b.charm_relief)).ceil() as i32
}

pub fn conscript_cost(b: &ConscriptBalance, troops: i32) -> i64 {
    (troops.max(0) as f64 * b.gold_per_troop).ceil() as i64
}

/// Chance that a recruiter of `charm` wins over an officer of `target_loyalty` in a city of
/// `support` (매력).
pub fn recruit_chance(b: &RecruitBalance, charm: i32, support: i32, target_loyalty: i32) -> f64 {
    let p = share(charm) * b.charm + support.clamp(0, 100) as f64 / 100.0 * b.support
        - target_loyalty.clamp(0, 100) as f64 / 100.0 * b.loyalty;
    p.clamp(0.0, 1.0)
}

/// Loyalty of an officer who has just joined through a recruiter of `charm` (매력).
pub fn joined_loyalty(b: &RecruitBalance, charm: i32) -> i32 {
    (b.joined_loyalty + (share(charm) * b.joined_charm as f64).round() as i32).clamp(0, 100)
}

/// Gold and food a city yields per turn; `best_politics` is the highest 정치 among the officers
/// stationed there (0 without officers).
pub fn city_income(b: &EconomyBalance, city: &CityState, best_politics: i32) -> (i64, i64) {
    let units = city.population as f64 / PEOPLE_PER_UNIT as f64;
    let factor =
        (1.0 + share(best_politics) * b.politics_bonus) * city.order.clamp(0, 100) as f64 / 100.0;
    let gold = city.commerce as f64 * units * b.tax * factor;
    let food = city.farming as f64 * units * b.harvest * factor;
    (gold.floor() as i64, food.floor() as i64)
}

pub fn food_upkeep(b: &EconomyBalance, troops: i32) -> i64 {
    (troops.max(0) as f64 * b.food_per_troop).ceil() as i64
}

/// Loyalty change per turn of an officer whose lord has `lord_charm`, in a city of `support`.
pub fn loyalty_change(b: &LoyaltyBalance, lord_charm: i32, support: i32) -> i32 {
    let lord = (share(lord_charm) - 0.5) * b.lord_charm;
    let city = (support.clamp(0, 100) - 50) as f64 / 50.0 * b.support;
    (lord + city).round() as i32
}

/// How much of a battle risk (capture, injury) an officer of `stamina` (내공) still takes.
pub fn stamina_factor(relief: f64, stamina: i32) -> f64 {
    1.0 - share(stamina) * relief
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    fn abilities(v: i32) -> Abilities {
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
    fn domestic_gains_follow_the_balance_comments() {
        let b = &testkit::world().balance.domestic;
        // 999 × 999 × 0.00006 = 59.88
        assert_eq!(develop_gain(b, &abilities(999)), 59);
        assert_eq!(develop_gain(b, &abilities(0)), 0);
        assert_eq!(fortify_gain(b, &abilities(500)), 15);
        assert_eq!(research_points(b, &abilities(999)), 99);
        assert_eq!(order_gain(b, &abilities(999)), (19, 7));
    }

    #[test]
    fn charm_raises_conscription_and_softens_its_cost_in_support() {
        let b = &testkit::world().balance.conscript;
        let low = conscript_max(b, 500_000, 0);
        let high = conscript_max(b, 500_000, 999);
        assert_eq!((low, high), (2_500, 5_000));
        assert_eq!(conscript_support_loss(b, high, high, 0), 8);
        assert_eq!(conscript_support_loss(b, high, high, 999), 2);
        assert_eq!(conscript_support_loss(b, 0, high, 0), 0);
    }

    #[test]
    fn recruit_chance_stays_a_probability() {
        let b = &testkit::world().balance.recruit;
        assert_eq!(recruit_chance(b, 0, 0, 100), 0.0);
        assert!((recruit_chance(b, 999, 100, 0) - 0.9).abs() < 1e-9);
        assert!(recruit_chance(b, 999, 100, 100) < recruit_chance(b, 999, 100, 0));
        assert_eq!(joined_loyalty(b, 999), 80);
    }

    #[test]
    fn income_grows_with_politics_and_order() {
        let b = &testkit::world().balance.economy;
        let mut city = testkit::world().new_game(1, None).unwrap().cities["a"].clone();
        let (gold_plain, _) = city_income(b, &city, 0);
        let (gold_politics, _) = city_income(b, &city, 999);
        assert!(gold_politics > gold_plain);
        city.order = 0;
        assert_eq!(city_income(b, &city, 999), (0, 0), "no order, no income");
    }

    #[test]
    fn loyalty_follows_the_lord_and_the_city() {
        let b = &testkit::world().balance.loyalty;
        assert!(loyalty_change(b, 999, 100) > 0);
        assert!(loyalty_change(b, 0, 0) < 0);
        assert_eq!(loyalty_change(b, 500, 50), 0);
    }

    #[test]
    fn rolls_respect_their_probability() {
        let mut rng = Rng::new(3);
        assert!(!roll(&mut rng, 0.0));
        assert!(roll(&mut rng, 1.0));
        let hits = (0..10_000).filter(|_| roll(&mut rng, 0.25)).count();
        assert!((2_300..2_700).contains(&hits), "{hits}");
    }
}
