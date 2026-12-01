//! The strategy map: a camera over the world's city positions, drawn in full detail (canvas
//! zoom 1) inside a viewport of the strategy screen.
//!
//! * **Camera** ([`MapCamera`]): [`ZOOM_LEVELS`] steps relative to the scale that fits the whole
//!   map in the viewport; dragging, the screen edges and the arrow keys' selection pan it, the
//!   wheel and `+`/`-`/PageUp/PageDown zoom it (at the pointer for the wheel). The map stays
//!   inside the viewport: an axis smaller than the viewport is centred.
//! * **Drawing**: a soft tint of the owner's colour around every city (territories), the roads
//!   between neighbours, city markers sized by grade (large cities are squares) and names. Names
//!   are placed by priority (the selection, then large, medium and small cities) and left out
//!   where they would overlap one already placed; the lowest zoom shows only large cities.
//! * **Selection**: a tap picks the nearest city within reach; the arrow keys step to the city
//!   in that direction, neighbours on the road first.

use crate::app::Ctx;
use crate::gfx::{fill_rect, stroke_rect, TextStyle};
use crate::input::Dir;
use crate::ui::theme;
use macroquad::prelude::*;
use sam2ex_strategy::data::Grade;
use sam2ex_strategy::state::GameState;
use sam2ex_strategy::{Id, World};
use std::collections::BTreeMap;

/// Zoom steps as multiples of the scale that fits the whole map.
pub const ZOOM_LEVELS: [f32; 4] = [1.0, 1.75, 3.0, 5.0];
/// How far from a city (canvas pixels) a tap still picks it.
pub const PICK_RADIUS: f32 = 22.0;
/// Canvas pixels at the canvas border where the pointer pans the map.
const EDGE: f32 = 6.0;
/// Edge and keyboard panning speed, canvas pixels per second.
const PAN_SPEED: f32 = 900.0;

/// Where the map is looked at from. Pure geometry, unit tested.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MapCamera {
    map_size: Vec2,
    viewport: Rect,
    /// Map position at the viewport centre.
    center: Vec2,
    level: usize,
}

impl MapCamera {
    /// The whole map, centred in `viewport`.
    pub fn new(map_size: Vec2, viewport: Rect) -> MapCamera {
        MapCamera {
            map_size,
            viewport,
            center: map_size / 2.0,
            level: 0,
        }
    }

    pub fn viewport(&self) -> Rect {
        self.viewport
    }

    pub fn set_viewport(&mut self, viewport: Rect) {
        self.viewport = viewport;
        self.clamp();
    }

    pub fn level(&self) -> usize {
        self.level
    }

    /// The scale at which the whole map fits the viewport.
    fn fit(&self) -> f32 {
        (self.viewport.w / self.map_size.x)
            .min(self.viewport.h / self.map_size.y)
            .max(0.01)
    }

    /// Canvas pixels per map unit.
    pub fn scale(&self) -> f32 {
        self.fit() * ZOOM_LEVELS[self.level]
    }

    pub fn to_screen(&self, map: Vec2) -> Vec2 {
        self.viewport.center() + (map - self.center) * self.scale()
    }

    pub fn to_map(&self, screen: Vec2) -> Vec2 {
        self.center + (screen - self.viewport.center()) / self.scale()
    }

    /// Move the view by `delta` canvas pixels (a drag moves the map with the pointer).
    pub fn pan(&mut self, delta: Vec2) {
        self.center -= delta / self.scale();
        self.clamp();
    }

    /// Zoom to `level`, keeping the map point under `anchor` (canvas pixels) in place.
    pub fn zoom_to(&mut self, level: usize, anchor: Vec2) {
        let level = level.min(ZOOM_LEVELS.len() - 1);
        let before = self.to_map(anchor);
        self.level = level;
        self.center += before - self.to_map(anchor);
        self.clamp();
    }

    /// Zoom one step in (`+1`) or out (`-1`) around `anchor`.
    pub fn zoom_by(&mut self, step: i32, anchor: Vec2) {
        let level = (self.level as i32 + step).clamp(0, ZOOM_LEVELS.len() as i32 - 1);
        self.zoom_to(level as usize, anchor);
    }

    /// Pan just enough that `map` is at least `margin` canvas pixels inside the viewport.
    pub fn ensure_visible(&mut self, map: Vec2, margin: f32) {
        let p = self.to_screen(map);
        let v = self.viewport;
        let margin = margin.min(v.w / 2.0).min(v.h / 2.0);
        let mut shift = Vec2::ZERO;
        if p.x < v.x + margin {
            shift.x = v.x + margin - p.x;
        } else if p.x > v.right() - margin {
            shift.x = v.right() - margin - p.x;
        }
        if p.y < v.y + margin {
            shift.y = v.y + margin - p.y;
        } else if p.y > v.bottom() - margin {
            shift.y = v.bottom() - margin - p.y;
        }
        self.pan(shift);
    }

    /// Keep the map covering the viewport; an axis that fits is centred.
    fn clamp(&mut self) {
        let half = vec2(self.viewport.w, self.viewport.h) / 2.0 / self.scale();
        for axis in 0..2 {
            let size = self.map_size[axis];
            self.center[axis] = if half[axis] * 2.0 >= size {
                size / 2.0
            } else {
                self.center[axis].clamp(half[axis], size - half[axis])
            };
        }
    }
}

/// Index of the point nearest to `at` within `radius`.
pub fn pick(points: &[Vec2], at: Vec2, radius: f32) -> Option<usize> {
    points
        .iter()
        .enumerate()
        .map(|(i, p)| (i, p.distance(at)))
        .filter(|&(_, d)| d <= radius)
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .map(|(i, _)| i)
}

/// The candidate best reached from `from` by going in `dir`: within 60° of the direction,
/// nearest first with a penalty for straying from it.
pub fn step_towards(from: Vec2, candidates: &[Vec2], dir: Dir) -> Option<usize> {
    let (dx, dy) = dir.delta();
    let want = vec2(dx as f32, dy as f32);
    candidates
        .iter()
        .enumerate()
        .filter_map(|(i, &p)| {
            let d = p - from;
            let len = d.length();
            if len < 0.001 {
                return None;
            }
            let cos = d.dot(want) / len;
            (cos >= 0.5).then_some((i, len * (2.0 - cos)))
        })
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .map(|(i, _)| i)
}

/// Which of the label rectangles to draw, in the given priority order (highest first): each is
/// kept unless it overlaps one already kept.
pub fn place_labels(rects: &[Rect]) -> Vec<bool> {
    let mut kept: Vec<Rect> = Vec::new();
    rects
        .iter()
        .map(|r| {
            let free = !kept.iter().any(|k| k.overlaps(r));
            if free {
                kept.push(*r);
            }
            free
        })
        .collect()
}

/// `#rrggbb` as a colour (grey when it is not one).
pub fn parse_color(hex: &str) -> Color {
    hex.strip_prefix('#')
        .filter(|h| h.len() == 6)
        .and_then(|h| u32::from_str_radix(h, 16).ok())
        .map_or(Color::from_hex(0x8a8f9c), Color::from_hex)
}

/// Colour of cities no faction holds.
const NEUTRAL: Color = Color::new(0.54, 0.56, 0.61, 1.0);
const SEA: Color = Color::new(0.03, 0.07, 0.13, 1.0);

/// A city as the map draws it.
struct MapCity {
    id: Id,
    pos: Vec2,
    grade: Grade,
}

/// What the map did with this frame's input.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MapEvent {
    None,
    /// The selection moved to this city (tap or arrow key).
    Selected(Id),
    /// The selected city was tapped again.
    Activated(Id),
}

pub struct StrategyMap {
    pub camera: MapCamera,
    cities: Vec<MapCity>,
    index: BTreeMap<Id, usize>,
    roads: Vec<(usize, usize)>,
    selected: Option<usize>,
}

impl StrategyMap {
    pub fn new(world: &World, viewport: Rect) -> StrategyMap {
        let cities: Vec<MapCity> = world
            .cities
            .values()
            .map(|c| MapCity {
                id: c.id.clone(),
                pos: vec2(c.pos[0] as f32, c.pos[1] as f32),
                grade: c.grade,
            })
            .collect();
        let index: BTreeMap<Id, usize> = cities
            .iter()
            .enumerate()
            .map(|(i, c)| (c.id.clone(), i))
            .collect();
        let mut roads = Vec::new();
        for (i, c) in cities.iter().enumerate() {
            for n in world.neighbors(&c.id) {
                if let Some(&j) = index.get(n) {
                    if i < j {
                        roads.push((i, j));
                    }
                }
            }
        }
        let size = vec2(world.map_size[0] as f32, world.map_size[1] as f32);
        StrategyMap {
            camera: MapCamera::new(size, viewport),
            cities,
            index,
            roads,
            selected: None,
        }
    }

    pub fn selected(&self) -> Option<&Id> {
        self.selected.map(|i| &self.cities[i].id)
    }

    /// Select `city` and bring it into view.
    pub fn select(&mut self, city: &str) {
        if let Some(&i) = self.index.get(city) {
            self.selected = Some(i);
            self.camera.ensure_visible(self.cities[i].pos, 80.0);
        }
    }

    /// Centre the view on `city` at zoom `level`.
    pub fn focus(&mut self, city: &str, level: usize) {
        if let Some(&i) = self.index.get(city) {
            let anchor = self.camera.viewport().center();
            self.camera.zoom_to(level, anchor);
            let offset =
                self.camera.viewport().center() - self.camera.to_screen(self.cities[i].pos);
            self.camera.pan(offset);
        }
    }

    fn screen_points(&self) -> Vec<Vec2> {
        self.cities
            .iter()
            .map(|c| self.camera.to_screen(c.pos))
            .collect()
    }

    /// Handle the map's input; call at canvas zoom 1 ([`Ctx::zoomed`]). `keys` is false while a
    /// window over the map has the keyboard.
    pub fn update(&mut self, ctx: &mut Ctx, world: &World, keys: bool) -> MapEvent {
        let viewport = self.camera.viewport();
        let input = &ctx.input;
        let pointer = input.pointer().filter(|p| viewport.contains(*p));

        if let Some(drag) = input.drag().filter(|d| viewport.contains(d.origin)) {
            self.camera.pan(drag.delta);
            return MapEvent::None;
        }
        if let Some(p) = pointer {
            let wheel = input.wheel();
            if wheel != 0 {
                self.camera.zoom_by(-wheel, p);
            }
        }
        if keys {
            let center = viewport.center();
            if input.key_pressed(KeyCode::Equal)
                || input.key_pressed(KeyCode::KpAdd)
                || input.key_pressed(KeyCode::PageUp)
            {
                self.camera.zoom_by(1, center);
            }
            if input.key_pressed(KeyCode::Minus)
                || input.key_pressed(KeyCode::KpSubtract)
                || input.key_pressed(KeyCode::PageDown)
            {
                self.camera.zoom_by(-1, center);
            }
        }
        // The canvas border pans (mouse players reaching for the edge of the screen).
        if let Some(p) = input.pointer() {
            let canvas = ctx.gfx.size();
            let mut dir = Vec2::ZERO;
            if p.x < EDGE {
                dir.x = 1.0;
            } else if p.x > canvas.x - EDGE {
                dir.x = -1.0;
            }
            if p.y < EDGE {
                dir.y = 1.0;
            } else if p.y > canvas.y - EDGE {
                dir.y = -1.0;
            }
            if dir != Vec2::ZERO {
                self.camera.pan(dir * PAN_SPEED * ctx.dt);
            }
        }

        if let Some(tap) = input.tap().filter(|t| viewport.contains(*t)) {
            let points = self.screen_points();
            if let Some(i) = pick(&points, tap, PICK_RADIUS) {
                let id = self.cities[i].id.clone();
                if self.selected == Some(i) {
                    return MapEvent::Activated(id);
                }
                self.selected = Some(i);
                ctx.sfx(crate::audio::sfx::CURSOR);
                return MapEvent::Selected(id);
            }
        }
        if !keys {
            return MapEvent::None;
        }
        if let Some(dir) = input.nav() {
            let Some(from) = self.selected else {
                // Nothing selected yet: start at the city nearest the view's centre.
                let points = self.screen_points();
                if let Some(i) = pick(&points, viewport.center(), f32::INFINITY) {
                    self.select(&self.cities[i].id.clone());
                    return MapEvent::Selected(self.cities[i].id.clone());
                }
                return MapEvent::None;
            };
            let here = self.cities[from].pos;
            let neighbors: Vec<usize> = world
                .neighbors(&self.cities[from].id)
                .filter_map(|n| self.index.get(n).copied())
                .collect();
            let near: Vec<Vec2> = neighbors.iter().map(|&i| self.cities[i].pos).collect();
            let next = step_towards(here, &near, dir)
                .map(|k| neighbors[k])
                .or_else(|| {
                    let all: Vec<Vec2> = self.cities.iter().map(|c| c.pos).collect();
                    step_towards(here, &all, dir)
                });
            if let Some(i) = next {
                let id = self.cities[i].id.clone();
                self.select(&id);
                ctx.sfx(crate::audio::sfx::CURSOR);
                return MapEvent::Selected(id);
            }
        }
        MapEvent::None
    }

    /// Draw the map into its viewport; call at canvas zoom 1 ([`Ctx::zoomed_draw`]).
    /// `marked` cities get a ring (targets the player can choose).
    pub fn draw(&self, ctx: &Ctx, world: &World, state: &GameState, marked: &[Id]) {
        let gfx = &ctx.gfx;
        let v = self.camera.viewport();
        fill_rect(v, SEA);
        let scale = self.camera.scale();
        let colors: BTreeMap<&str, Color> = state
            .factions
            .iter()
            .map(|(id, f)| (id.as_str(), parse_color(&f.color)))
            .collect();
        let owner_color = |c: &MapCity| {
            state.cities[&c.id]
                .owner
                .as_deref()
                .and_then(|o| colors.get(o).copied())
        };
        let points = self.screen_points();
        let visible = |p: Vec2, pad: f32| {
            p.x > v.x - pad && p.x < v.right() + pad && p.y > v.y - pad && p.y < v.bottom() + pad
        };

        // Territories: an opaque disc of the sea tinted with the owner's colour around every
        // city (opaque, so overlapping discs do not add up), unclaimed land below claimed.
        let reach = (world.map_size[0] as f32 * world.map_size[1] as f32
            / self.cities.len().max(1) as f32)
            .sqrt()
            * 0.75
            * scale;
        let tint = |k: Color, amount: f32| {
            let mix = |a: f32, b: f32| a + (b - a) * amount;
            Color::new(mix(SEA.r, k.r), mix(SEA.g, k.g), mix(SEA.b, k.b), 1.0)
        };
        for claimed in [false, true] {
            for (c, &p) in self.cities.iter().zip(&points) {
                let owner = owner_color(c);
                if owner.is_some() != claimed || !visible(p, reach) {
                    continue;
                }
                let color = owner.map_or(tint(NEUTRAL, 0.12), |k| tint(k, 0.3));
                draw_circle(p.x, p.y, reach, color);
            }
        }

        // Roads: brighter inside one faction's land.
        let width = (scale * 0.9).clamp(1.0, 3.0);
        for &(a, b) in &self.roads {
            let (pa, pb) = (points[a], points[b]);
            if !visible(pa, 0.0) && !visible(pb, 0.0) {
                continue;
            }
            let (ca, cb) = (owner_color(&self.cities[a]), owner_color(&self.cities[b]));
            let color = match (ca, cb) {
                (Some(x), Some(y)) if x == y => x.with_alpha(0.65),
                _ => Color::new(1.0, 1.0, 1.0, 0.22),
            };
            draw_line(pa.x, pa.y, pb.x, pb.y, width, color);
        }

        // City markers.
        let grow = (self.camera.level() as f32 * 0.5 + 1.0).min(2.5);
        let player = state.player.as_deref();
        let selected = self.selected;
        for (i, (c, &p)) in self.cities.iter().zip(&points).enumerate() {
            if !visible(p, 16.0) {
                continue;
            }
            let base = match c.grade {
                Grade::Large => 6.0,
                Grade::Medium => 4.5,
                Grade::Small => 3.5,
            } * grow;
            let fill = owner_color(c).unwrap_or(NEUTRAL);
            let owner = state.cities[&c.id].owner.as_deref();
            let outline = if owner.is_some() && owner == player {
                theme::TEXT_ACCENT
            } else {
                Color::new(0.0, 0.0, 0.0, 0.85)
            };
            if c.grade == Grade::Large {
                let r = Rect::new(p.x - base, p.y - base, base * 2.0, base * 2.0);
                fill_rect(r, fill);
                stroke_rect(r, outline);
            } else {
                draw_circle(p.x, p.y, base + 1.0, outline);
                draw_circle(p.x, p.y, base, fill);
            }
            if marked.contains(&c.id) {
                let pulse = 3.0 + ((ctx.time * 5.0).sin() as f32 + 1.0) * 2.0;
                draw_circle_lines(p.x, p.y, base + pulse + 2.0, 2.0, theme::TEXT_GOOD);
            }
            if selected == Some(i) {
                let pulse = ((ctx.time * 4.0).sin() as f32 + 1.0) * 1.5;
                draw_circle_lines(p.x, p.y, base + 6.0 + pulse, 2.0, theme::CURSOR_ARROW);
            }
        }

        // Names, by priority, without overlaps.
        let style = TextStyle::main(theme::TEXT).shadow(Color::new(0.0, 0.0, 0.0, 0.9));
        let lh = gfx.line_height(style.font, 1);
        let shown_grade = match self.camera.level() {
            0 => Grade::Large,
            1 => Grade::Medium,
            _ => Grade::Small,
        };
        let mut order: Vec<usize> = (0..self.cities.len())
            .filter(|&i| {
                visible(points[i], 0.0)
                    && (self.cities[i].grade <= shown_grade
                        || selected == Some(i)
                        || marked.contains(&self.cities[i].id))
            })
            .collect();
        order.sort_by_key(|&i| {
            let first = selected != Some(i) && !marked.contains(&self.cities[i].id);
            (first, self.cities[i].grade, i)
        });
        let labels: Vec<(usize, Rect, String)> = order
            .into_iter()
            .map(|i| {
                let name = world
                    .city(&self.cities[i].id)
                    .map_or(self.cities[i].id.clone(), |c| c.name.clone());
                let w = gfx.text_width(&name, style.font, 1);
                let p = points[i];
                let rect = Rect::new((p.x - w / 2.0).round(), p.y + 7.0 * grow, w, lh);
                (i, rect, name)
            })
            .collect();
        let rects: Vec<Rect> = labels.iter().map(|l| l.1).collect();
        for ((i, rect, name), keep) in labels.iter().zip(place_labels(&rects)) {
            if !keep {
                continue;
            }
            let color = if selected == Some(*i) {
                theme::CURSOR_ARROW
            } else if state.cities[&self.cities[*i].id].owner.as_deref() == player
                && player.is_some()
            {
                theme::TEXT_NAME
            } else {
                theme::TEXT
            };
            gfx.text(name, rect.x, rect.y, style.color(color));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn camera() -> MapCamera {
        MapCamera::new(vec2(2000.0, 1000.0), Rect::new(0.0, 100.0, 1000.0, 600.0))
    }

    #[test]
    fn the_first_level_shows_the_whole_map_centred() {
        let cam = camera();
        assert_eq!(cam.scale(), 0.5);
        assert_eq!(cam.to_screen(vec2(0.0, 0.0)), vec2(0.0, 150.0));
        assert_eq!(cam.to_screen(vec2(2000.0, 1000.0)), vec2(1000.0, 650.0));
        // Panning does nothing while the map fits.
        let mut moved = cam;
        moved.pan(vec2(300.0, 300.0));
        assert_eq!(moved, cam);
    }

    #[test]
    fn zooming_keeps_the_point_under_the_anchor() {
        let mut cam = camera();
        let anchor = vec2(700.0, 400.0);
        let under = cam.to_map(anchor);
        cam.zoom_by(1, anchor);
        assert_eq!(cam.level(), 1);
        assert!((cam.to_map(anchor) - under).length() < 0.01);
        cam.zoom_by(10, anchor);
        assert_eq!(cam.level(), ZOOM_LEVELS.len() - 1);
        cam.zoom_by(-10, anchor);
        assert_eq!(cam.level(), 0);
    }

    #[test]
    fn the_map_never_leaves_the_viewport() {
        let mut cam = camera();
        cam.zoom_to(2, cam.viewport().center());
        cam.pan(vec2(100_000.0, 100_000.0));
        // Dragged right/down as far as it goes: the map's top-left corner is at the viewport's.
        let corner = cam.to_screen(Vec2::ZERO);
        assert!(
            (corner - cam.viewport().point()).length() < 0.01,
            "{corner}"
        );
        cam.pan(vec2(-100_000.0, -100_000.0));
        let far = cam.to_screen(vec2(2000.0, 1000.0));
        let v = cam.viewport();
        assert!((far - vec2(v.right(), v.bottom())).length() < 0.01, "{far}");
    }

    #[test]
    fn ensure_visible_pans_a_point_into_the_viewport() {
        let mut cam = camera();
        cam.zoom_to(3, cam.viewport().center());
        let target = vec2(1900.0, 950.0);
        cam.ensure_visible(target, 50.0);
        let p = cam.to_screen(target);
        let v = cam.viewport();
        assert!(p.x <= v.right() - 49.9 && p.y <= v.bottom() - 49.9, "{p}");
    }

    #[test]
    fn picking_takes_the_nearest_point_in_reach() {
        let points = [vec2(0.0, 0.0), vec2(10.0, 0.0), vec2(100.0, 0.0)];
        assert_eq!(pick(&points, vec2(6.0, 0.0), 20.0), Some(1));
        assert_eq!(pick(&points, vec2(60.0, 0.0), 20.0), None);
        assert_eq!(pick(&[], vec2(0.0, 0.0), 20.0), None);
    }

    #[test]
    fn arrows_step_to_the_city_in_that_direction() {
        let from = vec2(0.0, 0.0);
        let candidates = [
            vec2(10.0, 0.0),  // right
            vec2(0.0, -10.0), // up
            vec2(-30.0, 2.0), // left, far
            vec2(8.0, 7.0),   // down-right
        ];
        assert_eq!(step_towards(from, &candidates, Dir::Right), Some(0));
        assert_eq!(step_towards(from, &candidates, Dir::Up), Some(1));
        assert_eq!(step_towards(from, &candidates, Dir::Left), Some(2));
        assert_eq!(step_towards(from, &candidates, Dir::Down), Some(3));
        assert_eq!(step_towards(from, &[vec2(10.0, 0.0)], Dir::Left), None);
    }

    #[test]
    fn labels_that_overlap_a_placed_one_are_left_out() {
        let rects = [
            Rect::new(0.0, 0.0, 40.0, 16.0),
            Rect::new(30.0, 5.0, 40.0, 16.0),
            Rect::new(50.0, 30.0, 40.0, 16.0),
        ];
        assert_eq!(place_labels(&rects), vec![true, false, true]);
    }

    #[test]
    fn faction_colours_parse() {
        assert_eq!(parse_color("#c0392b"), Color::from_hex(0xc0392b));
        assert_eq!(parse_color("red"), Color::from_hex(0x8a8f9c));
    }
}
