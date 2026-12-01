//! A five-city test world with the shipped balance:
//!
//! ```text
//! a(wei) — b — c — d(shu)
//!              |
//!              e
//! ```

use crate::world::{OfficerInfo, World};
use crate::StrategyError;
use hero_core::abilities::Abilities;

pub const BALANCE: &str = include_str!("../../../../packs/sam2ex_core/strategy/balance.toml");

pub const CITIES: &str = r#"
map_size = [100, 100]

[[city]]
id = "a"
name = "낙양"
country = "중국"
region = "중원"
grade = "large"
population = 50
farming = 600
commerce = 880
defense = 700
pos = [10, 10]
neighbors = ["b"]

[[city]]
id = "b"
name = "허창"
country = "중국"
region = "중원"
grade = "small"
population = 5
farming = 300
commerce = 300
defense = 200
pos = [30, 10]
neighbors = ["a", "c"]

[[city]]
id = "c"
name = "완"
country = "중국"
region = "형주"
grade = "medium"
population = 20
farming = 400
commerce = 400
defense = 400
pos = [50, 10]
neighbors = ["b", "d", "e"]

[[city]]
id = "d"
name = "성도"
country = "중국"
region = "익주"
grade = "medium"
population = 20
farming = 500
commerce = 400
defense = 500
pos = [70, 10]
neighbors = ["c"]

[[city]]
id = "e"
name = "양양"
country = "중국"
region = "형주"
grade = "small"
population = 5
farming = 300
commerce = 300
defense = 200
pos = [50, 30]
neighbors = ["c"]
"#;

pub const SCENARIO: &str = r##"
id = "test"
title = "테스트"
world = 1

[[faction]]
id = "wei"
name = "위"
leader = "cao"
color = "#c0392b"

[[faction]]
id = "shu"
name = "촉"
leader = "liu"
color = "#27ae60"

[[garrison]]
city = "a"
faction = "wei"
officers = ["cao", "xun"]

[[garrison]]
city = "d"
faction = "shu"
officers = ["liu", "guan"]
"##;

fn officer(id: &str, v: [i32; 7]) -> OfficerInfo {
    OfficerInfo {
        id: id.into(),
        name: id.into(),
        abilities: Abilities {
            force: v[0],
            intel: v[1],
            politics: v[2],
            charm: v[3],
            magic: v[4],
            science: v[5],
            stamina: v[6],
        },
    }
}

pub fn officers() -> Vec<OfficerInfo> {
    vec![
        officer("cao", [780, 920, 950, 860, 600, 720, 700]),
        officer("xun", [300, 950, 900, 700, 500, 800, 400]),
        officer("liu", [650, 760, 900, 960, 450, 500, 620]),
        officer("guan", [970, 750, 600, 900, 400, 400, 900]),
        officer("free1", [800, 600, 500, 600, 300, 300, 700]),
        officer("free2", [400, 800, 800, 500, 600, 700, 500]),
    ]
}

pub fn world_from(cities: &str, scenario: &str) -> Result<World, StrategyError> {
    World::from_files(
        ("cities.toml", cities),
        ("scenario.toml", scenario),
        ("balance.toml", BALANCE),
        officers(),
    )
}

pub fn world() -> World {
    world_from(CITIES, SCENARIO).expect("the test world is consistent")
}
