//! The turn's overlays over the strategy screen: the commands given so far
//! ([`OrderListScreen`], 명령 목록: review and cancel) and what happened in the turn just played
//! ([`TurnReportScreen`], 턴 보고: the player's news or everyone's).

use crate::app::{Ctx, Screen, Transition};
use crate::audio::sfx;
use crate::gfx::{fill_rect, Align, FontId, TextStyle};
use crate::input::Dir;
use crate::strategy::StrategyGame;
use crate::ui::dialog::{ConfirmDialog, ConfirmEvent};
use crate::ui::menu::{Menu, MenuEvent, MenuItem};
use crate::ui::theme;
use crate::ui::window::{draw_divider, draw_small_arrow, draw_window};
use macroquad::prelude::*;
use sam2ex_strategy::state::GameState;
use sam2ex_strategy::text;
use sam2ex_strategy::turn::TurnReport;
use sam2ex_strategy::World;

const ROW: f32 = 16.0;

fn dim_background(ctx: &Ctx) {
    fill_rect(ctx.gfx.screen(), Color::new(0.0, 0.0, 0.0, 0.45));
}

/// A window of `w` × `h` in the middle of the canvas.
fn centred(ctx: &Ctx, w: f32, h: f32) -> Rect {
    let size = ctx.gfx.size();
    Rect::new(
        ((size.x - w) / 2.0).round(),
        ((size.y - h) / 2.0).round(),
        w,
        h,
    )
}

fn footer(ctx: &Ctx, r: Rect, hint: &str) {
    ctx.gfx.text(
        hint,
        r.x + 10.0,
        r.bottom() - 18.0,
        TextStyle::small(theme::TEXT_DIM).shadow(theme::TEXT_SHADOW),
    );
}

// --- 명령 목록 ---

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Pending {
    Remove(usize),
    Clear,
}

/// This turn's commands: choosing one cancels it (and the later ones that needed it).
pub struct OrderListScreen {
    menu: Menu,
    confirm: Option<(ConfirmDialog, Pending)>,
}

const ORDERS_W: f32 = 620.0;
const ORDERS_H: f32 = 420.0;

impl OrderListScreen {
    pub fn new() -> OrderListScreen {
        OrderListScreen {
            menu: Menu::new(Vec::new()),
            confirm: None,
        }
    }

    fn rect(ctx: &Ctx) -> Rect {
        centred(ctx, ORDERS_W, ORDERS_H)
    }

    fn rebuild(&mut self, ctx: &Ctx, game: &StrategyGame) {
        let r = Self::rect(ctx);
        let gfx = &ctx.gfx;
        let world = &game.world;
        let width = r.w - 12.0;
        let mut items: Vec<MenuItem> = game
            .plan
            .commands()
            .iter()
            .enumerate()
            .map(|(i, cmd)| {
                let cost = cmd.cost(world);
                let detail = (cost > 0).then(|| format!("금 {}", text::number(cost)));
                let room = width - 60.0 - detail.as_deref().map_or(0.0, |_| 90.0);
                let label = gfx.elide(&text::describe_command(world, cmd), FontId::Main, 1, room);
                let item = MenuItem::new(label).tag(format!("{}.", i + 1));
                match detail {
                    Some(d) => item.detail(d),
                    None => item,
                }
            })
            .collect();
        if !items.is_empty() {
            items.push(MenuItem::new("모두 취소"));
        }
        let cursor = self.menu.cursor();
        let visible = ((r.h - 40.0 - 40.0) / theme::ROW_HEIGHT).floor() as usize;
        let mut menu = Menu::new(items)
            .at(r.x + 6.0, r.y + 36.0, width)
            .rows(visible.max(1));
        menu.framed = false;
        menu.tag_width = 24.0;
        menu.set_cursor(cursor);
        self.menu = menu;
    }

    fn apply(&mut self, ctx: &mut Ctx, game: &mut StrategyGame, what: Pending) {
        let world = game.world.clone();
        match what {
            Pending::Clear => {
                let n = game.plan.commands().len();
                game.plan.clear();
                ctx.toast(format!("명령 {n}건을 모두 취소했습니다."));
            }
            Pending::Remove(i) => {
                if let Some(removed) = game.plan.remove(&world, i) {
                    ctx.toast(format!(
                        "취소: {}",
                        text::describe_command(&world, &removed.command)
                    ));
                    for (cmd, why) in &removed.dropped {
                        ctx.toast(format!(
                            "함께 취소됨: {} ({})",
                            text::describe_command(&world, cmd),
                            text::describe_error(&world, why)
                        ));
                    }
                }
            }
        }
        self.rebuild(ctx, game);
    }

    fn update_game(&mut self, ctx: &mut Ctx, game: &mut StrategyGame) -> Transition {
        if let Some((dialog, what)) = self.confirm.as_mut() {
            let what = *what;
            match dialog.update(ctx) {
                ConfirmEvent::Yes => {
                    self.confirm = None;
                    self.apply(ctx, game, what);
                }
                ConfirmEvent::No => self.confirm = None,
                ConfirmEvent::None => {}
            }
            return Transition::None;
        }
        let n = game.plan.commands().len();
        match self.menu.update(ctx) {
            MenuEvent::Selected(i) if i < n => {
                let cmd = text::describe_command(&game.world, &game.plan.commands()[i]);
                let dialog = ConfirmDialog::new(&ctx.gfx, &format!("이 명령을 취소할까요? {cmd}"));
                self.confirm = Some((dialog, Pending::Remove(i)));
                Transition::None
            }
            MenuEvent::Selected(_) => {
                let dialog =
                    ConfirmDialog::new(&ctx.gfx, &format!("명령 {n}건을 모두 취소할까요?"))
                        .default_no();
                self.confirm = Some((dialog, Pending::Clear));
                Transition::None
            }
            MenuEvent::Cancelled => Transition::Pop,
            _ => Transition::None,
        }
    }
}

impl Default for OrderListScreen {
    fn default() -> Self {
        OrderListScreen::new()
    }
}

impl Screen for OrderListScreen {
    fn name(&self) -> &'static str {
        "strategy_orders"
    }

    fn is_overlay(&self) -> bool {
        true
    }

    fn on_enter(&mut self, ctx: &mut Ctx, _how: crate::app::Enter) {
        if let Some(game) = ctx.strategy.take() {
            self.rebuild(ctx, &game);
            ctx.strategy = Some(game);
        }
    }

    fn update(&mut self, ctx: &mut Ctx) -> Transition {
        let Some(mut game) = ctx.strategy.take() else {
            return Transition::Pop;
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
        dim_background(ctx);
        let r = Self::rect(ctx);
        draw_window(r);
        let shadow = theme::TEXT_SHADOW;
        gfx.text(
            "명령 목록",
            r.x + 10.0,
            r.y + 8.0,
            TextStyle::main(theme::TEXT_ACCENT).shadow(shadow),
        );
        let n = game.plan.commands().len();
        gfx.text_aligned(
            &format!(
                "명령 {n}건 · 사용할 금 {} · 남는 금 {}",
                text::number(game.plan.gold_spent()),
                text::number(game.plan.gold_left())
            ),
            r.x,
            r.y + 8.0,
            r.w - 10.0,
            Align::Right,
            TextStyle::main(theme::TEXT).shadow(shadow),
        );
        draw_divider(r.x + 4.0, r.y + 28.0, r.w - 8.0);
        if n == 0 {
            gfx.text(
                "이번 턴에 내린 명령이 없습니다.",
                r.x + 18.0,
                r.y + 40.0,
                TextStyle::main(theme::TEXT_DIM).shadow(shadow),
            );
        }
        self.menu.draw(ctx);
        footer(
            ctx,
            r,
            "Enter: 명령 취소 · Esc: 닫기 · 취소하면 그 명령에 기대던 뒤 명령도 함께 취소됩니다",
        );
        if let Some((dialog, _)) = &self.confirm {
            dim_background(ctx);
            dialog.draw(ctx);
        }
    }
}

// --- 턴 보고 ---

/// A line of the turn report.
#[derive(Debug, Clone, PartialEq)]
pub struct ReportLine {
    pub text: String,
    /// Concerns the player's faction (the 아군 관련 view).
    pub mine: bool,
}

/// The lines of `report` for `faction`, in the order things happened (`state`: after the turn).
pub fn report_lines(
    world: &World,
    state: &GameState,
    report: &TurnReport,
    faction: &str,
) -> Vec<ReportLine> {
    report
        .events
        .iter()
        .filter_map(|e| {
            let text = text::describe_event(world, state, e)?;
            Some(ReportLine {
                text,
                mine: text::event_concerns(state, e, faction),
            })
        })
        .collect()
}

/// Colour of a report line by its tag (`[전투] …`).
fn tag_color(line: &str) -> Color {
    let tag = line
        .strip_prefix('[')
        .and_then(|rest| rest.split_once(']'))
        .map_or("", |(tag, _)| tag);
    match tag {
        "전투" | "멸망" | "기근" | "이탈" => theme::TEXT_BAD,
        "등용" | "설득" | "기술" | "계승" => theme::TEXT_NAME,
        "취소" => theme::TEXT_DISABLED,
        "수입" | "회복" => theme::TEXT_GOOD,
        _ => theme::TEXT,
    }
}

/// What happened in the turn just played. Left/right (or tapping a tab) switches between the
/// player's news and everyone's.
pub struct TurnReportScreen {
    turn: u32,
    lines: Vec<ReportLine>,
    outcome: Option<String>,
    mine_only: bool,
    scroll: usize,
    drag_accum: f32,
}

const REPORT_W: f32 = 760.0;
const REPORT_H: f32 = 470.0;
const TAB_W: f32 = 110.0;
/// Top of the lines inside the window.
const LINES_TOP: f32 = 52.0;

impl TurnReportScreen {
    pub fn new(game: &StrategyGame) -> TurnReportScreen {
        let (turn, lines, outcome) = match &game.last_report {
            Some(report) => (
                report.turn,
                report_lines(&game.world, &game.state, report, game.player()),
                text::describe_outcome(&game.state, &report.outcome),
            ),
            None => (game.state.turn, Vec::new(), None),
        };
        TurnReportScreen {
            turn,
            lines,
            outcome,
            mine_only: true,
            scroll: 0,
            drag_accum: 0.0,
        }
    }

    fn shown(&self) -> Vec<&ReportLine> {
        self.lines
            .iter()
            .filter(|l| !self.mine_only || l.mine)
            .collect()
    }

    fn rect(ctx: &Ctx) -> Rect {
        centred(ctx, REPORT_W, REPORT_H)
    }

    fn lines_top(&self) -> f32 {
        LINES_TOP
            + if self.outcome.is_some() {
                ROW + 4.0
            } else {
                0.0
            }
    }

    fn visible_rows(&self, r: Rect) -> usize {
        ((r.h - self.lines_top() - 30.0) / ROW).floor().max(1.0) as usize
    }

    /// The 아군 관련 and 전체 tabs.
    fn tabs(r: Rect) -> [Rect; 2] {
        let y = r.y + 6.0;
        let right = Rect::new(r.right() - 10.0 - TAB_W, y, TAB_W, 18.0);
        let left = Rect::new(right.x - 6.0 - TAB_W, y, TAB_W, 18.0);
        [left, right]
    }

    fn scroll_by(&mut self, rows: i32, visible: usize) {
        let max = self.shown().len().saturating_sub(visible);
        self.scroll = (self.scroll as i32 + rows).clamp(0, max as i32) as usize;
    }

    fn set_filter(&mut self, ctx: &mut Ctx, mine_only: bool) {
        if self.mine_only != mine_only {
            self.mine_only = mine_only;
            self.scroll = 0;
            ctx.sfx(sfx::CURSOR);
        }
    }
}

impl Screen for TurnReportScreen {
    fn name(&self) -> &'static str {
        "strategy_report"
    }

    fn is_overlay(&self) -> bool {
        true
    }

    fn update(&mut self, ctx: &mut Ctx) -> Transition {
        let r = Self::rect(ctx);
        let visible = self.visible_rows(r);
        if let Some(p) = ctx.input.tap() {
            let [mine, all] = Self::tabs(r);
            if mine.contains(p) {
                self.set_filter(ctx, true);
                return Transition::None;
            }
            if all.contains(p) {
                self.set_filter(ctx, false);
                return Transition::None;
            }
        }
        if let Some(drag) = ctx.input.drag() {
            if r.contains(drag.origin) {
                self.drag_accum -= drag.delta.y;
                while self.drag_accum >= ROW {
                    self.drag_accum -= ROW;
                    self.scroll_by(1, visible);
                }
                while self.drag_accum <= -ROW {
                    self.drag_accum += ROW;
                    self.scroll_by(-1, visible);
                }
                return Transition::None;
            }
        } else {
            self.drag_accum = 0.0;
        }
        let wheel = ctx.input.wheel();
        if wheel != 0 {
            self.scroll_by(wheel.signum() * 3, visible);
        }
        match ctx.input.nav() {
            Some(Dir::Up) => self.scroll_by(-1, visible),
            Some(Dir::Down) => self.scroll_by(1, visible),
            Some(Dir::Left) => self.set_filter(ctx, true),
            Some(Dir::Right) => self.set_filter(ctx, false),
            None => {}
        }
        if ctx.input.key_pressed(KeyCode::Tab) {
            let mine_only = !self.mine_only;
            self.set_filter(ctx, mine_only);
        }
        if ctx.input.key_pressed(KeyCode::PageDown) {
            self.scroll_by(visible as i32, visible);
        }
        if ctx.input.key_pressed(KeyCode::PageUp) {
            self.scroll_by(-(visible as i32), visible);
        }
        let tapped_outside = ctx.input.tap().is_some_and(|p| !r.contains(p));
        if ctx.input.confirm_key() || ctx.input.cancel() || tapped_outside {
            ctx.sfx(sfx::CONFIRM);
            return Transition::Pop;
        }
        Transition::None
    }

    fn draw(&self, ctx: &Ctx) {
        let gfx = &ctx.gfx;
        dim_background(ctx);
        let r = Self::rect(ctx);
        draw_window(r);
        let shadow = theme::TEXT_SHADOW;
        gfx.text(
            &format!("제{}턴 보고", self.turn),
            r.x + 10.0,
            r.y + 8.0,
            TextStyle::main(theme::TEXT_ACCENT).shadow(shadow),
        );
        let mine_count = self.lines.iter().filter(|l| l.mine).count();
        let labels = [
            format!("아군 관련 {mine_count}"),
            format!("전체 {}", self.lines.len()),
        ];
        for (i, (tab, label)) in Self::tabs(r).iter().zip(&labels).enumerate() {
            let active = (i == 0) == self.mine_only;
            fill_rect(
                *tab,
                if active {
                    theme::CURSOR_BOTTOM
                } else {
                    theme::CURSOR_IDLE
                },
            );
            gfx.text_aligned(
                label,
                tab.x,
                tab.y + 1.0,
                tab.w,
                Align::Center,
                TextStyle::main(if active { theme::TEXT } else { theme::TEXT_DIM }).shadow(shadow),
            );
        }
        draw_divider(r.x + 4.0, r.y + 28.0, r.w - 8.0);
        if let Some(outcome) = &self.outcome {
            gfx.text(
                outcome,
                r.x + 12.0,
                r.y + LINES_TOP - 18.0,
                TextStyle::main(theme::TEXT_ACCENT).shadow(shadow),
            );
        }

        let shown = self.shown();
        let visible = self.visible_rows(r);
        let x = r.x + 12.0;
        let w = r.w - 24.0;
        let mut y = r.y + self.lines_top() - 16.0;
        if shown.is_empty() {
            let empty = if self.mine_only {
                "이번 턴에 아군 관련 소식이 없습니다."
            } else {
                "이번 턴에 일어난 일이 없습니다."
            };
            gfx.text(empty, x, y, TextStyle::main(theme::TEXT_DIM).shadow(shadow));
        }
        for line in shown.iter().skip(self.scroll).take(visible) {
            let text = gfx.elide(&line.text, FontId::Main, 1, w);
            gfx.text(
                &text,
                x,
                y,
                TextStyle::main(tag_color(&line.text)).shadow(shadow),
            );
            y += ROW;
        }
        let cx = r.x + r.w / 2.0;
        if self.scroll > 0 {
            draw_small_arrow(cx, r.y + self.lines_top() - 20.0, false, theme::TEXT_ACCENT);
        }
        if self.scroll + visible < shown.len() {
            draw_small_arrow(cx, r.bottom() - 24.0, true, theme::TEXT_ACCENT);
        }
        footer(
            ctx,
            r,
            "←→/Tab: 보기 전환 · ↑↓/PgUp/PgDn/휠: 넘기기 · Enter/Esc: 닫기",
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::strategy::testkit::game;
    use sam2ex_strategy::command::{Command, Focus};

    #[test]
    fn the_report_marks_the_players_news() {
        let mut g = game();
        let world = g.world.clone();
        g.plan
            .add(
                &world,
                Command::Develop {
                    officer: "cao".into(),
                    focus: Focus::Farming,
                },
            )
            .unwrap();
        g.end_turn();
        let report = g.last_report.as_ref().unwrap();
        let lines = report_lines(&g.world, &g.state, report, "wei");
        let develop = lines
            .iter()
            .find(|l| l.text.starts_with("[내정]"))
            .expect("the development is reported");
        assert!(develop.mine);
        // 촉's income is not the player's news.
        assert!(lines.iter().any(|l| !l.mine));
    }

    #[test]
    fn tags_colour_the_lines() {
        assert_eq!(tag_color("[전투] 위 → 허창"), theme::TEXT_BAD);
        assert_eq!(tag_color("[수입] 위: 금 +100"), theme::TEXT_GOOD);
        assert_eq!(tag_color("그냥 문장"), theme::TEXT);
    }
}
