//! The Sam2Ex strategy screens (M4), over the game in [`crate::app::Ctx::strategy`].
//!
//! The main screen ([`StrategyScreen`]) has its own canvas ([`CANVAS`], 1920×1080) with the UI
//! drawn at [`UI_ZOOM`] (a 960×540 layout) and the map ([`map`]) in full detail:
//!
//! | area | shows |
//! |---|---|
//! | top bar | turn, faction, gold (after this turn's orders), food, cities, officers, troops |
//! | map (left) | territories, roads, cities; selection |
//! | panel (right) | the selected city: owner, stats, officers, captives |
//! | command menu (bottom right) | 내정 / 군사 / 인사 / 정보 / 턴 종료 / 시스템 (keys 1–6) |
//!
//! **Keyboard focus** is on the map (arrows move between cities) or on the command menu. Enter
//! (or tapping the selected city again) on one of the player's cities, or a tap on the menu,
//! gives the menu the keyboard; cancel gives it back to the map.

pub mod info;
pub mod map;
pub mod orders;
pub mod turn;

use self::map::{MapEvent, StrategyMap};
use self::orders::{CommandFlow, FlowEvent, Kind};
use crate::app::{Ctx, Enter, Screen, Transition};
use crate::audio::sfx;
use crate::flow::Flow;
use crate::gfx::{fill_gradient_h, fill_rect, Align, TextStyle};
use crate::strategy::StrategyGame;
use crate::ui::bars::{draw_gauge_labeled, GaugeKind};
use crate::ui::dialog::{ConfirmDialog, ConfirmEvent};
use crate::ui::menu::{Menu, MenuEvent, MenuItem};
use crate::ui::theme;
use crate::ui::window::{draw_divider, draw_window_ex, WindowStyle};
use macroquad::prelude::*;
use sam2ex_strategy::command::Focus;
use sam2ex_strategy::data::{Grade, PEOPLE_PER_UNIT};
use sam2ex_strategy::text;
use sam2ex_strategy::Id;

/// Canvas of the strategy screens.
pub const CANVAS: Vec2 = Vec2::new(1920.0, 1080.0);
/// Zoom of their UI: laid out on a 960×540 canvas.
pub const UI_ZOOM: u32 = 2;
const TOP_BAR_H: f32 = 22.0;
const PANEL_W: f32 = 240.0;

/// Size of the UI layout (the canvas at [`UI_ZOOM`]).
fn ui_size() -> Vec2 {
    CANVAS / UI_ZOOM as f32
}

/// Where the map is drawn, in canvas pixels (zoom 1).
fn map_viewport() -> Rect {
    let z = UI_ZOOM as f32;
    let ui = ui_size();
    Rect::new(
        0.0,
        TOP_BAR_H * z,
        (ui.x - PANEL_W) * z,
        (ui.y - TOP_BAR_H) * z,
    )
}

/// The right panel, in UI coordinates.
fn panel_rect() -> Rect {
    let ui = ui_size();
    Rect::new(ui.x - PANEL_W, TOP_BAR_H, PANEL_W, ui.y - TOP_BAR_H)
}

/// The whole panel as one window (a command being given).
fn panel_inner() -> Rect {
    let p = panel_rect();
    Rect::new(p.x + 4.0, p.y + 4.0, p.w - 8.0, p.h - 8.0)
}

/// The command menu's groups (the root of the menu).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Category {
    Domestic,
    Military,
    Personnel,
    Info,
    EndTurn,
    System,
}

impl Category {
    const ALL: [Category; 6] = [
        Category::Domestic,
        Category::Military,
        Category::Personnel,
        Category::Info,
        Category::EndTurn,
        Category::System,
    ];

    fn label(self) -> &'static str {
        match self {
            Category::Domestic => "내정",
            Category::Military => "군사",
            Category::Personnel => "인사",
            Category::Info => "정보",
            Category::EndTurn => "턴 종료",
            Category::System => "시스템",
        }
    }

    /// The actions of the group; empty for 턴 종료, which acts at once.
    fn actions(self) -> &'static [Action] {
        match self {
            Category::Domestic => &[
                Action::Develop(Focus::Farming),
                Action::Develop(Focus::Commerce),
                Action::Develop(Focus::Order),
                Action::Fortify,
                Action::Research,
            ],
            Category::Military => &[Action::Conscript, Action::March, Action::Move],
            Category::Personnel => &[Action::Recruit, Action::Persuade],
            Category::Info => &[
                Action::Orders,
                Action::Officers,
                Action::Cities,
                Action::Factions,
            ],
            Category::EndTurn => &[],
            Category::System => &[Action::Save, Action::Load, Action::Settings, Action::Title],
        }
    }

    /// Commands given by officers of the selected city.
    fn needs_officers(self) -> bool {
        matches!(
            self,
            Category::Domestic | Category::Military | Category::Personnel
        )
    }
}

/// Something the command menu can do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Action {
    Develop(Focus),
    Fortify,
    Research,
    Conscript,
    March,
    Move,
    Recruit,
    Persuade,
    Orders,
    Officers,
    Cities,
    Factions,
    Save,
    Load,
    Settings,
    Title,
}

impl Action {
    /// The command the action gives (its choices are made in a [`CommandFlow`]).
    fn kind(self) -> Option<Kind> {
        Some(match self {
            Action::Develop(focus) => Kind::Develop(focus),
            Action::Fortify => Kind::Fortify,
            Action::Research => Kind::Research,
            Action::Conscript => Kind::Conscript,
            Action::March => Kind::March,
            Action::Move => Kind::Move,
            Action::Recruit => Kind::Recruit,
            Action::Persuade => Kind::Persuade,
            _ => return None,
        })
    }

    fn label(self) -> &'static str {
        match self {
            Action::Develop(Focus::Farming) => "농업 개발",
            Action::Develop(Focus::Commerce) => "상업 개발",
            Action::Develop(Focus::Order) => "치안 유지",
            Action::Fortify => "방어 강화",
            Action::Research => "기술 개발",
            Action::Conscript => "징병",
            Action::March => "출진",
            Action::Move => "이동",
            Action::Recruit => "등용",
            Action::Persuade => "포로 설득",
            Action::Orders => "명령 목록",
            Action::Officers => "무장 목록",
            Action::Cities => "도시 목록",
            Action::Factions => "세력 정보",
            Action::Save => "저장",
            Action::Load => "불러오기",
            Action::Settings => "설정",
            Action::Title => "타이틀로",
        }
    }
}

/// Who has the keyboard.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Keyboard {
    Map,
    Menu,
}

/// What a confirmation dialog asks.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Confirm {
    EndTurn,
    Title,
}

pub struct StrategyScreen {
    map: StrategyMap,
    menu: Menu,
    /// The open group of the command menu (`None`: the groups).
    category: Option<Category>,
    keyboard: Keyboard,
    confirm: Option<(ConfirmDialog, Confirm)>,
    /// A command being given (in the panel's place).
    flow: Option<CommandFlow>,
}

impl StrategyScreen {
    pub fn new(game: &StrategyGame) -> StrategyScreen {
        let mut map = StrategyMap::new(&game.world, map_viewport());
        if let Some(home) = home_city(game) {
            map.focus(&home, 1);
            map.select(&home);
        }
        StrategyScreen {
            map,
            menu: Menu::new(Vec::new()),
            category: None,
            keyboard: Keyboard::Map,
            confirm: None,
            flow: None,
        }
    }

    /// The selected city when the player holds it.
    fn own_city(&self, game: &StrategyGame) -> Option<Id> {
        let city = self.map.selected()?;
        (game.state.cities[city].owner.as_deref() == Some(game.player())).then(|| city.clone())
    }

    /// Rebuild the menu's rows for the current selection and plan (keeps the cursor).
    fn refresh_menu(&mut self, game: &StrategyGame) {
        let city = self.own_city(game);
        let items: Vec<MenuItem> = match self.category {
            None => Category::ALL
                .iter()
                .enumerate()
                .map(|(i, c)| {
                    MenuItem::new(c.label())
                        .tag(format!("{}", i + 1))
                        .enabled(city.is_some() || !c.needs_officers())
                })
                .collect(),
            Some(c) => c
                .actions()
                .iter()
                .map(|a| {
                    let item = MenuItem::new(a.label());
                    match (a.kind(), &city) {
                        (Some(kind), Some(city)) => match orders::available(game, kind, city) {
                            Ok(()) => item,
                            Err(why) => item.detail(why).enabled(false),
                        },
                        (Some(_), None) => item.enabled(false),
                        (None, _) if *a == Action::Orders => {
                            item.detail(format!("{}건", game.plan.commands().len()))
                        }
                        (None, _) => item,
                    }
                })
                .collect(),
        };
        self.menu.visible_rows = items.len().max(1);
        self.menu.set_items(items);
        self.menu.tag_width = if self.category.is_none() { 14.0 } else { 0.0 };
        self.menu.active = self.keyboard == Keyboard::Menu;
        let panel = panel_rect();
        self.menu.set_width(panel.w - 8.0);
        let h = self.menu.rect().h;
        self.menu
            .set_position(panel.x + 4.0, (panel.bottom() - 4.0 - h).round());
    }

    /// Open a group of the command menu (턴 종료 asks first).
    fn open(&mut self, ctx: &mut Ctx, game: &StrategyGame, category: Category) {
        self.keyboard = Keyboard::Menu;
        if category == Category::EndTurn {
            self.ask_end_turn(ctx, game);
            return;
        }
        self.category = Some(category);
        self.menu.set_cursor(0);
    }

    fn ask_end_turn(&mut self, ctx: &Ctx, game: &StrategyGame) {
        let n = game.plan.commands().len();
        let text = if n == 0 {
            "이번 턴에 내린 명령이 없습니다. 턴을 종료할까요?".to_string()
        } else {
            format!("명령 {n}건을 실행하고 턴을 종료할까요?")
        };
        self.confirm = Some((ConfirmDialog::new(&ctx.gfx, &text), Confirm::EndTurn));
    }

    fn act(&mut self, ctx: &mut Ctx, game: &StrategyGame, action: Action) -> Transition {
        if let Some(kind) = action.kind() {
            let Some(city) = self.own_city(game) else {
                return Transition::None;
            };
            match CommandFlow::new(game, kind, &city, panel_inner()) {
                Ok(flow) => self.flow = Some(flow),
                Err(why) => {
                    ctx.sfx(sfx::ERROR);
                    ctx.toast(why);
                }
            }
            return Transition::None;
        }
        match action {
            Action::Title => {
                let dialog = ConfirmDialog::new(
                    &ctx.gfx,
                    "타이틀 화면으로 돌아갈까요? 저장하지 않은 진행은 사라집니다.",
                )
                .default_no();
                self.confirm = Some((dialog, Confirm::Title));
                Transition::None
            }
            Action::Settings => Transition::push(crate::screens::settings::SettingsScreen::new()),
            Action::Orders => Transition::push(turn::OrderListScreen::new()),
            Action::Officers => {
                Transition::push(info::TableScreen::new("무장 목록", info::officers(game)))
            }
            Action::Cities => {
                Transition::push(info::TableScreen::new("도시 목록", info::cities(game)))
            }
            Action::Factions => {
                Transition::push(info::TableScreen::new("세력 정보", info::factions(game)))
            }
            _ => {
                ctx.sfx(sfx::ERROR);
                ctx.toast(format!("{}: 준비 중입니다.", action.label()));
                Transition::None
            }
        }
    }

    fn confirmed(&mut self, ctx: &mut Ctx, game: &mut StrategyGame, what: Confirm) -> Transition {
        match what {
            Confirm::Title => Transition::Flow(Flow::Title),
            Confirm::EndTurn => {
                self.end_turn(ctx, game);
                Transition::push(turn::TurnReportScreen::new(game))
            }
        }
    }

    /// Add a command from the flow to the plan.
    fn give(
        &mut self,
        ctx: &mut Ctx,
        game: &mut StrategyGame,
        cmd: sam2ex_strategy::command::Command,
    ) {
        let world = game.world.clone();
        let described = text::describe_command(&world, &cmd);
        match game.plan.add(&world, cmd) {
            Ok(()) => ctx.toast(format!("명령: {described}")),
            Err(e) => {
                ctx.sfx(sfx::ERROR);
                ctx.toast(text::describe_error(&world, &e));
            }
        }
    }

    /// Play the turn and write the automatic save (the report is shown after).
    fn end_turn(&mut self, ctx: &mut Ctx, game: &mut StrategyGame) {
        game.end_turn();
        let saved = crate::strategy::save(ctx.storage.as_mut(), crate::strategy::Slot::Auto, game);
        if let Err(e) = saved {
            macroquad::logging::error!("strategy autosave failed: {e}");
            ctx.toast(format!("자동 기록 실패: {e}"));
        }
        self.category = None;
        self.keyboard = Keyboard::Map;
    }

    fn draw_top_bar(&self, ctx: &Ctx, game: &StrategyGame) {
        let gfx = &ctx.gfx;
        let w = gfx.size().x;
        let r = Rect::new(0.0, 0.0, w, TOP_BAR_H);
        fill_gradient_h(r, theme::WIN_TOP, theme::WIN_BOTTOM);
        fill_rect(
            Rect::new(0.0, TOP_BAR_H - 1.0, w, 1.0),
            theme::BORDER_LIGHT.with_alpha(0.6),
        );
        let player = game.player();
        let Some(faction) = game.state.factions.get(player) else {
            return;
        };
        let y = 4.0;
        let label = TextStyle::main(theme::TEXT_DIM).shadow(theme::TEXT_SHADOW);
        let value = TextStyle::main(theme::TEXT).shadow(theme::TEXT_SHADOW);
        let mut x = 8.0;
        x += gfx.text(
            &format!("제{}턴", game.state.turn),
            x,
            y,
            TextStyle::main(theme::TEXT_ACCENT).shadow(theme::TEXT_SHADOW),
        ) + 14.0;
        fill_rect(
            Rect::new(x, y + 2.0, 10.0, 10.0),
            map::parse_color(&faction.color),
        );
        x += 14.0;
        x += gfx.text(
            &faction.name,
            x,
            y,
            TextStyle::main(theme::TEXT_NAME).shadow(theme::TEXT_SHADOW),
        ) + 18.0;

        let spent = game.plan.gold_spent();
        let gold = if spent > 0 {
            format!(
                "{} (-{})",
                text::number(game.plan.gold_left()),
                text::number(spent)
            )
        } else {
            text::number(faction.gold)
        };
        let officers = game
            .state
            .officers
            .values()
            .filter(|o| o.serves(player))
            .count();
        let fields = [
            ("금", gold),
            ("군량", text::number(faction.food)),
            ("도시", game.state.cities_of(player).count().to_string()),
            ("무장", officers.to_string()),
            ("병력", text::number(game.state.troops_of(player))),
            ("명령", format!("{}건", game.plan.commands().len())),
        ];
        for (name, v) in fields {
            x += gfx.text(name, x, y, label) + 4.0;
            x += gfx.text(&v, x, y, value) + 16.0;
        }
    }

    /// The selected city's window, filling `r`.
    fn draw_city_panel(&self, ctx: &Ctx, game: &StrategyGame, r: Rect) {
        draw_window_ex(r, WindowStyle::Panel, 1.0);
        let gfx = &ctx.gfx;
        let Some(id) = self.map.selected() else {
            gfx.text_aligned(
                "도시를 선택하세요",
                r.x,
                r.y + 12.0,
                r.w,
                Align::Center,
                TextStyle::main(theme::TEXT_DIM).shadow(theme::TEXT_SHADOW),
            );
            return;
        };
        let (Some(def), Some(city)) = (game.world.city(id), game.state.cities.get(id)) else {
            return;
        };
        let world = &game.world;
        let player = game.player();
        let x = r.x + 8.0;
        let w = r.w - 16.0;
        let mut y = r.y + 7.0;
        let shadow = theme::TEXT_SHADOW;
        let dim = TextStyle::main(theme::TEXT_DIM).shadow(shadow);
        let plain = TextStyle::main(theme::TEXT).shadow(shadow);

        gfx.text(
            &def.name,
            x,
            y,
            TextStyle::main(theme::TEXT_NAME).shadow(shadow),
        );
        let grade = match def.grade {
            Grade::Large => "대도시",
            Grade::Medium => "중도시",
            Grade::Small => "소도시",
        };
        gfx.text_aligned(
            &format!("{grade} · {}", def.region),
            x,
            y,
            w,
            Align::Right,
            dim,
        );
        y += 17.0;

        let owner = city.owner.as_deref();
        let owner_name = owner.map_or("공백지", |o| text::faction_name(&game.state, o));
        let owner_color = owner
            .and_then(|o| game.state.factions.get(o))
            .map_or(theme::TEXT_DISABLED, |f| map::parse_color(&f.color));
        fill_rect(Rect::new(x, y + 2.0, 10.0, 10.0), owner_color);
        let ours = owner == Some(player);
        gfx.text(
            owner_name,
            x + 14.0,
            y,
            if ours {
                TextStyle::main(theme::TEXT_ACCENT).shadow(shadow)
            } else {
                plain
            },
        );
        let people = city.population / PEOPLE_PER_UNIT;
        gfx.text_aligned(
            &format!("인구 {}만", text::number(people)),
            x,
            y,
            w,
            Align::Right,
            plain,
        );
        y += 18.0;
        draw_divider(x - 2.0, y, w + 4.0);
        y += 5.0;

        let max = i64::from(world.balance.domestic.value_max);
        let half = ((w - 10.0) / 2.0).floor();
        let right = x + half + 10.0;
        let gauge = |px: f32, py: f32, name: &str, v: i32, m: i64, kind: GaugeKind| {
            draw_gauge_labeled(gfx, vec2(px, py), half, name, i64::from(v), m, kind);
        };
        let blue = GaugeKind::Custom(theme::MP);
        gauge(x, y, "농업", city.farming, max, GaugeKind::Exp);
        gauge(right, y, "상업", city.commerce, max, GaugeKind::Exp);
        y += 21.0;
        gauge(x, y, "방어", city.defense, max, blue);
        gauge(right, y, "치안", city.order, 100, GaugeKind::Hp);
        y += 21.0;
        gauge(x, y, "민심", city.support, 100, GaugeKind::Hp);
        gfx.text(
            "병력",
            right,
            y + 2.0,
            TextStyle::small(theme::TEXT_DIM).shadow(shadow),
        );
        gfx.text_aligned(
            &text::number(i64::from(city.troops)),
            right,
            y + 2.0,
            half,
            Align::Right,
            plain,
        );
        y += 23.0;
        draw_divider(x - 2.0, y, w + 4.0);
        y += 5.0;

        // Officers: the faction's in the city, then captives held there.
        let serving: Vec<&Id> = match owner {
            Some(o) => game.state.officers_in(o, id).collect(),
            None => Vec::new(),
        };
        let captives: Vec<&Id> = match owner {
            Some(o) => game.state.captives_in(o, id).collect(),
            None => Vec::new(),
        };
        gfx.text(&format!("무장 {}명", serving.len()), x, y, dim);
        if ours {
            let ready = game.plan.ready_officers(id).len();
            gfx.text_aligned(&format!("명령 가능 {ready}명"), x, y, w, Align::Right, dim);
        }
        y += 16.0;
        let bottom = r.bottom() - 6.0 - if captives.is_empty() { 0.0 } else { 16.0 };
        let rows = ((bottom - y) / 15.0).floor().max(0.0) as usize;
        let shown = if serving.len() > rows {
            rows.saturating_sub(1)
        } else {
            serving.len()
        };
        for officer in serving.iter().take(shown) {
            // This turn's status: the saved state still marks last turn's commands as acted.
            let state = &game.plan.projected().officers[*officer];
            let (status, color) = if ours && game.plan.is_busy(officer) {
                ("명령", theme::TEXT_GOOD)
            } else if !state.is_active() {
                ("부상", theme::TEXT_BAD)
            } else if state.acted {
                ("행동 완료", theme::TEXT_DISABLED)
            } else {
                ("", theme::TEXT)
            };
            let a = world.abilities(officer);
            gfx.text(
                text::officer_name(world, officer),
                x + 4.0,
                y,
                TextStyle::main(color).shadow(shadow),
            );
            let detail = if status.is_empty() {
                format!("무{} 지{} 정{}", a.force, a.intel, a.politics)
            } else {
                status.to_string()
            };
            gfx.text_aligned(
                &detail,
                x,
                y + 1.0,
                w,
                Align::Right,
                TextStyle::small(if status.is_empty() {
                    theme::TEXT_DIM
                } else {
                    color
                })
                .shadow(shadow),
            );
            y += 15.0;
        }
        if shown < serving.len() {
            gfx.text(&format!("외 {}명", serving.len() - shown), x + 4.0, y, dim);
        }
        if !captives.is_empty() {
            gfx.text(
                &format!("포로 {}명", captives.len()),
                x,
                r.bottom() - 6.0 - 15.0,
                TextStyle::main(theme::TEXT_BAD).shadow(shadow),
            );
        }
    }
}

/// The city the camera starts on: the leader's, else the faction's first.
fn home_city(game: &StrategyGame) -> Option<Id> {
    let player = game.player();
    let leader = &game.state.factions.get(player)?.leader;
    game.state
        .officers
        .get(leader)
        .and_then(|o| o.city.clone())
        .filter(|c| game.state.cities[c].owner.as_deref() == Some(player))
        .or_else(|| game.state.cities_of(player).next().cloned())
}

/// Number key `1..=6` pressed this frame, as an index.
fn digit_pressed(ctx: &Ctx) -> Option<usize> {
    const KEYS: [KeyCode; 6] = [
        KeyCode::Key1,
        KeyCode::Key2,
        KeyCode::Key3,
        KeyCode::Key4,
        KeyCode::Key5,
        KeyCode::Key6,
    ];
    KEYS.iter().position(|k| ctx.input.key_pressed(*k))
}

impl Screen for StrategyScreen {
    fn name(&self) -> &'static str {
        "strategy"
    }

    fn canvas_size(&self) -> Option<Vec2> {
        Some(CANVAS)
    }

    fn ui_zoom(&self) -> u32 {
        UI_ZOOM
    }

    fn on_enter(&mut self, ctx: &mut Ctx, _how: Enter) {
        if let Some(game) = ctx.strategy.as_mut() {
            if let Some(city) = game.focus_request.take() {
                let level = self.map.camera.level().max(1);
                self.map.focus(&city, level);
                self.map.select(&city);
                self.keyboard = Keyboard::Map;
            }
            self.refresh_menu(game);
        }
    }

    fn update(&mut self, ctx: &mut Ctx) -> Transition {
        // The game is taken out of the context while the screen works on it, so that the
        // screen's parts can have both (`ctx` for input and sounds, the game to change).
        let Some(mut game) = ctx.strategy.take() else {
            return Transition::Flow(Flow::Title);
        };
        let transition = self.update_game(ctx, &mut game);
        ctx.strategy = Some(game);
        transition
    }

    fn draw(&self, ctx: &Ctx) {
        let Some(game) = ctx.strategy.as_ref() else {
            return;
        };
        let gfx = &ctx.gfx;
        fill_rect(gfx.screen(), theme::BACKGROUND);
        let marked = self
            .flow
            .as_ref()
            .map(|f| f.marked(game))
            .unwrap_or_default();
        ctx.zoomed_draw(1, |ctx| {
            self.map.draw(ctx, &game.world, &game.state, &marked);
        });
        self.draw_top_bar(ctx, game);

        if let Some(flow) = &self.flow {
            flow.draw(ctx, game);
        } else {
            let panel = panel_rect();
            let menu_rect = self.menu.rect();
            let caption_h = 16.0;
            let info = Rect::new(
                panel.x + 4.0,
                panel.y + 4.0,
                panel.w - 8.0,
                menu_rect.y - caption_h - 4.0 - (panel.y + 4.0),
            );
            self.draw_city_panel(ctx, game, info);
            let caption = self.category.map_or("명령", Category::label);
            gfx.text(
                caption,
                menu_rect.x + 4.0,
                menu_rect.y - caption_h + 1.0,
                TextStyle::main(theme::TEXT_ACCENT).shadow(theme::TEXT_SHADOW),
            );
            self.menu.draw(ctx);
        }

        let hint = match (&self.flow, self.keyboard) {
            (Some(_), _) => "↑↓: 고르기 · ←→: 값 조절 · Enter: 결정 · Esc: 이전 단계",
            (None, Keyboard::Map) => "방향키: 도시 이동 · Enter: 명령 · 1~6: 명령 바로가기 · 휠/+/-: 확대 · 드래그: 지도 이동",
            (None, Keyboard::Menu) => "↑↓: 고르기 · Enter: 결정 · Esc: 지도로",
        };
        let v = map_viewport();
        let z = UI_ZOOM as f32;
        gfx.text(
            hint,
            6.0,
            v.bottom() / z - 15.0,
            TextStyle::small(theme::TEXT_DIM).shadow(Color::new(0.0, 0.0, 0.0, 0.9)),
        );

        if let Some((dialog, _)) = &self.confirm {
            fill_rect(gfx.screen(), Color::new(0.0, 0.0, 0.0, 0.35));
            dialog.draw(ctx);
        }
    }
}

impl StrategyScreen {
    fn update_game(&mut self, ctx: &mut Ctx, game: &mut StrategyGame) -> Transition {
        let world = game.world.clone();

        if let Some((dialog, what)) = self.confirm.as_mut() {
            let what = *what;
            match dialog.update(ctx) {
                ConfirmEvent::Yes => {
                    self.confirm = None;
                    return self.confirmed(ctx, game, what);
                }
                ConfirmEvent::No => self.confirm = None,
                ConfirmEvent::None => {}
            }
            return Transition::None;
        }
        self.refresh_menu(game);

        let map_keys = self.keyboard == Keyboard::Map && self.flow.is_none();
        let map = &mut self.map;
        let event = ctx.zoomed(1, |ctx| map.update(ctx, &world, map_keys));

        if let Some(flow) = self.flow.as_mut() {
            if let MapEvent::Selected(city) | MapEvent::Activated(city) = &event {
                flow.choose_city(ctx, game, city);
            }
            match flow.update(ctx, game) {
                FlowEvent::None => {
                    let shown = flow.shown_city().clone();
                    if self.map.selected() != Some(&shown) {
                        self.map.select(&shown);
                    }
                }
                FlowEvent::Give(cmd) => {
                    let city = flow.city().clone();
                    self.flow = None;
                    self.give(ctx, game, cmd);
                    self.map.select(&city);
                }
                FlowEvent::Close => {
                    let city = flow.city().clone();
                    self.flow = None;
                    self.map.select(&city);
                }
            }
            return Transition::None;
        }

        if let MapEvent::Activated(_) = event {
            if self.own_city(game).is_some() {
                self.keyboard = Keyboard::Menu;
                ctx.sfx(sfx::CONFIRM);
                return Transition::None;
            }
        }
        if let Some(i) = digit_pressed(ctx) {
            self.open(ctx, game, Category::ALL[i]);
            return Transition::None;
        }

        if self.keyboard == Keyboard::Map {
            let tapped_menu = ctx
                .input
                .tap()
                .is_some_and(|p| self.menu.rect().contains(p));
            if tapped_menu {
                self.keyboard = Keyboard::Menu;
                self.menu.active = true;
            } else {
                if ctx.input.confirm_key() || ctx.input.cancel() {
                    self.keyboard = Keyboard::Menu;
                    ctx.sfx(sfx::CONFIRM);
                }
                return Transition::None;
            }
        }

        match self.menu.update(ctx) {
            MenuEvent::Selected(i) => match self.category {
                None => {
                    self.open(ctx, game, Category::ALL[i]);
                    Transition::None
                }
                Some(c) => self.act(ctx, game, c.actions()[i]),
            },
            MenuEvent::Cancelled => {
                match self.category.take() {
                    Some(c) => {
                        let back = Category::ALL.iter().position(|x| *x == c).unwrap_or(0);
                        self.menu.set_cursor(back);
                    }
                    None => self.keyboard = Keyboard::Map,
                }
                Transition::None
            }
            _ => Transition::None,
        }
    }
}
