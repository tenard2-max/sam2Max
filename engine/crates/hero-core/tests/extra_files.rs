//! Extra files (`extra_files` in `pack.toml`): read with the pack, from every layer, and kept
//! as written for the game modes that use them.

mod common;

use common::*;
use hero_core::pack::{FileSource, Pack, PackChain};

fn with_extra(files: &mut Files, manifest: &str, path: &str, text: &str) {
    edit(
        files,
        manifest,
        "dramas = [",
        &format!("extra_files = [\"{path}\"]\ndramas = ["),
    );
    let dir = manifest.trim_end_matches("pack.toml");
    files.insert(format!("{dir}{path}"), text.into());
}

#[test]
fn extra_files_of_every_layer_are_kept_by_source_path() {
    let mut files: Files = fixture_files()
        .into_iter()
        .map(|(k, v)| (format!("../mini/{k}"), v))
        .collect();
    files.extend(fixture_files_at("mini_ext", ""));
    with_extra(
        &mut files,
        "../mini/pack.toml",
        "strategy/balance.toml",
        "\u{feff}gold = 1\n",
    );
    with_extra(
        &mut files,
        "pack.toml",
        "strategy/cities.toml",
        "[[city]]\n",
    );

    let pack = load(&files);
    assert_eq!(pack.extra.len(), 2, "{:?}", pack.extra.keys());
    assert_eq!(pack.extra["strategy/cities.toml"], "[[city]]\n");
    // The byte order mark is dropped, as for the pack's own files.
    assert_eq!(pack.extra["../mini/strategy/balance.toml"], "gold = 1\n");
    // Readers look files up through the map as through the pack directory.
    let parent = &pack.layers[1];
    assert_eq!(
        pack.extra
            .read_text(&parent.file("strategy/balance.toml"))
            .unwrap(),
        "gold = 1\n"
    );

    // The web build fetches what the chain lists.
    let chain = PackChain::read(&files).unwrap();
    let listed: Vec<String> = chain
        .text_files()
        .unwrap()
        .iter()
        .map(|f| f.source_path())
        .collect();
    for path in ["strategy/cities.toml", "../mini/strategy/balance.toml"] {
        assert!(listed.contains(&path.to_string()), "{path}: {listed:?}");
    }
    let unknown = Pack::unknown_fields(&files).unwrap();
    assert!(unknown.is_empty(), "{}", format_issues(&unknown));
}

#[test]
fn a_listed_extra_file_must_exist() {
    let mut files = fixture_files();
    with_extra(&mut files, "pack.toml", "strategy/cities.toml", "");
    files.remove("strategy/cities.toml");
    let e = load_err(&files).to_string();
    assert!(e.contains("strategy/cities.toml"), "{e}");
}

#[test]
fn a_pack_without_extra_files_has_none() {
    assert!(load_fixture().extra.is_empty());
}
