#!/usr/bin/env python3
"""Baut docs/bundle.js für die Webseite (GitHub Pages).

Quelle der Wahrheit bleiben die Dateien des Python-Generators:
  templates/**/*.html      → Templates (werden im Browser von docs/minijinja.js gerendert)
  templates/css/*.css      → Designs
  data/layout.yaml         → Standard-Layout
  data/beispiel.yaml       → Beispiel-Lebenslauf (Startwert der Webseite)
  data/anschreiben/beispiel.yaml → Beispiel-Anschreiben

Nach jeder Änderung an diesen Dateien einmal ausführen:  uv run tools/build_web.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

BASIS = Path(__file__).resolve().parent.parent
TEMPLATES = BASIS / "templates"
CSS = TEMPLATES / "css"
LAYOUT = BASIS / "data" / "layout.yaml"
BEISPIEL_CV = BASIS / "data" / "beispiel.yaml"
BEISPIEL_BRIEF = BASIS / "data" / "anschreiben" / "beispiel.yaml"
ZIEL = BASIS / "docs" / "bundle.js"


def laden(pfad: Path) -> dict:
    if not pfad.is_file():
        sys.exit(f"[FEHLER] Datei fehlt: {pfad.relative_to(BASIS)}")
    daten = yaml.safe_load(pfad.read_text(encoding="utf-8"))
    if not isinstance(daten, dict):
        sys.exit(f"[FEHLER] {pfad.name}: erwartet ein YAML-Mapping")
    return daten


def bundle() -> dict:
    templates = {
        p.relative_to(TEMPLATES).as_posix(): p.read_text(encoding="utf-8")
        for p in sorted(TEMPLATES.rglob("*.html"))
    }
    styles = {p.stem: p.read_text(encoding="utf-8") for p in sorted(CSS.glob("*.css"))}
    if not styles:
        sys.exit("[FEHLER] Keine CSS-Dateien in templates/css/ gefunden.")
    cv = laden(BEISPIEL_CV)
    cv.pop("sektionen", None)  # die Webseite nutzt das Standard-Layout, solange nichts angepasst wird
    return {
        "templates": templates,
        "styles": styles,
        "layout": laden(LAYOUT)["sektionen"],
        "examples": {"cv": cv, "brief": laden(BEISPIEL_BRIEF)},
    }


def main() -> None:
    daten = bundle()
    text = "/* AUTOMATISCH ERZEUGT von tools/build_web.py – nicht von Hand bearbeiten. */\n"
    text += "window.CV_BUNDLE = " + json.dumps(daten, ensure_ascii=False, indent=1) + ";\n"
    ZIEL.write_text(text, encoding="utf-8")
    print(f"[OK] {ZIEL.relative_to(BASIS)}: {len(daten['templates'])} Templates, "
          f"{len(daten['styles'])} Designs ({', '.join(daten['styles'])}), {len(text) // 1024} KB")


if __name__ == "__main__":
    main()
