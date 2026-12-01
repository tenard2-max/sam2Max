#!/usr/bin/env python3
"""Headless Sam2Ex data/spec integrity checker. Does not modify project source."""
from __future__ import annotations
import hashlib, importlib.util, json, sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path("/workspace/vmtest/sam")
OUT = Path("/workspace/vmtest/out_sam/checks")
ASSETS = ROOT / "assets/resources/data"
SPEC = ROOT / "개발요건서"
findings: list[dict] = []

def add(sev, code, title, detail):
    findings.append({"sev": sev, "code": code, "title": title, "detail": detail})
    print(f"[{sev}] {code}: {title}")
    if detail:
        print("   ", detail[:400].replace("\n", " | "))

def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()

def loadj(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))

def world_of_general(raw, rules):
    for rule in rules["generalWorldPriority"]:
        v = raw.get(rule["field"])
        if isinstance(v, str) and v:
            return rule["world"]
    return rules["defaultGeneralWorld"]

# --- official validate as-is already logged ---

# --- run validator against assets and 개발요건서 by monkeypatch ---
def run_validator(base_generals, base_cities, scenario_paths, label):
    src = (ROOT / "tools/validate_data.py").read_text(encoding="utf-8")
    # exec in isolated namespace after injecting paths
    ns = {"__name__": "not_main", "__file__": str(ROOT / "tools/validate_data.py")}
    exec(compile(src, str(ROOT / "tools/validate_data.py"), "exec"), ns)
    report = ns["Report"]()
    # override path constants conceptually: call validators directly
    gdata = ns["load_json"](base_generals, report)
    cdata = ns["load_json"](base_cities, report)
    gmap, cmap = {}, {}
    if gdata is not None:
        gmap = ns["validate_generals"](gdata, report)
    if cdata is not None:
        cmap = ns["validate_cities"](cdata, report)
    for p in scenario_paths:
        data = ns["load_json"](p, report)
        if data is None:
            continue
        ns["validate_scenario"](p, data, gmap, cmap, report)
    return {
        "label": label,
        "errors": list(report.errors),
        "warnings": list(report.warnings),
        "n_err": len(report.errors),
        "n_warn": len(report.warnings),
        "generals": len(gmap),
        "cities": len(cmap),
    }

asset_scens = sorted((ASSETS / "scenarios").glob("scenario_world*_default.json"))
spec_scens = sorted(SPEC.glob("scenario_world*_default.json"))
root_scens = list(ROOT.glob("scenario_world*_default.json"))

val_assets = run_validator(
    ASSETS / "generals_all_3000.json",
    ASSETS / "cities_all.json",
    asset_scens,
    "assets/resources/data",
)
val_spec = run_validator(
    SPEC / "generals_all_3000.json",
    SPEC / "cities_all.json",
    spec_scens,
    "개발요건서",
)
print("VAL assets", val_assets["n_err"], val_assets["n_warn"], "g", val_assets["generals"], "c", val_assets["cities"])
print("VAL spec", val_spec["n_err"], val_spec["n_warn"], "g", val_spec["generals"], "c", val_spec["cities"])
for w in val_assets["warnings"][:40]:
    print("  WARN assets:", w)
for e in val_assets["errors"][:20]:
    print("  ERR assets:", e)
for w in val_spec["warnings"][:40]:
    print("  WARN spec:", w)
for e in val_spec["errors"][:20]:
    print("  ERR spec:", e)

if val_assets["n_err"]:
    add("P1", "VAL-ASSETS", "런타임 데이터 검증 오류", "\n".join(val_assets["errors"][:30]))
else:
    add("OK", "VAL-ASSETS", "assets 기준 validate_data 0 오류", f"warnings={val_assets['n_warn']} generals={val_assets['generals']} cities={val_assets['cities']}")

if val_spec["n_err"]:
    add("P2", "VAL-SPEC", "개발요건서 데이터 검증 오류", "\n".join(val_spec["errors"][:30]))
else:
    add("OK", "VAL-SPEC", "개발요건서 기준 validate 0 오류(시나리오는 파일 있는 것만)", f"warnings={val_spec['n_warn']} scenarios={[p.name for p in spec_scens]}")

# missing world2 in 개발요건서
if not (SPEC / "scenario_world2_default.json").exists():
    add("P2", "SPEC-W2-MISSING", "개발요건서에 scenario_world2_default.json 없음",
        "세계1·3 기본 시나리오는 개발요건서에 있으나 세계2만 저장소 루트와 assets/resources/data/scenarios/에만 존재한다.")

# hash compare
pairs = [
    ("generals_all_3000.json", ASSETS / "generals_all_3000.json", SPEC / "generals_all_3000.json"),
    ("cities_all.json", ASSETS / "cities_all.json", SPEC / "cities_all.json"),
    ("scenario_world1_default.json", ASSETS / "scenarios/scenario_world1_default.json", SPEC / "scenario_world1_default.json"),
    ("scenario_world3_default.json", ASSETS / "scenarios/scenario_world3_default.json", SPEC / "scenario_world3_default.json"),
]
hash_report = []
for name, a, b in pairs:
    if a.exists() and b.exists():
        sa, sb = sha(a), sha(b)
        same = sa == sb
        hash_report.append({"name": name, "same": same, "assets": sa, "spec": sb, "asize": a.stat().st_size, "ssize": b.stat().st_size})
        if not same:
            add("P2", "HASH-DIFF", f"{name} assets vs 개발요건서 불일치", f"assets={sa[:16]} spec={sb[:16]} sizes {a.stat().st_size}/{b.stat().st_size}")
    else:
        hash_report.append({"name": name, "same": False, "missing": [str(p) for p in (a,b) if not p.exists()]})

w2a, w2r = ASSETS / "scenarios/scenario_world2_default.json", ROOT / "scenario_world2_default.json"
hash_report.append({"name": "scenario_world2_default.json root vs assets", "same": sha(w2a)==sha(w2r), "assets": sha(w2a), "root": sha(w2r)})

# world assignment counts
rules = loadj(ASSETS / "world_rules.json")
gens = loadj(ASSETS / "generals_all_3000.json")
cities = loadj(ASSETS / "cities_all.json")
grows = gens["generals"] if isinstance(gens, dict) else gens
crows = cities["cities"] if isinstance(cities, dict) else cities
wc = Counter(world_of_general(g, rules) for g in grows)
expected = {1:590, 2:100, 3:2210, 4:100}
print("world generals", dict(wc), "total", len(grows))
if dict(wc) != expected or len(grows) != 3000:
    add("P1", "WORLD-COUNT", "무장 세계 배분 불일치", f"got={dict(wc)} expected={expected} total={len(grows)}")
else:
    add("OK", "WORLD-COUNT", "무장 3,000명 세계 배분 590/100/2210/100 일치", "")

# unique codes
gcodes = [g.get("코드") or g.get("code") for g in grows]
print("general key sample", list(grows[0].keys()))
# detect code field
code_field = "코드" if "코드" in grows[0] else ("무장코드" if "무장코드" in grows[0] else None)
if not code_field:
    # try numeric-looking
    print("keys", grows[0].keys())
# print first item abbreviated
print({k: grows[0][k] for k in list(grows[0])[:12]})

# city world prefixes
cc = Counter((c["도시코드"].split("-")[0]) for c in crows)
print("city prefixes", dict(cc), "total", len(crows))
# expected 300/300/300/10 = 910
if dict(cc) != {"W1":300,"W2":300,"W3":300,"W4":10} or len(crows)!=910:
    add("P2", "CITY-COUNT", "도시 세계별 개수 불일치", f"got={dict(cc)} total={len(crows)}")
else:
    add("OK", "CITY-COUNT", "도시 910개 = W1/W2/W3 300 + W4 10", "")

# grade vs population (만 명): 대도시>=30, 중도시>=10, 소도시<10
grade_mismatch = []
for c in crows:
    pop = c["인구"]
    grade = c["등급"]
    if pop >= 30:
        exp = "대도시"
    elif pop >= 10:
        exp = "중도시"
    else:
        exp = "소도시"
    if grade != exp:
        grade_mismatch.append({"code": c["도시코드"], "name": c["이름"], "pop": pop, "grade": grade, "expected": exp, "world": c["도시코드"].split("-")[0]})
print("grade mismatches", len(grade_mismatch))
if grade_mismatch:
    byw = Counter(x["world"] for x in grade_mismatch)
    add("P2", "CITY-GRADE", f"등급·인구 기준 불일치 {len(grade_mismatch)}건", f"세계별 {dict(byw)}; 예: {grade_mismatch[:8]}")

# defense defaults when missing? check 0
zero_def = [c["도시코드"] for c in crows if c.get("방어") in (None, "")]
print("missing defense", len(zero_def))

# scenario 2.6 integrity
scen_report = []
for p in asset_scens:
    s = loadj(p)
    world = s.get("world")
    issues = []
    factions = s.get("factions") or []
    assigns = s.get("city_assignments") or []
    city_owner = {}
    gen_owner = {}
    assigned_cities = set()
    assigned_gens = set()
    leaders = {}
    for f in factions:
        fid = f.get("faction_id") or f.get("id")
        for ccity in f.get("cities") or f.get("city_codes") or []:
            if ccity in city_owner:
                issues.append(f"같은 도시를 두 세력: {ccity} {city_owner[ccity]} vs {fid}")
            city_owner[ccity] = fid
        leaders[fid] = f.get("leader_code") or f.get("leader")
        # world match later
    # also faction.cities vs assignments
    print("faction keys", factions[0].keys() if factions else None)
    print("assign keys", assigns[0].keys() if assigns else None)
    print("faction0", factions[0] if factions else None)

    for a in assigns:
        ccity = a.get("city_code") or a.get("도시코드")
        gens_here = a.get("generals") or a.get("general_codes") or a.get("무장") or []
        fid = a.get("faction_id") or a.get("faction")
        assigned_cities.add(ccity)
        if ccity in [x for x in assigned_cities]:
            pass
        # city world
        if not str(ccity).startswith(f"W{world}-"):
            issues.append(f"도시 세계 불일치 {ccity} vs scenario world {world}")
        # city exists
        # later
        for g in gens_here:
            if g in assigned_gens:
                issues.append(f"같은 무장이 두 도시: {g}")
            assigned_gens.add(g)
        if fid and city_owner.get(ccity) not in (None, fid) and city_owner.get(ccity) != fid:
            issues.append(f"배정 세력과 세력 도시 목록 불일치 {ccity} assign={fid} faction.cities={city_owner.get(ccity)}")
        elif fid and ccity not in [c for c,o in city_owner.items() if o==fid] and city_owner:
            # city may only appear in assignments
            pass

    # leader in own city
    # build map city->gens and city->faction from assigns
    city_gens = {}
    city_fac = {}
    for a in assigns:
        ccity = a.get("city_code") or a.get("도시코드")
        gens_here = a.get("generals") or a.get("general_codes") or []
        fid = a.get("faction_id") or a.get("faction")
        city_gens[ccity] = list(gens_here)
        city_fac[ccity] = fid

    for f in factions:
        fid = f.get("faction_id") or f.get("id")
        leader = f.get("leader_code") or f.get("leader")
        # cities list
        fcities = f.get("cities") or f.get("city_codes") or [c for c,o in city_fac.items() if o==fid]
        found = False
        for ccode in fcities:
            if leader in city_gens.get(ccode, []):
                found = True
        if leader is not None and not found:
            issues.append(f"군주 {leader} 가 소속 도시 배정에 없음 (faction {fid})")

    # unique cities in faction lists
    # world of generals
    # need code field
    scen_report.append({"file": p.name, "world": world, "factions": len(factions), "assigns": len(assigns), "issues": issues, "raw_faction": factions[0] if factions else None, "raw_assign": assigns[0] if assigns else None})

print("SCEN STRUCT", json.dumps([{k:v for k,v in r.items() if k not in ('issues',)} | {"n_issues": len(r["issues"]), "issues": r["issues"]} for r in scen_report], ensure_ascii=False, indent=2, default=str))

# persist
out = {
    "val_assets": {k:v for k,v in val_assets.items()},
    "val_spec": val_spec,
    "hash_report": hash_report,
    "world_generals": dict(wc),
    "city_prefixes": dict(cc),
    "grade_mismatch_count": len(grade_mismatch),
    "grade_mismatch_sample": grade_mismatch[:30],
    "grade_by_world": dict(Counter(x["world"] for x in grade_mismatch)),
    "findings": findings,
    "scenario_issues": [{k:v for k,v in r.items() if k not in ("raw_faction","raw_assign")} | {"faction_keys": list((r["raw_faction"] or {}).keys()), "assign_keys": list((r["raw_assign"] or {}).keys())} for r in scen_report],
}
(OUT / "integrity_partial.json").write_text(json.dumps(out, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
print("wrote partial")
