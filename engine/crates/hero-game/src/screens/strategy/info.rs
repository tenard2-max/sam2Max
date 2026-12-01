//! The info lists over the strategy screen (정보: 무장 목록, 도시 목록, 세력 정보), one sortable
//! table overlay ([`TableScreen`]) filled by [`officers`], [`cities`] or [`factions`].
//!
//! Up/down move the cursor; left/right sort by another column (numbers high to low, names in
//! order), a tap on a heading sorts by it and a second tap turns the order around; Tab (or a tap
//! on a tab) switches the view (아군 / 전체 / 재야). Enter, or tapping the chosen row again,
//! shows the row's city on the map.

use crate::app::{Ctx, Screen, Transition};
use crate::audio::sfx;
use crate::gfx::{fill_rect, Align, FontId, TextStyle};
use crate::input::Dir;
use crate::strategy::StrategyGame;
use crate::ui::theme;
use crate::ui::window::{draw_divider, draw_highlight, draw_small_arrow, draw_window};
use macroquad::prelude::*;
use sam2ex_strategy::data::{Grade, PEOPLE_PER_UNIT};
use sam2ex_strategy::state::Status;
use sam2ex_strategy::{text, Id};
use std::cmp::Ordering;

const ROW: f32 = 16.0;
const WINDOW_W: f32 = 920.0;
const WINDOW_H: f32 = 500.0;
const TAB_W: f32 = 90.0;
/// Top of the heading row inside the window.
const HEAD_TOP: f32 = 34.0;

/// How a column sorts.
#[derive(Debug, Clone, PartialEq, PartialOrd)]
pub enum Key {
    Num(i64),
    Text(String),
}

impl Key {
    fn cmp(&self, other: &Key) -> Ordering {
        match (self, other) {
            (Key::Num(a), Key::Num(b)) => a.cmp(b),
            (Key::Text(a), Key::Text(b)) => a.cmp(b),
            (Key::Num(_), Key::Text(_)) => Ordering::Less,
            (Key::Text(_), Key::Num(_)) => Ordering::Greater,
        }
    }
}

#[derive(Debug, Clone)]
pub struct Column {
    pub title: &'static str,
    pub width: f32,
    /// Numbers: right-aligned, sorted high to low first.
    pub numeric: bool,
}

fn text_col(title: &'static str, width: f32) -> Column {
    Column {
        title,
        width,
        numeric: false,
    }
}

fn num_col(title: &'static str, width: f32) -> Column {
    Column {
        title,
        width,
        numeric: true,
    }
}

#[derive(Debug, Clone)]
pub struct Row {
    pub cells: Vec<String>,
    pub keys: Vec<Key>,
    /// The city Enter shows.
    pub city: Option<Id>,
    /// The player's own (drawn in the name colour).
    pub own: bool,
}

impl Row {
    fn new(city: Option<Id>, own: bool) -> Row {
        Row {
            cells: Vec::new(),
            keys: Vec::new(),
            city,
            own,
        }
    }

    fn text(mut self, s: impl Into<String>) -> Row {
        let s = s.into();
        self.keys.push(Key::Text(s.clone()));
        self.cells.push(s);
        self
    }

    fn num(mut self, n: i64) -> Row {
        self.cells.push(text::number(n));
        self.keys.push(Key::Num(n));
        self
    }

    /// A cell shown as `shown`, sorted by `key`.
    fn cell(mut self, shown: impl Into<String>, key: Key) -> Row {
        self.cells.push(shown.into());
        self.keys.push(key);
        self
    }
}

/// A tab of the table.
#[derive(Debug, Clone)]
pub struct View {
    pub name: &'static str,
    pub rows: Vec<Row>,
}

/// Row indices of `rows` sorted by column `column` (ties keep their order).
pub fn sort_order(rows: &[Row], column: usize, descending: bool) -> Vec<usize> {
    let mut order: Vec<usize> = (0..rows.len()).collect();
    order.sort_by(|&a, &b| {
        let (ka, kb) = (rows[a].keys.get(column), rows[b].keys.get(column));
        let ord = match (ka, kb) {
            (Some(x), Some(y)) => x.cmp(y),
            _ => Ordering::Equal,
        };
        if descending {
            ord.reverse()
        } else {
            ord
        }
    });
    order
}

/// 무장 목록: the player's officers, everyone's, and the free ones.
pub fn officers(game: &StrategyGame) -> (Vec<Column>, Vec<View>) {
    let columns = vec![
        text_col("이름", 92.0),
        text_col("소속", 64.0),
        text_col("위치", 72.0),
        num_col("무력", 46.0),
        num_col("지력", 46.0),
        num_col("정치", 46.0),
        num_col("매력", 46.0),
        num_col("법술", 46.0),
        num_col("과학", 46.0),
        num_col("체력", 46.0),
        num_col("충성", 46.0),
        text_col("상태", 90.0),
    ];
    let world = &game.world;
    let state = game.plan.projected();
    let player = game.player();
    let row = |id: &Id| -> Row {
        let o = &state.officers[id];
        let a = world.abilities(id);
        let faction = o
            .faction
            .as_deref()
            .map_or("재야", |f| text::faction_name(state, f));
        let place = o.city.as_deref().map_or("—", |c| text::city_name(world, c));
        let status = match &o.status {
            Status::Injured { turns } => format!("부상 {turns}턴"),
            Status::Captive { holder } => format!("포로 ({})", text::faction_name(state, holder)),
            Status::Active if game.plan.is_busy(id) => "명령".to_string(),
            Status::Active if o.acted => "행동 완료".to_string(),
            Status::Active => String::new(),
        };
        let own = o.serves(player);
        let loyalty = if o.faction.is_some() {
            text::number(i64::from(o.loyalty))
        } else {
            "—".to_string()
        };
        Row::new(o.city.clone(), own)
            .text(text::officer_name(world, id))
            .text(faction)
            .text(place)
            .num(i64::from(a.force))
            .num(i64::from(a.intel))
            .num(i64::from(a.politics))
            .num(i64::from(a.charm))
            .num(i64::from(a.magic))
            .num(i64::from(a.science))
            .num(i64::from(a.stamina))
            .cell(loyalty, Key::Num(i64::from(o.loyalty)))
            .text(status)
    };
    let pick = |keep: &dyn Fn(&sam2ex_strategy::state::OfficerState) -> bool| -> Vec<Row> {
        state
            .officers
            .iter()
            .filter(|(_, o)| keep(o))
            .map(|(id, _)| row(id))
            .collect()
    };
    let views = vec![
        View {
            name: "아군",
            rows: pick(&|o| o.serves(player)),
        },
        View {
            name: "전체",
            rows: pick(&|o| o.faction.is_some() || o.is_captive()),
        },
        View {
            name: "재야",
            rows: pick(&|o| o.is_free()),
        },
    ];
    (columns, views)
}

/// 도시 목록: the player's cities and every city.
pub fn cities(game: &StrategyGame) -> (Vec<Column>, Vec<View>) {
    let columns = vec![
        text_col("도시", 80.0),
        text_col("소속", 64.0),
        text_col("등급", 52.0),
        text_col("지역", 80.0),
        num_col("인구(만)", 62.0),
        num_col("농업", 48.0),
        num_col("상업", 48.0),
        num_col("방어", 48.0),
        num_col("치안", 44.0),
        num_col("민심", 44.0),
        num_col("병력", 64.0),
        num_col("무장", 44.0),
    ];
    let world = &game.world;
    let state = &game.state;
    let player = game.player();
    let row = |id: &Id| -> Option<Row> {
        let def = world.city(id)?;
        let c = state.cities.get(id)?;
        let owner = c
            .owner
            .as_deref()
            .map_or("공백지", |o| text::faction_name(state, o));
        let (grade, rank) = match def.grade {
            Grade::Large => ("대도시", 3),
            Grade::Medium => ("중도시", 2),
            Grade::Small => ("소도시", 1),
        };
        let officers = c
            .owner
            .as_deref()
            .map_or(0, |o| state.officers_in(o, id).count());
        Some(
            Row::new(Some(id.clone()), c.owner.as_deref() == Some(player))
                .text(&def.name)
                .text(owner)
                .cell(grade, Key::Num(rank))
                .text(&def.region)
                .num(c.population / PEOPLE_PER_UNIT)
                .num(i64::from(c.farming))
                .num(i64::from(c.commerce))
                .num(i64::from(c.defense))
                .num(i64::from(c.order))
                .num(i64::from(c.support))
                .num(i64::from(c.troops))
                .num(officers as i64),
        )
    };
    let all: Vec<Row> = state.cities.keys().filter_map(row).collect();
    let own: Vec<Row> = all.iter().filter(|r| r.own).cloned().collect();
    (
        columns,
        vec![
            View {
                name: "아군",
                rows: own,
            },
            View {
                name: "전체",
                rows: all,
            },
        ],
    )
}

/// 세력 정보: every faction still standing, then the fallen ones.
pub fn factions(game: &StrategyGame) -> (Vec<Column>, Vec<View>) {
    let columns = vec![
        text_col("세력", 80.0),
        text_col("군주", 92.0),
        text_col("거점", 80.0),
        num_col("도시", 48.0),
        num_col("무장", 48.0),
        num_col("병력", 80.0),
        num_col("금", 70.0),
        num_col("군량", 80.0),
        num_col("기술", 48.0),
        text_col("상태", 60.0),
    ];
    let world = &game.world;
    let state = &game.state;
    let player = game.player();
    let rows = state
        .factions
        .iter()
        .map(|(id, f)| {
            let home = state
                .officers
                .get(&f.leader)
                .and_then(|o| o.city.clone())
                .filter(|c| state.cities[c].owner.as_deref() == Some(id.as_str()))
                .or_else(|| state.cities_of(id).next().cloned());
            let officers = state.officers.values().filter(|o| o.serves(id)).count();
            Row::new(home.clone(), id == player)
                .text(&f.name)
                .text(text::officer_name(world, &f.leader))
                .text(home.as_deref().map_or("—", |c| text::city_name(world, c)))
                .num(state.cities_of(id).count() as i64)
                .num(officers as i64)
                .num(state.troops_of(id))
                .num(f.gold)
                .num(f.food)
                .num(f.techs.len() as i64)
                .cell(
                    if f.alive { "" } else { "멸망" },
                    Key::Num(i64::from(f.alive)),
                )
        })
        .collect();
    (
        columns,
        vec![View {
            name: "세력", rows
        }],
    )
}

/// A sortable table of rows in views.
pub struct TableScreen {
    title: &'static str,
    columns: Vec<Column>,
    views: Vec<View>,
    view: usize,
    sort: usize,
    descending: bool,
    /// Sorted row indices of the current view.
    order: Vec<usize>,
    cursor: usize,
    scroll: usize,
    drag_accum: f32,
}

impl TableScreen {
    pub fn new(title: &'static str, (columns, views): (Vec<Column>, Vec<View>)) -> TableScreen {
        let mut table = TableScreen {
            title,
            columns,
            views,
            view: 0,
            sort: 0,
            descending: false,
            order: Vec::new(),
            cursor: 0,
            scroll: 0,
            drag_accum: 0.0,
        };
        table.resort();
        table
    }

    fn rows(&self) -> &[Row] {
        self.views.get(self.view).map_or(&[], |v| &v.rows)
    }

    fn resort(&mut self) {
        self.order = sort_order(self.rows(), self.sort, self.descending);
        self.scroll = 0;
        self.cursor = 0;
    }

    /// Sort by `column` in its natural order (numbers high to low).
    fn sort_by(&mut self, column: usize) {
        self.sort = column;
        self.descending = self.columns[column].numeric;
        self.resort();
    }

    fn rect(ctx: &Ctx) -> Rect {
        let size = ctx.gfx.size();
        Rect::new(
            ((size.x - WINDOW_W) / 2.0).round(),
            ((size.y - WINDOW_H) / 2.0).round(),
            WINDOW_W,
            WINDOW_H,
        )
    }

    fn visible_rows(r: Rect) -> usize {
        ((r.h - HEAD_TOP - ROW - 30.0) / ROW).floor().max(1.0) as usize
    }

    fn tabs(&self, r: Rect) -> Vec<Rect> {
        let n = self.views.len();
        (0..n)
            .map(|i| {
                let x = r.right() - 10.0 - (n - i) as f32 * (TAB_W + 6.0) + 6.0;
                Rect::new(x, r.y + 6.0, TAB_W, 18.0)
            })
            .collect()
    }

    /// Left edges of the columns.
    fn column_xs(&self, r: Rect) -> Vec<f32> {
        let mut x = r.x + 14.0;
        self.columns
            .iter()
            .map(|c| {
                let here = x;
                x += c.width + 8.0;
                here
            })
            .collect()
    }

    fn row_rect(&self, r: Rect, index: usize) -> Option<Rect> {
        let visible = Self::visible_rows(r);
        (index >= self.scroll && index < self.scroll + visible).then(|| {
            let y = r.y + HEAD_TOP + ROW + 4.0 + (index - self.scroll) as f32 * ROW;
            Rect::new(r.x + 6.0, y, r.w - 12.0, ROW)
        })
    }

    fn move_cursor(&mut self, by: i32, visible: usize) {
        if self.order.is_empty() {
            return;
        }
        let last = self.order.len() as i32 - 1;
        self.cursor = (self.cursor as i32 + by).clamp(0, last) as usize;
        if self.cursor < self.scroll {
            self.scroll = self.cursor;
        } else if self.cursor >= self.scroll + visible {
            self.scroll = self.cursor + 1 - visible;
        }
    }

    fn scroll_by(&mut self, by: i32, visible: usize) {
        let max = self.order.len().saturating_sub(visible) as i32;
        self.scroll = (self.scroll as i32 + by).clamp(0, max) as usize;
        let end = (self.scroll + visible).min(self.order.len());
        self.cursor = self.cursor.clamp(self.scroll, end.saturating_sub(1));
    }

    /// Show the chosen row's city on the map, if it has one.
    fn activate(&mut self, ctx: &mut Ctx) -> Transition {
        let city = self
            .order
            .get(self.cursor)
            .and_then(|&i| self.rows()[i].city.clone());
        match city {
            Some(city) => {
                if let Some(game) = ctx.strategy.as_mut() {
                    game.focus_request = Some(city);
                }
                ctx.sfx(sfx::CONFIRM);
                Transition::Pop
            }
            None => {
                ctx.sfx(sfx::ERROR);
                Transition::None
            }
        }
    }
}

impl Screen for TableScreen {
    fn name(&self) -> &'static str {
        "strategy_table"
    }

    fn is_overlay(&self) -> bool {
        true
    }

    fn update(&mut self, ctx: &mut Ctx) -> Transition {
        let r = Self::rect(ctx);
        let visible = Self::visible_rows(r);
        if let Some(p) = ctx.input.tap() {
            if let Some(i) = self.tabs(r).iter().position(|t| t.contains(p)) {
                if i != self.view {
                    self.view = i;
                    self.resort();
                    ctx.sfx(sfx::CURSOR);
                }
                return Transition::None;
            }
            let head_y = r.y + HEAD_TOP;
            if p.y >= head_y && p.y < head_y + ROW {
                let xs = self.column_xs(r);
                if let Some(c) = (0..self.columns.len()).rev().find(|&c| p.x >= xs[c] - 4.0) {
                    if c == self.sort {
                        self.descending = !self.descending;
                        self.resort();
                    } else {
                        self.sort_by(c);
                    }
                    ctx.sfx(sfx::CURSOR);
                }
                return Transition::None;
            }
            if let Some(i) = (self.scroll..self.order.len())
                .find(|&i| self.row_rect(r, i).is_some_and(|rr| rr.contains(p)))
            {
                if i == self.cursor {
                    return self.activate(ctx);
                }
                self.cursor = i;
                ctx.sfx(sfx::CURSOR);
                return Transition::None;
            }
            if !r.contains(p) {
                ctx.sfx(sfx::CANCEL);
                return Transition::Pop;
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
            Some(Dir::Up) => self.move_cursor(-1, visible),
            Some(Dir::Down) => self.move_cursor(1, visible),
            Some(d @ (Dir::Left | Dir::Right)) => {
                let n = self.columns.len();
                let next = if d == Dir::Left {
                    (self.sort + n - 1) % n
                } else {
                    (self.sort + 1) % n
                };
                self.sort_by(next);
                ctx.sfx(sfx::CURSOR);
            }
            None => {}
        }
        if ctx.input.key_pressed(KeyCode::PageDown) {
            self.move_cursor(visible as i32, visible);
        }
        if ctx.input.key_pressed(KeyCode::PageUp) {
            self.move_cursor(-(visible as i32), visible);
        }
        if ctx.input.key_pressed(KeyCode::Tab) && self.views.len() > 1 {
            self.view = (self.view + 1) % self.views.len();
            self.resort();
            ctx.sfx(sfx::CURSOR);
        }
        if ctx.input.confirm_key() {
            return self.activate(ctx);
        }
        if ctx.input.cancel() {
            ctx.sfx(sfx::CANCEL);
            return Transition::Pop;
        }
        Transition::None
    }

    fn draw(&self, ctx: &Ctx) {
        let gfx = &ctx.gfx;
        fill_rect(gfx.screen(), Color::new(0.0, 0.0, 0.0, 0.45));
        let r = Self::rect(ctx);
        draw_window(r);
        let shadow = theme::TEXT_SHADOW;
        gfx.text(
            self.title,
            r.x + 10.0,
            r.y + 8.0,
            TextStyle::main(theme::TEXT_ACCENT).shadow(shadow),
        );
        gfx.text(
            &format!("{}개", self.order.len()),
            r.x + 14.0 + gfx.text_width(self.title, FontId::Main, 1),
            r.y + 8.0,
            TextStyle::main(theme::TEXT_DIM).shadow(shadow),
        );
        if self.views.len() > 1 {
            for (i, tab) in self.tabs(r).iter().enumerate() {
                let active = i == self.view;
                fill_rect(
                    *tab,
                    if active {
                        theme::CURSOR_BOTTOM
                    } else {
                        theme::CURSOR_IDLE
                    },
                );
                gfx.text_aligned(
                    self.views[i].name,
                    tab.x,
                    tab.y + 1.0,
                    tab.w,
                    Align::Center,
                    TextStyle::main(if active { theme::TEXT } else { theme::TEXT_DIM })
                        .shadow(shadow),
                );
            }
        }
        draw_divider(r.x + 4.0, r.y + 28.0, r.w - 8.0);

        // Headings, the sorted one marked.
        let xs = self.column_xs(r);
        let head_y = r.y + HEAD_TOP;
        for (c, col) in self.columns.iter().enumerate() {
            let sorted = c == self.sort;
            let mark = match (sorted, self.descending) {
                (true, true) => "▼",
                (true, false) => "▲",
                _ => "",
            };
            let title = format!("{}{mark}", col.title);
            let style = TextStyle::main(if sorted {
                theme::TEXT_ACCENT
            } else {
                theme::TEXT_DIM
            })
            .shadow(shadow);
            let align = if col.numeric {
                Align::Right
            } else {
                Align::Left
            };
            gfx.text_aligned(&title, xs[c], head_y, col.width, align, style);
        }
        draw_divider(r.x + 4.0, head_y + ROW + 1.0, r.w - 8.0);

        let rows = self.rows();
        if self.order.is_empty() {
            gfx.text(
                "표시할 항목이 없습니다.",
                r.x + 14.0,
                head_y + ROW + 6.0,
                TextStyle::main(theme::TEXT_DIM).shadow(shadow),
            );
        }
        for (index, &i) in self.order.iter().enumerate() {
            let Some(rr) = self.row_rect(r, index) else {
                continue;
            };
            if index == self.cursor {
                draw_highlight(rr, true, ctx.time);
            }
            let row = &rows[i];
            let color = if row.own {
                theme::TEXT_NAME
            } else {
                theme::TEXT
            };
            for (c, col) in self.columns.iter().enumerate() {
                let Some(cell) = row.cells.get(c) else {
                    continue;
                };
                let cell = gfx.elide(cell, FontId::Main, 1, col.width);
                let align = if col.numeric {
                    Align::Right
                } else {
                    Align::Left
                };
                let style =
                    TextStyle::main(if c == 0 { color } else { theme::TEXT }).shadow(shadow);
                gfx.text_aligned(&cell, xs[c], rr.y, col.width, align, style);
            }
        }
        let visible = Self::visible_rows(r);
        let cx = r.x + r.w / 2.0;
        if self.scroll > 0 {
            draw_small_arrow(cx, head_y + ROW + 4.0, false, theme::TEXT_ACCENT);
        }
        if self.scroll + visible < self.order.len() {
            draw_small_arrow(cx, r.bottom() - 26.0, true, theme::TEXT_ACCENT);
        }
        gfx.text(
            "↑↓: 고르기 · ←→: 정렬 기준 · 제목 클릭: 정렬/뒤집기 · Tab: 보기 전환 · Enter: 지도에서 보기 · Esc: 닫기",
            r.x + 10.0,
            r.bottom() - 18.0,
            TextStyle::small(theme::TEXT_DIM).shadow(shadow),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::strategy::testkit::game;

    #[test]
    fn rows_sort_by_numbers_and_names_keeping_ties_in_order() {
        let rows = vec![
            Row::new(None, false).text("나").num(5),
            Row::new(None, false).text("가").num(9),
            Row::new(None, false).text("다").num(5),
        ];
        assert_eq!(sort_order(&rows, 0, false), vec![1, 0, 2]);
        assert_eq!(sort_order(&rows, 1, true), vec![1, 0, 2]);
        assert_eq!(sort_order(&rows, 1, false), vec![0, 2, 1]);
    }

    #[test]
    fn officer_views_split_own_everyone_and_free() {
        let g = game();
        let (columns, views) = officers(&g);
        let names: Vec<&str> = views.iter().map(|v| v.name).collect();
        assert_eq!(names, ["아군", "전체", "재야"]);
        let count = |v: usize| views[v].rows.len();
        assert_eq!((count(0), count(1), count(2)), (1, 2, 1));
        assert!(views[0].rows.iter().all(|r| r.own));
        assert!(views[2].rows[0].city.is_none());
        for view in &views {
            for row in &view.rows {
                assert_eq!(row.cells.len(), columns.len());
                assert_eq!(row.keys.len(), columns.len());
            }
        }
    }

    #[test]
    fn city_and_faction_tables_have_a_cell_per_column() {
        let g = game();
        for (columns, views) in [cities(&g), factions(&g)] {
            for row in views.iter().flat_map(|v| &v.rows) {
                assert_eq!(row.cells.len(), columns.len());
                assert_eq!(row.keys.len(), columns.len());
                assert!(row.city.is_some());
            }
        }
        let (_, views) = cities(&g);
        assert_eq!((views[0].rows.len(), views[1].rows.len()), (1, 2));
    }
}
