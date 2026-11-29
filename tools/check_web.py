#!/usr/bin/env python3
"""Prüft, dass die Web-Engine (docs/minijinja.js) dasselbe HTML erzeugt wie Python/Jinja.

Für jede Personen-YAML in data/ (auch beispiel.yaml) und jedes Design wird der Lebenslauf gerendert,
für jedes Anschreiben in data/anschreiben/ zusätzlich der Brief – einmal mit Jinja (wie generate.py),
einmal mit der Web-Engine (Node). Unterschiede werden angezeigt.

Aufruf (nach Änderungen an Templates oder CSS):
    uv run tools/build_web.py && uv run tools/check_web.py
Benötigt Node.js.
"""
from __future__ import annotations

import difflib
import json
import subprocess
import sys
from pathlib import Path

import yaml
from jinja2 import Environment, FileSystemLoader

BASIS = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASIS))
import generate  # noqa: E402  (für kontext_bauen und die Pfade)


def kontexte() -> list[dict]:
    jobs = []
    layout = yaml.safe_load(generate.LAYOUT_PFAD.read_text(encoding="utf-8"))["sektionen"]
    css = {p.stem: p.read_text(encoding="utf-8") for p in generate.CSS_ORDNER.glob("*.css")}
    briefe = generate.yamls(generate.ANSCHREIBEN_ORDNER)
    for person in generate.personen_yamls():
        cv = yaml.safe_load(person.read_text(encoding="utf-8"))
        cv.get("persönliche_daten", {}).pop("foto", None)  # Fotos spielen für den Vergleich keine Rolle
        sektionen = cv.get("sektionen") or layout
        for stil, css_text in css.items():
            jobs.append({"id": f"{person.stem}/{stil}/lebenslauf", "template": "lebenslauf.html",
                         "context": generate.kontext_bauen(cv, sektionen, {}, css_text)})
            for brief in briefe:
                b = yaml.safe_load(brief.read_text(encoding="utf-8"))
                jobs.append({"id": f"{person.stem}/{stil}/anschreiben:{brief.stem}", "template": "anschreiben.html",
                             "context": generate.kontext_bauen(cv, sektionen, b, css_text)})
    return jobs


def main() -> int:
    jobs = kontexte()
    env = Environment(loader=FileSystemLoader(generate.TEMPLATE_ORDNER), autoescape=True,
                      trim_blocks=True, lstrip_blocks=True)
    erwartet = {j["id"]: env.get_template(j["template"]).render(j["context"]) for j in jobs}

    proc = subprocess.run(["node", str(BASIS / "tools" / "render_web.js")], input=json.dumps(jobs),
                          capture_output=True, text=True, encoding="utf-8")
    if proc.returncode != 0:
        print(proc.stderr)
        return 2
    web = json.loads(proc.stdout)

    fehler = 0
    for j in jobs:
        i = j["id"]
        w = web[i]
        if isinstance(w, dict):
            print(f"FEHLER  {i}: {w['error']}")
            fehler += 1
        elif w == erwartet[i]:
            print(f"gleich  {i}")
        else:
            fehler += 1
            print(f"ANDERS  {i}")
            diff = difflib.unified_diff(erwartet[i].splitlines(), w.splitlines(), "jinja", "web", lineterm="", n=1)
            for zeile in list(diff)[:20]:
                print("   ", zeile[:160])
    print(f"\n{len(jobs) - fehler}/{len(jobs)} identisch")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main())
