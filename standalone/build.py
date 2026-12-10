"""Rebuilds ../index.html from template.html + the module config in src/lib/entities.ts.
Run from the repo root:  python3 standalone/build.py"""
import json, subprocess, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
dump = root / "_dump.ts"
dump.write_text('''import { ENTITIES, GROUPS } from "./src/lib/entities";
const e: any = { ...ENTITIES }; delete e.users;
for (const k of Object.keys(e)) { e[k] = { ...e[k] }; for (const p of ["read","write","ownField","ownFor"]) delete e[k][p]; }
process.stdout.write(JSON.stringify({ ENTITIES: e, GROUPS: GROUPS.filter((g) => g.key !== "system") }));''')
try:
    cfg = subprocess.run(["npx", "tsx", str(dump)], cwd=root, capture_output=True, text=True, check=True).stdout
finally:
    dump.unlink()
json.loads(cfg)
tpl = (root / "standalone" / "template.html").read_text()
(root / "index.html").write_text(tpl.replace("__CONFIG__", cfg))
print("index.html rebuilt")
