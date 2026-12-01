//! Save files: the [`GameState`] as JSON with a format version and the pack it belongs to.
//!
//! [`write`] keeps the previous save as `<file>.bak` and replaces the file only once the new
//! one is fully written; [`read`] falls back to the backup when the file is damaged. A save of
//! another format version is refused, not converted.

use crate::state::GameState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const SAVE_FORMAT: u32 = 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SaveFile {
    pub format: u32,
    /// Id of the world pack the game was started from.
    pub pack: String,
    pub state: GameState,
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SaveError {
    #[error("{path}: {msg}")]
    Io { path: String, msg: String },
    #[error("{path}: damaged save ({msg})")]
    Damaged { path: String, msg: String },
    #[error("{path}: save format {found}, this version reads format {expected}")]
    Format {
        path: String,
        found: u32,
        expected: u32,
    },
}

#[derive(Debug, Clone, PartialEq)]
pub struct Loaded {
    pub save: SaveFile,
    /// The file was damaged and the backup was read instead.
    pub from_backup: bool,
}

pub fn backup_path(path: &Path) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".bak");
    PathBuf::from(name)
}

pub fn to_json(pack: &str, state: &GameState) -> String {
    let save = SaveFile {
        format: SAVE_FORMAT,
        pack: pack.to_string(),
        state: state.clone(),
    };
    serde_json::to_string_pretty(&save).expect("the state serialises")
}

/// Parse a save; `path` only names it in errors.
pub fn from_json(path: &str, text: &str) -> Result<SaveFile, SaveError> {
    let damaged = |e: serde_json::Error| SaveError::Damaged {
        path: path.to_string(),
        msg: e.to_string(),
    };
    let value: serde_json::Value = serde_json::from_str(text).map_err(damaged)?;
    let found = value
        .get("format")
        .and_then(|f| f.as_u64())
        .ok_or_else(|| SaveError::Damaged {
            path: path.to_string(),
            msg: "no format version".into(),
        })?;
    if found != SAVE_FORMAT as u64 {
        return Err(SaveError::Format {
            path: path.to_string(),
            found: found as u32,
            expected: SAVE_FORMAT,
        });
    }
    serde_json::from_value(value).map_err(damaged)
}

fn io_error(path: &Path, e: std::io::Error) -> SaveError {
    SaveError::Io {
        path: path.display().to_string(),
        msg: e.to_string(),
    }
}

pub fn write(path: &Path, pack: &str, state: &GameState) -> Result<(), SaveError> {
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        std::fs::create_dir_all(dir).map_err(|e| io_error(dir, e))?;
    }
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    std::fs::write(&tmp, to_json(pack, state)).map_err(|e| io_error(&tmp, e))?;
    if path.exists() {
        let backup = backup_path(path);
        std::fs::rename(path, &backup).map_err(|e| io_error(&backup, e))?;
    }
    std::fs::rename(&tmp, path).map_err(|e| io_error(path, e))
}

fn read_one(path: &Path) -> Result<SaveFile, SaveError> {
    let text = std::fs::read_to_string(path).map_err(|e| io_error(path, e))?;
    from_json(&path.display().to_string(), &text)
}

pub fn read(path: &Path) -> Result<Loaded, SaveError> {
    match read_one(path) {
        Ok(save) => Ok(Loaded {
            save,
            from_backup: false,
        }),
        Err(err @ SaveError::Format { .. }) => Err(err),
        Err(err) => match read_one(&backup_path(path)) {
            Ok(save) => Ok(Loaded {
                save,
                from_backup: true,
            }),
            Err(_) => Err(err),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testkit;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> TempDir {
            let dir =
                std::env::temp_dir().join(format!("sam2ex-save-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            TempDir(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn a_saved_game_loads_unchanged() {
        let world = testkit::world();
        let state = world.new_game(5, Some("wei")).unwrap();
        let dir = TempDir::new("roundtrip");
        let path = dir.0.join("slot1.json");
        write(&path, "sam2ex_test", &state).unwrap();
        let loaded = read(&path).unwrap();
        assert!(!loaded.from_backup);
        assert_eq!(loaded.save.state, state);
        assert_eq!(loaded.save.pack, "sam2ex_test");
    }

    #[test]
    fn a_damaged_save_falls_back_to_the_previous_one() {
        let world = testkit::world();
        let first = world.new_game(5, None).unwrap();
        let mut second = first.clone();
        second.turn = 2;
        let dir = TempDir::new("backup");
        let path = dir.0.join("slot1.json");
        write(&path, "p", &first).unwrap();
        write(&path, "p", &second).unwrap();
        std::fs::write(&path, "{ not json").unwrap();
        let loaded = read(&path).unwrap();
        assert!(loaded.from_backup);
        assert_eq!(loaded.save.state, first);
    }

    #[test]
    fn another_format_version_is_refused() {
        let world = testkit::world();
        let json = to_json("p", &world.new_game(1, None).unwrap())
            .replace("\"format\": 1", "\"format\": 99");
        assert!(matches!(
            from_json("slot", &json),
            Err(SaveError::Format {
                found: 99,
                expected: SAVE_FORMAT,
                ..
            })
        ));
    }
}
