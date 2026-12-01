//! Korean texts of the strategy layer for the screens: names, commands, refusals, expected
//! effects and the events of a turn report.
//!
//! Names fall back to their ids, so a text never fails on data the world does not have.

use crate::battle::BattleReport;
use crate::command::{Command, CommandError, Focus};
use crate::plan::{Effect, PlanError};
use crate::state::GameState;
use crate::turn::{Event, Outcome};
use crate::world::World;

pub fn officer_name<'a>(world: &'a World, id: &'a str) -> &'a str {
    world.officer(id).map_or(id, |o| o.name.as_str())
}

pub fn city_name<'a>(world: &'a World, id: &'a str) -> &'a str {
    world.city(id).map_or(id, |c| c.name.as_str())
}

pub fn faction_name<'a>(state: &'a GameState, id: &'a str) -> &'a str {
    state.factions.get(id).map_or(id, |f| f.name.as_str())
}

pub fn tech_name<'a>(world: &'a World, id: &'a str) -> &'a str {
    world.balance.tech(id).map_or(id, |t| t.name.as_str())
}

pub fn focus_name(focus: Focus) -> &'static str {
    match focus {
        Focus::Farming => "농업",
        Focus::Commerce => "상업",
        Focus::Order => "치안",
    }
}

/// Short name of the kind of command, for menus and lists.
pub fn command_kind(cmd: &Command) -> &'static str {
    match cmd {
        Command::Develop { focus, .. } => match focus {
            Focus::Farming => "농업 개발",
            Focus::Commerce => "상업 개발",
            Focus::Order => "치안 유지",
        },
        Command::Fortify { .. } => "방어 강화",
        Command::Research { .. } => "기술 개발",
        Command::Conscript { .. } => "징병",
        Command::Recruit { .. } => "등용",
        Command::Persuade { .. } => "설득",
        Command::Move { .. } => "이동",
        Command::March { .. } => "출진",
    }
}

/// Whether the last syllable of `word` has a final consonant (받침), deciding 을/를, 이/가 and
/// 은/는. A word that does not end in Hangul (a Latin name, a number) counts as having one when
/// it ends in a digit read with one in Korean (0, 1, 3, 6, 7, 8).
fn has_final(word: &str) -> bool {
    match word.trim_end().chars().last() {
        Some(c @ '\u{AC00}'..='\u{D7A3}') => (c as u32 - 0xAC00) % 28 != 0,
        Some(c) => matches!(c, '0' | '1' | '3' | '6' | '7' | '8'),
        None => false,
    }
}

/// `word` with the particle that fits it: `josa("관우", "을", "를")` is "관우를".
pub fn josa(word: &str, with_final: &str, without_final: &str) -> String {
    let particle = if has_final(word) {
        with_final
    } else {
        without_final
    };
    format!("{word}{particle}")
}

fn names(world: &World, ids: &[String]) -> String {
    ids.iter()
        .map(|id| officer_name(world, id))
        .collect::<Vec<_>>()
        .join(", ")
}

/// Thousands separated with commas: 12,345.
pub fn number(n: i64) -> String {
    let digits = n.unsigned_abs().to_string();
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i) % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    if n < 0 {
        format!("-{out}")
    } else {
        out
    }
}

/// One line for a planned command: who does what.
pub fn describe_command(world: &World, cmd: &Command) -> String {
    let kind = command_kind(cmd);
    match cmd {
        Command::Develop { officer, .. } | Command::Fortify { officer } => {
            format!("{} — {kind}", officer_name(world, officer))
        }
        Command::Research { officer, tech } => format!(
            "{} — {kind}: {}",
            officer_name(world, officer),
            tech_name(world, tech)
        ),
        Command::Conscript { officer, troops } => format!(
            "{} — {kind} {}명",
            officer_name(world, officer),
            number(*troops as i64)
        ),
        Command::Recruit { officer, target } => format!(
            "{} — {kind}: {}",
            officer_name(world, officer),
            officer_name(world, target)
        ),
        Command::Persuade { officer, captive } => format!(
            "{} — {kind}: {}",
            officer_name(world, officer),
            officer_name(world, captive)
        ),
        Command::Move {
            from,
            to,
            officers,
            troops,
        }
        | Command::March {
            from,
            to,
            officers,
            troops,
        } => {
            let who = if officers.is_empty() {
                "병력만".to_string()
            } else {
                names(world, officers)
            };
            format!(
                "{kind} {} → {}: {who}, 병력 {}",
                city_name(world, from),
                city_name(world, to),
                number(*troops as i64)
            )
        }
    }
}

/// Why a command cannot be given, as the screens say it.
pub fn describe_error(world: &World, error: &PlanError) -> String {
    match error {
        PlanError::AlreadyTargeted(id) => format!(
            "{} 이번 턴에 이미 다른 무장이 맡았습니다.",
            josa(officer_name(world, id), "은", "는")
        ),
        PlanError::Command(e) => describe_command_error(world, e),
    }
}

pub fn describe_command_error(world: &World, error: &CommandError) -> String {
    match error {
        CommandError::NotOurOfficer(id) => {
            format!(
                "{} 우리 세력의 무장이 아닙니다.",
                josa(officer_name(world, id), "은", "는")
            )
        }
        CommandError::OfficerBusy(id) => format!(
            "{} 지금 명령을 받을 수 없습니다 (이미 명령을 받았거나 부상·포로).",
            josa(officer_name(world, id), "은", "는")
        ),
        CommandError::NotThere { officer, city } => format!(
            "{} {}에 있지 않습니다.",
            josa(officer_name(world, officer), "은", "는"),
            city_name(world, city)
        ),
        CommandError::NotOurCity(id) => {
            format!(
                "{} 우리 세력의 도시가 아닙니다.",
                josa(city_name(world, id), "은", "는")
            )
        }
        CommandError::AlreadyOurs(id) => {
            format!(
                "{} 이미 우리 도시입니다.",
                josa(city_name(world, id), "은", "는")
            )
        }
        CommandError::NotAdjacent { from, to } => format!(
            "{}에서 {}까지는 길이 이어져 있지 않습니다.",
            city_name(world, from),
            city_name(world, to)
        ),
        CommandError::NotEnoughGold { need, have } => format!(
            "금이 부족합니다 (필요 {}, 남은 금 {}).",
            number(*need),
            number(*have)
        ),
        CommandError::BadTroops { max } => {
            format!("병력은 1에서 {}까지 정할 수 있습니다.", number(*max as i64))
        }
        CommandError::TooManyOfficers { max } => {
            format!("한 번에 출진할 수 있는 무장은 {max}명까지입니다.")
        }
        CommandError::NoOfficer => "출진에는 무장이 한 명 이상 필요합니다.".into(),
        CommandError::UnknownTech(id) => format!("알 수 없는 기술입니다: {id}"),
        CommandError::TechDone(id) => {
            format!(
                "{} 이미 개발했습니다.",
                josa(tech_name(world, id), "은", "는")
            )
        }
        CommandError::NotFree(id) => {
            format!(
                "{} 재야 무장이 아닙니다.",
                josa(officer_name(world, id), "은", "는")
            )
        }
        CommandError::NotOurCaptive(id) => format!(
            "{} 이 도시에 잡혀 있는 포로가 아닙니다.",
            josa(officer_name(world, id), "은", "는")
        ),
        CommandError::OrderTooLow { order, min } => {
            format!("치안이 {order}(으)로 {min}보다 낮아 징병할 수 없습니다.")
        }
        CommandError::AtMaximum => "이미 최대치입니다.".into(),
        CommandError::FactionFallen => "세력이 멸망했습니다.".into(),
        CommandError::DuplicateOfficer => "같은 무장을 두 번 고를 수 없습니다.".into(),
    }
}

/// The expected effect of a command, for the screens to show before it is given.
pub fn describe_effect(world: &World, effect: &Effect) -> String {
    match effect {
        Effect::Develop {
            focus,
            from,
            to,
            support,
        } => {
            let mut text = format!("{} {from} → {to}", focus_name(*focus));
            if let Some((before, after)) = support {
                text.push_str(&format!(", 민심 {before} → {after}"));
            }
            text
        }
        Effect::Fortify { from, to } => format!("방어 {from} → {to}"),
        Effect::Research {
            tech,
            progress,
            after,
            cost,
        } => {
            let done = if after >= cost { " (완성)" } else { "" };
            format!(
                "{} {} → {} / {}{done}",
                tech_name(world, tech),
                number(*progress),
                number(*after.min(cost)),
                number(*cost)
            )
        }
        Effect::Conscript {
            troops,
            max,
            support_loss,
            gold,
        } => format!(
            "병력 +{} (최대 {}), 민심 -{support_loss}, 금 -{}",
            number(*troops as i64),
            number(*max as i64),
            number(*gold)
        ),
        Effect::Recruit { chance } => format!("성공 확률 {:.0}%", chance * 100.0),
        Effect::Move { troops } => format!("병력 {} 이동", number(*troops as i64)),
        Effect::March { attack, defense } => {
            let odds = if *defense <= 0.0 {
                "무혈 입성".to_string()
            } else {
                let ratio = attack / defense;
                let word = if ratio >= 1.5 {
                    "우세"
                } else if ratio >= 1.0 {
                    "약간 우세"
                } else if ratio >= 0.7 {
                    "열세"
                } else {
                    "크게 열세"
                };
                format!("{word} ({:.2}배)", ratio)
            };
            format!(
                "예상 전력 공격 {} : 방어 {} — {odds}",
                number(attack.round() as i64),
                number(defense.round() as i64)
            )
        }
    }
}

/// Whether `event` concerns `faction` (the 내 세력 filter of the turn report); `state` is the
/// state after the turn, which tells whose officer recovered.
pub fn event_concerns(state: &GameState, event: &Event, faction: &str) -> bool {
    match event {
        Event::Rejected { faction: f, .. }
        | Event::Developed { faction: f, .. }
        | Event::Fortified { faction: f, .. }
        | Event::Researched { faction: f, .. }
        | Event::Conscripted { faction: f, .. }
        | Event::Recruited { faction: f, .. }
        | Event::Persuaded { faction: f, .. }
        | Event::Moved { faction: f, .. }
        | Event::Income { faction: f, .. }
        | Event::Famine { faction: f }
        | Event::Defected { faction: f, .. }
        | Event::NewLeader { faction: f, .. }
        | Event::Fell { faction: f } => f == faction,
        Event::Battle(b) => b.setup.faction == faction || b.defender.as_deref() == Some(faction),
        Event::Recovered { officer } => state
            .officers
            .get(officer)
            .is_some_and(|o| o.serves(faction)),
    }
}

fn describe_battle(world: &World, state: &GameState, b: &BattleReport) -> String {
    let attacker = faction_name(state, &b.setup.faction);
    let defender = b
        .defender
        .as_deref()
        .map_or("현지 수비군", |d| faction_name(state, d));
    let city = city_name(world, &b.setup.target);
    let result = if b.outcome.attacker_won {
        format!("{} 점령", josa(city, "을", "를"))
    } else {
        "공격 실패".to_string()
    };
    let mut text = format!(
        "[전투] {attacker} → {city} ({defender}): {result}, 손실 {} / {}",
        number(b.outcome.attacker_losses as i64),
        number(b.outcome.defender_losses as i64)
    );
    if !b.captured.is_empty() {
        text.push_str(&format!(", 포로 {}", names(world, &b.captured)));
    }
    if !b.injured.is_empty() {
        text.push_str(&format!(", 부상 {}", names(world, &b.injured)));
    }
    text
}

/// One line of the turn report; `None` for an event the report leaves out (none yet).
pub fn describe_event(world: &World, state: &GameState, event: &Event) -> Option<String> {
    let o = |id: &str| officer_name(world, id).to_string();
    let c = |id: &str| city_name(world, id).to_string();
    let f = |id: &str| faction_name(state, id).to_string();
    Some(match event {
        Event::Rejected {
            faction,
            command,
            reason,
        } => format!(
            "[취소] {}: {} — {}",
            f(faction),
            describe_command(world, command),
            describe_command_error(world, reason)
        ),
        Event::Developed {
            faction,
            city,
            officer,
            focus,
            gain,
        } => format!(
            "[내정] {} {}: {} {} +{gain}",
            f(faction),
            c(city),
            o(officer),
            focus_name(*focus)
        ),
        Event::Fortified {
            faction,
            city,
            officer,
            gain,
        } => format!(
            "[내정] {} {}: {} 방어 +{gain}",
            f(faction),
            c(city),
            o(officer)
        ),
        Event::Researched {
            faction,
            officer,
            tech,
            points,
            completed,
        } => {
            let done = if *completed { " — 완성!" } else { "" };
            format!(
                "[기술] {}: {} {} +{}{done}",
                f(faction),
                o(officer),
                tech_name(world, tech),
                number(*points)
            )
        }
        Event::Conscripted {
            faction,
            city,
            officer,
            troops,
            support_loss,
        } => format!(
            "[징병] {} {}: {} 병력 +{}, 민심 -{support_loss}",
            f(faction),
            c(city),
            o(officer),
            number(*troops as i64)
        ),
        Event::Recruited {
            faction,
            officer,
            target,
            chance,
            success,
        } => format!(
            "[등용] {}: {} → {} {} ({:.0}%)",
            f(faction),
            o(officer),
            o(target),
            if *success { "성공" } else { "실패" },
            chance * 100.0
        ),
        Event::Persuaded {
            faction,
            officer,
            captive,
            chance,
            success,
        } => format!(
            "[설득] {}: {} → {} {} ({:.0}%)",
            f(faction),
            o(officer),
            o(captive),
            if *success { "성공" } else { "실패" },
            chance * 100.0
        ),
        Event::Moved {
            faction,
            from,
            to,
            officers,
            troops,
        } => format!(
            "[이동] {} {} → {}: {}병력 {}",
            f(faction),
            c(from),
            c(to),
            if officers.is_empty() {
                String::new()
            } else {
                format!("{}, ", names(world, officers))
            },
            number(*troops as i64)
        ),
        Event::Battle(b) => describe_battle(world, state, b),
        Event::Income {
            faction,
            gold,
            food,
            upkeep,
        } => format!(
            "[수입] {}: 금 +{}, 식량 +{} (군량 -{})",
            f(faction),
            number(*gold),
            number(*food),
            number(*upkeep)
        ),
        Event::Famine { faction } => format!(
            "[기근] {}: 식량이 바닥나 민심과 병력이 줄었습니다.",
            f(faction)
        ),
        Event::Recovered { officer } => format!(
            "[회복] {} 부상에서 회복했습니다.",
            josa(&o(officer), "이", "가")
        ),
        Event::Defected { officer, faction } => format!(
            "[이탈] {} {}을(를) 떠나 재야로 돌아갔습니다.",
            josa(&o(officer), "이", "가"),
            f(faction)
        ),
        Event::NewLeader { faction, leader } => {
            format!("[계승] {}의 새 군주는 {}입니다.", f(faction), o(leader))
        }
        Event::Fell { faction } => {
            format!("[멸망] {} 멸망했습니다.", josa(&f(faction), "이", "가"))
        }
    })
}

/// The end of the game for the player's faction, or `None` while it goes on.
pub fn describe_outcome(state: &GameState, outcome: &Outcome) -> Option<String> {
    match outcome {
        Outcome::Continue => None,
        Outcome::Victory { faction } => Some(format!(
            "{} 천하를 통일했습니다!",
            josa(faction_name(state, faction), "이", "가")
        )),
        Outcome::Defeat { faction } => Some(format!(
            "{} 멸망했습니다.",
            josa(faction_name(state, faction), "이", "가")
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    #[test]
    fn particles_follow_the_last_syllable() {
        assert_eq!(josa("관우", "을", "를"), "관우를");
        assert_eq!(josa("낙양", "을", "를"), "낙양을");
        assert_eq!(josa("조조", "이", "가"), "조조가");
        assert_eq!(josa("위", "은", "는"), "위는");
        assert_eq!(josa("Alice", "은", "는"), "Alice는");
        assert_eq!(josa("3", "은", "는"), "3은");
    }

    #[test]
    fn numbers_get_thousands_separators() {
        assert_eq!(number(0), "0");
        assert_eq!(number(999), "999");
        assert_eq!(number(1_000), "1,000");
        assert_eq!(number(-1_234_567), "-1,234,567");
    }

    #[test]
    fn commands_and_refusals_read_in_korean() {
        let world = testkit::world();
        let march = Command::March {
            from: "a".into(),
            to: "b".into(),
            officers: vec!["cao".into(), "xun".into()],
            troops: 12_000,
        };
        assert_eq!(
            describe_command(&world, &march),
            "출진 낙양 → 허창: cao, xun, 병력 12,000"
        );
        let e = PlanError::Command(CommandError::NotEnoughGold {
            need: 1_500,
            have: 20,
        });
        assert_eq!(
            describe_error(&world, &e),
            "금이 부족합니다 (필요 1,500, 남은 금 20)."
        );
        let e = PlanError::Command(CommandError::NotAdjacent {
            from: "a".into(),
            to: "c".into(),
        });
        assert_eq!(
            describe_error(&world, &e),
            "낙양에서 완까지는 길이 이어져 있지 않습니다."
        );
    }

    #[test]
    fn every_event_of_a_played_turn_has_a_line() {
        let world = testkit::world();
        let mut state = world.new_game(2, None).unwrap();
        for _ in 0..20 {
            let orders = crate::ai::orders(&world, &state);
            let report = crate::turn::play_turn(&world, &mut state, &orders);
            for event in &report.events {
                let line = describe_event(&world, &state, event).unwrap();
                assert!(line.starts_with('['), "{line}");
            }
        }
        assert!(event_concerns(
            &state,
            &Event::Famine {
                faction: "wei".into()
            },
            "wei"
        ));
        let recovered = Event::Recovered {
            officer: "cao".into(),
        };
        let cao_serves_wei = state.officers["cao"].serves("wei");
        assert_eq!(event_concerns(&state, &recovered, "wei"), cao_serves_wei);
    }
}
