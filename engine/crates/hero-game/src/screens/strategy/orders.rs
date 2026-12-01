//! Giving a command ([`CommandFlow`]): what the player chooses after a command of the menu,
//! step by step, in the right panel of the strategy screen.
//!
//! | command | steps |
//! |---|---|
//! | 농업·상업 개발, 치안 유지, 방어 강화 | officer |
//! | 기술 개발 | officer → technology |
//! | 징병 | officer → troops |
//! | 등용 / 포로 설득 | officer → free officer / captive |
//! | 이동 / 출진 | destination (list or map) → officers → troops |
//!
//! Every row tells what choosing it would do (the plan's expected effect) or, greyed out, why it
//! cannot be chosen. Cancel goes back one step and closes the flow from the first.

use crate::app::Ctx;
use crate::audio::sfx;
use crate::gfx::{Align, FontId, TextStyle};
use crate::strategy::StrategyGame;
use crate::ui::menu::{Menu, MenuEvent, MenuItem};
use crate::ui::theme;
use crate::ui::window::{draw_divider, draw_window_ex, WindowStyle};
use macroquad::prelude::*;
use sam2ex_strategy::command::{Command, Focus};
use sam2ex_strategy::plan::{self, Effect};
use sam2ex_strategy::text;
use sam2ex_strategy::{rules, Id};

/// A command of the menu that needs choices.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Develop(Focus),
    Fortify,
    Research,
    Conscript,
    Recruit,
    Persuade,
    Move,
    March,
}

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Kind::Develop(Focus::Farming) => "농업 개발",
            Kind::Develop(Focus::Commerce) => "상업 개발",
            Kind::Develop(Focus::Order) => "치안 유지",
            Kind::Fortify => "방어 강화",
            Kind::Research => "기술 개발",
            Kind::Conscript => "징병",
            Kind::Recruit => "등용",
            Kind::Persuade => "포로 설득",
            Kind::Move => "이동",
            Kind::March => "출진",
        }
    }

    /// Officers, then troops, move to a city chosen first.
    fn travels(self) -> bool {
        matches!(self, Kind::Move | Kind::March)
    }
}

/// Whether `kind` can be given from `city` now, or a short reason (shown in the menu).
pub fn available(game: &StrategyGame, kind: Kind, city: &str) -> Result<(), &'static str> {
    let ready = !game.plan.ready_officers(city).is_empty();
    let troops = game
        .plan
        .projected()
        .cities
        .get(city)
        .map_or(0, |c| c.troops);
    match kind {
        Kind::Move if !ready && troops <= 0 => Err("무장·병력 없음"),
        Kind::Move if destinations(game, kind, city).is_empty() => Err("갈 곳 없음"),
        Kind::Move => Ok(()),
        _ if !ready => Err("무장 없음"),
        Kind::Research if techs_left(game).is_empty() => Err("기술 없음"),
        Kind::Recruit if game.state.free_officers().next().is_none() => Err("재야 없음"),
        Kind::Persuade if game.state.captives_in(game.player(), city).next().is_none() => {
            Err("포로 없음")
        }
        Kind::March if troops <= 0 => Err("병력 없음"),
        Kind::March if destinations(game, kind, city).is_empty() => Err("공격 대상 없음"),
        _ => Ok(()),
    }
}

/// Technologies the player has not finished, in the balance file's order.
fn techs_left(game: &StrategyGame) -> Vec<Id> {
    let done = game
        .state
        .factions
        .get(game.player())
        .map(|f| f.techs.clone())
        .unwrap_or_default();
    game.world
        .balance
        .tech
        .iter()
        .filter(|t| !done.contains(&t.id))
        .map(|t| t.id.clone())
        .collect()
}

/// The neighbours of `city` a move (the player's) or a march (anyone else's) can go to.
fn destinations(game: &StrategyGame, kind: Kind, city: &str) -> Vec<Id> {
    let player = game.player();
    game.world
        .neighbors(city)
        .filter(|n| {
            let ours = game.state.cities[*n].owner.as_deref() == Some(player);
            ours == (kind == Kind::Move)
        })
        .cloned()
        .collect()
}

#[derive(Debug, Clone, PartialEq)]
enum Step {
    /// The officer giving a one-officer command.
    Officer,
    Tech {
        officer: Id,
    },
    /// The free officer (등용) or captive (포로 설득) to win over.
    Target {
        officer: Id,
    },
    Destination,
    /// The officers going along (toggled).
    Group {
        to: Id,
        chosen: Vec<Id>,
    },
    Troops {
        /// The conscripting officer; `None` for a move or a march.
        officer: Option<Id>,
        to: Option<Id>,
        officers: Vec<Id>,
        amount: i32,
    },
}

/// What a row of the current step stands for.
#[derive(Debug, Clone, PartialEq)]
enum Choice {
    Officer(Id),
    Tech(Id),
    Target(Id),
    City(Id),
    Toggle(Id),
    /// Group: go on with the officers chosen.
    Done,
    /// Troops: the adjustable amount.
    Amount,
    /// Troops: all there are.
    Most,
    /// Troops: give the command.
    Give,
}

struct Row {
    choice: Choice,
    /// What choosing the row does, or why it cannot be chosen.
    note: String,
}

#[derive(Debug)]
pub enum FlowEvent {
    None,
    /// Add this command to the plan (the flow is finished).
    Give(Command),
    Close,
}

pub struct CommandFlow {
    kind: Kind,
    city: Id,
    step: Step,
    /// Earlier steps and their cursors, for cancel.
    back: Vec<(Step, usize)>,
    rows: Vec<Row>,
    menu: Menu,
    area: Rect,
    /// Fewest and most troops of the troops step.
    bounds: (i32, i32),
}

/// Height of the note under the rows.
const NOTE_H: f32 = 64.0;
/// Top of the rows inside the window (title and prompt above).
const ROWS_TOP: f32 = 40.0;

impl CommandFlow {
    /// The flow for `kind` from the player's `city`, in the window `area` (UI coordinates).
    pub fn new(
        game: &StrategyGame,
        kind: Kind,
        city: &str,
        area: Rect,
    ) -> Result<CommandFlow, String> {
        available(game, kind, city).map_err(|why| format!("{}: {why}", kind.label()))?;
        let mut flow = CommandFlow {
            kind,
            city: city.to_string(),
            step: if kind.travels() {
                Step::Destination
            } else {
                Step::Officer
            },
            back: Vec::new(),
            rows: Vec::new(),
            menu: Menu::new(Vec::new()),
            area,
            bounds: (0, 0),
        };
        flow.rebuild(game, 0);
        Ok(flow)
    }

    pub fn city(&self) -> &Id {
        &self.city
    }

    /// Cities to ring on the map: the destinations to choose from, or the one chosen.
    pub fn marked(&self, game: &StrategyGame) -> Vec<Id> {
        match &self.step {
            Step::Destination => destinations(game, self.kind, &self.city),
            Step::Group { to, .. } => vec![to.clone()],
            Step::Troops { to: Some(to), .. } => vec![to.clone()],
            _ => Vec::new(),
        }
    }

    /// The city the map should have selected: the destination under the cursor while choosing
    /// one, else the city giving the command.
    pub fn shown_city(&self) -> &Id {
        match self.rows.get(self.menu.cursor()).map(|r| &r.choice) {
            Some(Choice::City(id)) => id,
            _ => &self.city,
        }
    }

    /// A city tapped on the map: chosen when it is one of the destinations.
    pub fn choose_city(&mut self, ctx: &mut Ctx, game: &StrategyGame, city: &str) {
        if self.step != Step::Destination {
            return;
        }
        if let Some(i) = self
            .rows
            .iter()
            .position(|r| r.choice == Choice::City(city.to_string()))
        {
            self.menu.set_cursor(i);
            ctx.sfx(sfx::CONFIRM);
            // A destination only leads on to the next step.
            let _ = self.choose(game, i);
        }
    }

    fn prompt(&self) -> &'static str {
        match &self.step {
            Step::Officer => "명령할 무장을 고르세요",
            Step::Tech { .. } => "개발할 기술을 고르세요",
            Step::Target { .. } if self.kind == Kind::Persuade => "설득할 포로를 고르세요",
            Step::Target { .. } => "등용할 재야 무장을 고르세요",
            Step::Destination if self.kind == Kind::March => {
                "공격할 도시를 고르세요 (지도 클릭 가능)"
            }
            Step::Destination => "이동할 도시를 고르세요 (지도 클릭 가능)",
            Step::Group { .. } if self.kind == Kind::March => "출진할 무장을 고르세요",
            Step::Group { .. } => "함께 이동할 무장을 고르세요",
            Step::Troops { .. } => "병력을 정하세요 (←→로 조절)",
        }
    }

    /// The command a row would give (or, for a choice that leads on, one to check it with).
    fn command(&self, game: &StrategyGame, choice: &Choice) -> Option<Command> {
        let officer_cmd = |officer: &Id| -> Option<Command> {
            Some(match self.kind {
                Kind::Develop(focus) => Command::Develop {
                    officer: officer.clone(),
                    focus,
                },
                Kind::Fortify => Command::Fortify {
                    officer: officer.clone(),
                },
                Kind::Research => Command::Research {
                    officer: officer.clone(),
                    tech: techs_left(game).into_iter().next()?,
                },
                Kind::Conscript => Command::Conscript {
                    officer: officer.clone(),
                    troops: 1,
                },
                _ => return None,
            })
        };
        match (&self.step, choice) {
            (Step::Officer, Choice::Officer(o)) => officer_cmd(o),
            (Step::Tech { officer }, Choice::Tech(t)) => Some(Command::Research {
                officer: officer.clone(),
                tech: t.clone(),
            }),
            (Step::Target { officer }, Choice::Target(t)) => Some(if self.kind == Kind::Persuade {
                Command::Persuade {
                    officer: officer.clone(),
                    captive: t.clone(),
                }
            } else {
                Command::Recruit {
                    officer: officer.clone(),
                    target: t.clone(),
                }
            }),
            // Checked with every soldier going along (officers alone may move, not march).
            (Step::Group { to, chosen }, Choice::Done) => {
                let troops = self.city_troops(game);
                let troops = if self.kind == Kind::March || chosen.is_empty() {
                    troops.max(1)
                } else {
                    troops
                };
                Some(self.travel(to, chosen.clone(), troops))
            }
            (
                Step::Troops {
                    officer,
                    to,
                    officers,
                    amount,
                },
                Choice::Amount | Choice::Give | Choice::Most,
            ) => match (officer, to) {
                (Some(officer), _) => Some(Command::Conscript {
                    officer: officer.clone(),
                    troops: *amount,
                }),
                (None, Some(to)) => Some(self.travel(to, officers.clone(), *amount)),
                (None, None) => None,
            },
            _ => None,
        }
    }

    fn travel(&self, to: &Id, officers: Vec<Id>, troops: i32) -> Command {
        let (from, to) = (self.city.clone(), to.clone());
        if self.kind == Kind::March {
            Command::March {
                from,
                to,
                officers,
                troops,
            }
        } else {
            Command::Move {
                from,
                to,
                officers,
                troops,
            }
        }
    }

    /// Troops in the city after the orders given so far.
    fn city_troops(&self, game: &StrategyGame) -> i32 {
        game.plan
            .projected()
            .cities
            .get(&self.city)
            .map_or(0, |c| c.troops)
    }

    /// Whether `cmd` can be added to the plan, and what it would do or why not.
    fn judge(game: &StrategyGame, cmd: &Command) -> (bool, String) {
        let world = &game.world;
        match game.plan.check(world, cmd) {
            Ok(()) => {
                let note = plan::effect(world, game.plan.projected(), game.player(), cmd)
                    .map(|e| text::describe_effect(world, &e))
                    .unwrap_or_default();
                (true, note)
            }
            Err(e) => (false, text::describe_error(world, &e)),
        }
    }

    /// The abilities that matter for this command, short (`정950 지920`).
    fn ability_tag(&self, game: &StrategyGame, officer: &str) -> String {
        let a = game.world.abilities(officer);
        match self.kind {
            Kind::Develop(Focus::Order) => format!("정{}", a.politics),
            Kind::Develop(_) => format!("정{} 지{}", a.politics, a.intel),
            Kind::Fortify | Kind::Research => format!("과{} 지{}", a.science, a.intel),
            Kind::Conscript | Kind::Recruit | Kind::Persuade => format!("매{}", a.charm),
            Kind::Move | Kind::March => format!("무{} 지{}", a.force, a.intel),
        }
    }

    /// Rebuild the rows of the current step with the cursor at `cursor`.
    fn rebuild(&mut self, game: &StrategyGame, cursor: usize) {
        let world = &game.world;
        let state = &game.state;
        let player = game.player();
        let mut rows: Vec<(Row, MenuItem)> = Vec::new();
        let mut push = |choice: Choice, item: MenuItem, ok: bool, note: String| {
            rows.push((Row { choice, note }, item.enabled(ok)));
        };
        match self.step.clone() {
            Step::Officer => {
                for officer in game.plan.ready_officers(&self.city) {
                    let name = text::officer_name(world, &officer).to_string();
                    let tag = self.ability_tag(game, &officer);
                    let (ok, note) = match self.command(game, &Choice::Officer(officer.clone())) {
                        Some(cmd) => {
                            let (ok, note) = Self::judge(game, &cmd);
                            match (&cmd, ok) {
                                (Command::Research { .. }, true) => {
                                    let points = rules::research_points(
                                        &world.balance.domestic,
                                        world.abilities(&officer),
                                    );
                                    (true, format!("연구 +{}", text::number(points)))
                                }
                                (Command::Conscript { .. }, true) => {
                                    let most = self.conscript_most(game, &officer);
                                    (
                                        true,
                                        format!("최대 {}명 징병", text::number(i64::from(most))),
                                    )
                                }
                                _ => (ok, note),
                            }
                        }
                        // 등용 / 설득: the target comes next.
                        None => (true, format!("매력 {}", world.abilities(&officer).charm)),
                    };
                    push(
                        Choice::Officer(officer),
                        MenuItem::new(name).detail(tag),
                        ok,
                        note,
                    );
                }
            }
            Step::Tech { .. } => {
                let faction = state.factions.get(player);
                for tech in techs_left(game) {
                    let def = world.balance.tech(&tech);
                    let progress = faction
                        .and_then(|f| f.research.get(&tech).copied())
                        .unwrap_or(0);
                    let cost = def.map_or(0, |d| d.cost);
                    let choice = Choice::Tech(tech.clone());
                    let (ok, note) = match self.command(game, &choice) {
                        Some(cmd) => Self::judge(game, &cmd),
                        None => (false, String::new()),
                    };
                    let item = MenuItem::new(text::tech_name(world, &tech)).detail(format!(
                        "{}/{}",
                        text::number(progress),
                        text::number(cost)
                    ));
                    push(choice, item, ok, note);
                }
            }
            Step::Target { .. } => {
                let targets: Vec<Id> = if self.kind == Kind::Persuade {
                    state.captives_in(player, &self.city).cloned().collect()
                } else {
                    state.free_officers().cloned().collect()
                };
                let mut judged: Vec<(f64, Id, bool, String)> = targets
                    .into_iter()
                    .map(|t| {
                        let choice = Choice::Target(t.clone());
                        let cmd = self.command(game, &choice);
                        let chance = cmd
                            .as_ref()
                            .and_then(|c| plan::effect(world, game.plan.projected(), player, c))
                            .map_or(0.0, |e| match e {
                                Effect::Recruit { chance } => chance,
                                _ => 0.0,
                            });
                        let (ok, note) = match &cmd {
                            Some(cmd) => Self::judge(game, cmd),
                            None => (false, String::new()),
                        };
                        (chance, t, ok, note)
                    })
                    .collect();
                judged.sort_by(|a, b| b.0.total_cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
                for (chance, target, ok, note) in judged {
                    let a = world.abilities(&target);
                    let note = if ok {
                        format!(
                            "무{} 지{} 정{} 매{} · {note}",
                            a.force, a.intel, a.politics, a.charm
                        )
                    } else {
                        note
                    };
                    let item = MenuItem::new(text::officer_name(world, &target))
                        .detail(format!("{:.0}%", chance * 100.0));
                    push(Choice::Target(target), item, ok, note);
                }
            }
            Step::Destination => {
                for to in destinations(game, self.kind, &self.city) {
                    let city = &state.cities[&to];
                    let owner = city
                        .owner
                        .as_deref()
                        .map_or("공백지", |o| text::faction_name(state, o));
                    let troops = text::number(i64::from(city.troops));
                    let note = format!(
                        "{owner} · 병력 {troops} · 방어 {}",
                        text::number(i64::from(city.defense))
                    );
                    let item = MenuItem::new(text::city_name(world, &to)).detail(
                        if self.kind == Kind::March {
                            owner.to_string()
                        } else {
                            troops
                        },
                    );
                    push(Choice::City(to), item, true, note);
                }
            }
            Step::Group { chosen, .. } => {
                for officer in game.plan.ready_officers(&self.city) {
                    let on = chosen.contains(&officer);
                    let item = MenuItem::new(text::officer_name(world, &officer))
                        .tag(if on { "■" } else { "□" })
                        .detail(self.ability_tag(game, &officer));
                    let note = if on { "빼기" } else { "넣기" }.to_string();
                    push(Choice::Toggle(officer), item, true, note);
                }
                let (ok, note) = match self.command(game, &Choice::Done) {
                    Some(cmd) => Self::judge(game, &cmd),
                    None => (false, String::new()),
                };
                let item = MenuItem::new(format!("결정 ({}명)", chosen.len()));
                push(Choice::Done, item, ok, note);
            }
            Step::Troops { amount, .. } => {
                let (ok, note) = match self.command(game, &Choice::Give) {
                    Some(cmd) => Self::judge(game, &cmd),
                    None => (false, String::new()),
                };
                push(
                    Choice::Amount,
                    MenuItem::new("병력")
                        .detail(text::number(i64::from(amount)))
                        .adjustable(),
                    true,
                    note.clone(),
                );
                push(
                    Choice::Most,
                    MenuItem::new("최대").detail(text::number(i64::from(self.bounds.1))),
                    true,
                    note.clone(),
                );
                push(Choice::Give, MenuItem::new("결정"), ok, note);
            }
        }
        let (rows, items): (Vec<Row>, Vec<MenuItem>) = rows.into_iter().unzip();
        self.rows = rows;
        let inner_w = self.area.w - 12.0;
        let visible = ((self.area.h - ROWS_TOP - NOTE_H - 8.0) / theme::ROW_HEIGHT).floor();
        let mut menu = Menu::new(items)
            .at(self.area.x + 6.0, self.area.y + ROWS_TOP, inner_w)
            .rows(visible.max(1.0) as usize);
        menu.framed = false;
        menu.tag_width = if matches!(self.step, Step::Group { .. }) {
            14.0
        } else {
            0.0
        };
        menu.set_cursor(cursor);
        self.menu = menu;
    }

    /// Most troops `officer` can raise in the city with the gold left.
    fn conscript_most(&self, game: &StrategyGame, officer: &str) -> i32 {
        let b = &game.world.balance.conscript;
        let state = game.plan.projected();
        let population = state.cities.get(&self.city).map_or(0, |c| c.population);
        let most = rules::conscript_max(b, population, game.world.abilities(officer).charm);
        let affordable = if b.gold_per_troop > 0.0 {
            (game.plan.gold_left().max(0) as f64 / b.gold_per_troop).floor() as i32
        } else {
            i32::MAX
        };
        most.min(affordable).max(0)
    }

    /// Go on to `step` (remembering where we were).
    fn advance(&mut self, game: &StrategyGame, step: Step) {
        let here = std::mem::replace(&mut self.step, step);
        self.back.push((here, self.menu.cursor()));
        self.rebuild(game, 0);
    }

    /// The troops step for a conscription by `officer` or a move or march of `officers`.
    fn troops_step(
        &mut self,
        game: &StrategyGame,
        officer: Option<Id>,
        to: Option<Id>,
        officers: Vec<Id>,
    ) {
        self.bounds = match &officer {
            Some(o) => (1, self.conscript_most(game, o)),
            None => {
                let least = if self.kind == Kind::March || officers.is_empty() {
                    1
                } else {
                    0
                };
                (least, self.city_troops(game))
            }
        };
        let amount = self.bounds.1.max(self.bounds.0);
        self.advance(
            game,
            Step::Troops {
                officer,
                to,
                officers,
                amount,
            },
        );
        // Start on 결정: the default (everything there is) is the common choice.
        let give = self.rows.len().saturating_sub(1);
        self.menu.set_cursor(give);
    }

    /// The row `index` was chosen; `Err` tells the player why nothing happened.
    fn choose(&mut self, game: &StrategyGame, index: usize) -> Result<FlowEvent, String> {
        let Some(choice) = self.rows.get(index).map(|r| r.choice.clone()) else {
            return Ok(FlowEvent::None);
        };
        match (self.step.clone(), choice) {
            (Step::Officer, Choice::Officer(officer)) => match self.kind {
                Kind::Research => self.advance(game, Step::Tech { officer }),
                Kind::Conscript => self.troops_step(game, Some(officer), None, Vec::new()),
                Kind::Recruit | Kind::Persuade => self.advance(game, Step::Target { officer }),
                _ => {
                    if let Some(cmd) = self.command(game, &Choice::Officer(officer)) {
                        return Ok(FlowEvent::Give(cmd));
                    }
                }
            },
            (Step::Tech { .. }, c @ Choice::Tech(_))
            | (Step::Target { .. }, c @ Choice::Target(_)) => {
                if let Some(cmd) = self.command(game, &c) {
                    return Ok(FlowEvent::Give(cmd));
                }
            }
            (Step::Destination, Choice::City(to)) => self.advance(
                game,
                Step::Group {
                    to,
                    chosen: Vec::new(),
                },
            ),
            (Step::Group { to, mut chosen }, Choice::Toggle(officer)) => {
                if let Some(i) = chosen.iter().position(|o| *o == officer) {
                    chosen.remove(i);
                } else {
                    let limit = game.world.balance.battle.max_officers;
                    if self.kind == Kind::March && chosen.len() >= limit {
                        return Err(format!("한 번에 {limit}명까지 출진할 수 있습니다."));
                    }
                    chosen.push(officer);
                }
                self.step = Step::Group { to, chosen };
                self.rebuild(game, index);
            }
            (Step::Group { to, chosen }, Choice::Done) => {
                self.troops_step(game, None, Some(to), chosen)
            }
            (Step::Troops { .. }, Choice::Most) => {
                self.set_amount(game, self.bounds.1);
            }
            (Step::Troops { .. }, Choice::Amount) => {
                // Choosing the value (a tap) moves on to 결정.
                let give = self.rows.len().saturating_sub(1);
                self.menu.set_cursor(give);
            }
            (Step::Troops { .. }, Choice::Give) => {
                if let Some(cmd) = self.command(game, &Choice::Give) {
                    return Ok(FlowEvent::Give(cmd));
                }
            }
            _ => {}
        }
        Ok(FlowEvent::None)
    }

    /// Step the troops value by `delta` steps; from an uneven value a step down lands on a
    /// round number.
    fn adjust(&mut self, game: &StrategyGame, delta: i32) {
        if let Step::Troops { amount, .. } = self.step {
            let step = self.troop_step();
            let next = if delta < 0 && amount % step != 0 {
                amount / step * step
            } else {
                amount + delta * step
            };
            self.set_amount(game, next);
        }
    }

    /// Cancel: back one step, or `false` from the first.
    fn go_back(&mut self, game: &StrategyGame) -> bool {
        match self.back.pop() {
            Some((step, cursor)) => {
                self.step = step;
                self.rebuild(game, cursor);
                true
            }
            None => false,
        }
    }

    fn set_amount(&mut self, game: &StrategyGame, value: i32) {
        if let Step::Troops { amount, .. } = &mut self.step {
            *amount = value.clamp(self.bounds.0, self.bounds.1.max(self.bounds.0));
        }
        let cursor = self.menu.cursor();
        self.rebuild(game, cursor);
    }

    /// One step of the troops value: a tenth of the most, in hundreds (single troops below 100).
    fn troop_step(&self) -> i32 {
        let most = self.bounds.1;
        if most < 100 {
            return 1;
        }
        ((most / 10 + 99) / 100 * 100).max(100)
    }

    pub fn update(&mut self, ctx: &mut Ctx, game: &StrategyGame) -> FlowEvent {
        match self.menu.update(ctx) {
            MenuEvent::Selected(i) => match self.choose(game, i) {
                Ok(event) => event,
                Err(why) => {
                    ctx.sfx(sfx::ERROR);
                    ctx.toast(why);
                    FlowEvent::None
                }
            },
            MenuEvent::Adjust(_, delta) => {
                self.adjust(game, delta);
                FlowEvent::None
            }
            MenuEvent::Cancelled if self.go_back(game) => FlowEvent::None,
            MenuEvent::Cancelled => FlowEvent::Close,
            _ => FlowEvent::None,
        }
    }

    pub fn draw(&self, ctx: &Ctx, game: &StrategyGame) {
        let gfx = &ctx.gfx;
        let r = self.area;
        draw_window_ex(r, WindowStyle::Normal, 1.0);
        let x = r.x + 8.0;
        let w = r.w - 16.0;
        let shadow = theme::TEXT_SHADOW;
        gfx.text(
            self.kind.label(),
            x,
            r.y + 6.0,
            TextStyle::main(theme::TEXT_ACCENT).shadow(shadow),
        );
        gfx.text_aligned(
            text::city_name(&game.world, &self.city),
            x,
            r.y + 6.0,
            w,
            Align::Right,
            TextStyle::main(theme::TEXT_NAME).shadow(shadow),
        );
        gfx.text(
            self.prompt(),
            x,
            r.y + 22.0,
            TextStyle::small(theme::TEXT_DIM).shadow(shadow),
        );
        if self.rows.is_empty() {
            gfx.text(
                "고를 수 있는 것이 없습니다.",
                x,
                r.y + ROWS_TOP,
                TextStyle::main(theme::TEXT_DISABLED).shadow(shadow),
            );
        }
        self.menu.draw(ctx);

        let note_y = r.bottom() - NOTE_H;
        draw_divider(r.x + 4.0, note_y, r.w - 8.0);
        if let Some(row) = self.rows.get(self.menu.cursor()) {
            let enabled = self
                .menu
                .items
                .get(self.menu.cursor())
                .is_some_and(|i| i.enabled);
            let color = if enabled {
                theme::TEXT
            } else {
                theme::TEXT_BAD
            };
            let lines = gfx.wrap(&row.note, FontId::Main, 1, w);
            let mut y = note_y + 6.0;
            for line in lines.iter().take(3) {
                gfx.text(line, x, y, TextStyle::main(color).shadow(shadow));
                y += 16.0;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::strategy::testkit::game;

    const AREA: Rect = Rect {
        x: 0.0,
        y: 0.0,
        w: 232.0,
        h: 510.0,
    };

    fn give(event: Result<FlowEvent, String>) -> Command {
        match event {
            Ok(FlowEvent::Give(cmd)) => cmd,
            other => panic!("expected a command, got {other:?}"),
        }
    }

    fn troops(flow: &CommandFlow) -> i32 {
        match flow.step {
            Step::Troops { amount, .. } => amount,
            ref other => panic!("not choosing troops: {other:?}"),
        }
    }

    #[test]
    fn a_development_takes_one_officer_and_shows_its_effect() {
        let g = game();
        let mut flow = CommandFlow::new(&g, Kind::Develop(Focus::Commerce), "a", AREA).unwrap();
        assert_eq!(flow.rows.len(), 1);
        assert!(
            flow.rows[0].note.starts_with("상업"),
            "{}",
            flow.rows[0].note
        );
        let cmd = give(flow.choose(&g, 0));
        assert_eq!(
            cmd,
            Command::Develop {
                officer: "cao".into(),
                focus: Focus::Commerce
            }
        );
    }

    #[test]
    fn conscription_starts_at_the_most_and_steps_in_round_numbers() {
        let g = game();
        let mut flow = CommandFlow::new(&g, Kind::Conscript, "a", AREA).unwrap();
        flow.choose(&g, 0).unwrap();
        let (least, most) = flow.bounds;
        assert_eq!(least, 1);
        assert!(most > 0);
        assert_eq!(troops(&flow), most);
        flow.adjust(&g, -1);
        let lower = troops(&flow);
        assert!(lower < most && lower % flow.troop_step() == 0, "{lower}");
        flow.adjust(&g, -1000);
        assert_eq!(troops(&flow), 1);
        flow.adjust(&g, 1000);
        assert_eq!(troops(&flow), most);
        let give_row = flow.rows.len() - 1;
        let cmd = give(flow.choose(&g, give_row));
        assert_eq!(
            cmd,
            Command::Conscript {
                officer: "cao".into(),
                troops: most
            }
        );
    }

    #[test]
    fn a_march_picks_an_enemy_neighbour_officers_and_troops() {
        let g = game();
        let mut flow = CommandFlow::new(&g, Kind::March, "a", AREA).unwrap();
        assert_eq!(flow.marked(&g), vec!["b".to_string()]);
        flow.choose(&g, 0).unwrap();
        // Without an officer the march cannot be given.
        let done = flow.rows.len() - 1;
        assert!(!flow.menu.items[done].enabled);
        flow.choose(&g, 0).unwrap();
        assert!(flow.menu.items[done].enabled);
        flow.choose(&g, done).unwrap();
        let all = g.state.cities["a"].troops;
        assert_eq!(troops(&flow), all);
        // Back keeps the officers chosen.
        assert!(flow.go_back(&g));
        assert!(matches!(&flow.step, Step::Group { chosen, .. } if chosen == &["cao"]));
        flow.choose(&g, done).unwrap();
        let give_row = flow.rows.len() - 1;
        let cmd = give(flow.choose(&g, give_row));
        assert_eq!(
            cmd,
            Command::March {
                from: "a".into(),
                to: "b".into(),
                officers: vec!["cao".into()],
                troops: all
            }
        );
    }

    #[test]
    fn recruiting_lists_free_officers_with_their_chance() {
        let g = game();
        let mut flow = CommandFlow::new(&g, Kind::Recruit, "a", AREA).unwrap();
        flow.choose(&g, 0).unwrap();
        assert_eq!(flow.rows.len(), 1);
        assert!(flow.menu.items[0]
            .detail
            .as_deref()
            .is_some_and(|d| d.ends_with('%')));
        let cmd = give(flow.choose(&g, 0));
        assert_eq!(
            cmd,
            Command::Recruit {
                officer: "cao".into(),
                target: "wen".into()
            }
        );
    }

    #[test]
    fn commands_that_cannot_start_say_why() {
        let mut g = game();
        assert_eq!(available(&g, Kind::Persuade, "a"), Err("포로 없음"));
        assert_eq!(available(&g, Kind::Move, "a"), Err("갈 곳 없음"));
        assert!(CommandFlow::new(&g, Kind::Persuade, "a", AREA).is_err());
        let world = g.world.clone();
        g.plan
            .add(
                &world,
                Command::Fortify {
                    officer: "cao".into(),
                },
            )
            .unwrap();
        // The only officer is busy now; troops can still march only with an officer.
        assert_eq!(
            available(&g, Kind::Develop(Focus::Farming), "a"),
            Err("무장 없음")
        );
        assert_eq!(available(&g, Kind::March, "a"), Err("무장 없음"));
    }
}
