#!/usr/bin/env python3
"""Lebenslauf- und Anschreiben-Generator: YAML → HTML/PDF.

Beispiele:
    python generate.py                                   # interaktives Menü
    python generate.py kevin --style sage --format pdf   # direkt per CLI
    python generate.py kevin --was beides --anschreiben datev
"""
from __future__ import annotations

import argparse
import base64
import mimetypes
import re
import sys
from pathlib import Path
from typing import NoReturn

import yaml
from jinja2 import Environment, FileSystemLoader

from schema import validiere

BASIS_VERZEICHNIS = Path(__file__).resolve().parent
DATEN_ORDNER = BASIS_VERZEICHNIS / "data"
ANSCHREIBEN_ORDNER = DATEN_ORDNER / "anschreiben"
LAYOUT_PFAD = DATEN_ORDNER / "layout.yaml"
TEMPLATE_ORDNER = BASIS_VERZEICHNIS / "templates"
CSS_ORDNER = TEMPLATE_ORDNER / "css"

# Zielordner für die erzeugten Dateien
AUSGABE_BASIS = Path(r"C:\Users\kevin\Documents\CV-Gen")
AUSGABE_ORDNER = {
    "lebenslauf": AUSGABE_BASIS / "Lebenslauf",
    "anschreiben": AUSGABE_BASIS / "Anschreiben",
}


# ─── Hilfsfunktionen ──────────────────────────────────────────

def fehler(text: str) -> NoReturn:
    raise SystemExit(f"[FEHLER] {text}")


def yamls(ordner: Path) -> list[Path]:
    if not ordner.is_dir():
        return []
    return sorted([*ordner.glob("*.yaml"), *ordner.glob("*.yml")])


def personen_yamls() -> list[Path]:
    return [p for p in yamls(DATEN_ORDNER) if p.stem != LAYOUT_PFAD.stem]


def css_dateien() -> list[Path]:
    return sorted(CSS_ORDNER.glob("*.css")) if CSS_ORDNER.is_dir() else []


def ermittle(name: str | None, kandidaten: list[Path], art: str) -> Path:
    """Findet eine Datei per Name (mit oder ohne Endung) – oder die einzige vorhandene."""
    if not kandidaten:
        fehler(f"Keine {art} gefunden.")
    if name is None:
        if len(kandidaten) == 1:
            return kandidaten[0]
        optionen = ", ".join(k.stem for k in kandidaten)
        fehler(f"Bitte {art} angeben (verfügbar: {optionen}).")
    for k in kandidaten:
        if name.lower() in (k.stem.lower(), k.name.lower()):
            return k
    optionen = ", ".join(k.stem for k in kandidaten)
    fehler(f"{art} '{name}' nicht gefunden (verfügbar: {optionen}).")


def yaml_laden(pfad: Path) -> dict:
    try:
        daten = yaml.safe_load(pfad.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as e:
        fehler(f"{pfad.name} konnte nicht geladen werden: {e}")
    if not isinstance(daten, dict):
        fehler(f"{pfad.name} muss ein YAML-Mapping (Schlüssel: Wert) enthalten.")
    return daten


def foto_einbetten(persoenlich: dict) -> None:
    """Ersetzt den Foto-Pfad durch eine Data-URI → HTML-Datei bleibt portabel."""
    foto = persoenlich.get("foto")
    if not foto:
        return
    pfad = BASIS_VERZEICHNIS / foto
    if not pfad.is_file():
        print(f"[HINWEIS] Foto '{foto}' nicht gefunden – wird weggelassen.")
        del persoenlich["foto"]
        return
    mime = mimetypes.guess_type(pfad.name)[0] or "image/jpeg"
    daten = base64.b64encode(pfad.read_bytes()).decode("ascii")
    persoenlich["foto"] = f"data:{mime};base64,{daten}"


def sicher(text: str) -> str:
    return re.sub(r"[^\w\-]+", "_", text).strip("_")


def kontext_bauen(lebenslauf: dict, sektionen: dict, anschreiben: dict, css_text: str) -> dict:
    """Lebenslauf- und Anschreiben-Daten zusammenführen.

    Anschreiben-Felder sind flach verfügbar (wie bisher) und zusätzlich unter
    `anschreiben`. Bei Namenskonflikten gewinnt der Lebenslauf, statt still
    überschrieben zu werden.
    """
    kollisionen = sorted(set(anschreiben) & set(lebenslauf))
    if kollisionen:
        print(
            "[HINWEIS] Schlüssel in Anschreiben und Lebenslauf doppelt "
            f"(Lebenslauf hat Vorrang): {', '.join(kollisionen)}"
        )
    return {
        **anschreiben,
        **lebenslauf,
        "sektionen": sektionen,
        "daten": lebenslauf,
        "anschreiben": anschreiben,
        "css_inhalt": css_text,
    }


# ─── PDF ──────────────────────────────────────────────────────

def pdf_exportieren(html_pfad: Path, pdf_pfad: Path) -> bool:
    """Rendert HTML als PDF über Playwright/Chromium."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("\n[FEHLER] Playwright fehlt. Bitte ausführen:")
        print("  pip install playwright && playwright install chromium")
        return False

    print("\n[PDF] Starte Chromium PDF-Druck ...")
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page()
            page.goto(html_pfad.resolve().as_uri())
            page.wait_for_load_state("networkidle")
            page.wait_for_timeout(800)  # Warten auf Web-Font-Rendering
            page.pdf(
                path=str(pdf_pfad),
                format="A4",
                print_background=True,
                margin={"top": "0px", "right": "0px", "bottom": "0px", "left": "0px"},
            )
            browser.close()
        print(f"[OK] PDF gespeichert: {pdf_pfad.name}")
        return True
    except Exception as e:
        print(f"[FEHLER] PDF-Erstellung fehlgeschlagen: {e}")
        return False


# ─── Interaktives Menü (nur ohne Argumente) ───────────────────

def menue(frage: str, labels: list[str]) -> int:
    print(f"\n{frage}")
    print("-" * 40)
    for i, label in enumerate(labels):
        print(f"  [{i}] {label}")
    print("-" * 40)
    try:
        auswahl = int(input("Bitte Nummer wählen: ").strip())
    except ValueError:
        fehler("Ungültige Auswahl.")
    if not 0 <= auswahl < len(labels):
        fehler("Ungültige Auswahl.")
    return auswahl


def interaktiv() -> argparse.Namespace:
    was = ("lebenslauf", "anschreiben", "beides")[
        menue("Was möchtest du generieren?", ["Nur Lebenslauf", "Nur Anschreiben", "Beides (gleiches Design)"])
    ]

    personen = personen_yamls()
    person = None
    if len(personen) > 1:
        person = personen[menue("Verfügbare Personen:", [p.stem for p in personen])].stem

    anschreiben = None
    if was != "lebenslauf":
        liste = yamls(ANSCHREIBEN_ORDNER)
        if not liste:
            fehler(f"Keine Anschreiben-YAMLs in '{ANSCHREIBEN_ORDNER}' gefunden.")
        anschreiben = liste[menue("Verfügbare Anschreiben:", [p.stem for p in liste])].stem

    styles = css_dateien()
    style = None
    if len(styles) > 1:
        style = styles[menue("Verfügbare Styles:", [p.stem for p in styles])].stem

    fmt = ("html", "pdf", "beides")[menue("Ausgabeformat:", ["Nur HTML", "Nur PDF", "HTML + PDF"])]
    return argparse.Namespace(person=person, was=was, anschreiben=anschreiben, style=style, format=fmt)


# ─── Generierung ──────────────────────────────────────────────

def generieren(args: argparse.Namespace) -> int:
    lebenslauf_pfad = ermittle(args.person, personen_yamls(), "Personen-YAML")
    css_pfad = ermittle(args.style, css_dateien(), "Style")
    anschreiben_pfad = None
    if args.was in ("anschreiben", "beides"):
        anschreiben_pfad = ermittle(args.anschreiben, yamls(ANSCHREIBEN_ORDNER), "Anschreiben-YAML")

    lebenslauf = yaml_laden(lebenslauf_pfad)
    layout = yaml_laden(LAYOUT_PFAD) if LAYOUT_PFAD.is_file() else {}
    sektionen = lebenslauf.get("sektionen") or layout.get("sektionen")
    if not sektionen:
        fehler(f"Kein Layout gefunden: weder 'sektionen' in {lebenslauf_pfad.name} noch {LAYOUT_PFAD.name}.")

    # Validierung vor dem Rendern
    fehlerliste, warnungen = validiere(lebenslauf, sektionen)
    for w in warnungen:
        print(f"[HINWEIS] {w}")
    if fehlerliste:
        print(f"[FEHLER] {lebenslauf_pfad.name} ist ungültig:", file=sys.stderr)
        for f in fehlerliste:
            print(f"  - {f}", file=sys.stderr)
        return 1

    persoenlich = lebenslauf["persönliche_daten"]
    foto_einbetten(persoenlich)

    try:
        css_text = css_pfad.read_text(encoding="utf-8")
    except OSError as e:
        fehler(f"CSS '{css_pfad.name}' konnte nicht gelesen werden: {e}")

    anschreiben = yaml_laden(anschreiben_pfad) if anschreiben_pfad else {}
    kontext = kontext_bauen(lebenslauf, sektionen, anschreiben, css_text)

    # Dokumente, die erzeugt werden sollen
    person_name = sicher(persoenlich["name"])
    dokumente = []
    if args.was in ("lebenslauf", "beides"):
        dokumente.append(("lebenslauf", "lebenslauf.html", f"Lebenslauf_{person_name}_{css_pfad.stem}"))
    if args.was in ("anschreiben", "beides"):
        firma = sicher(str(anschreiben.get("firma", "Firma")))
        dokumente.append(("anschreiben", "anschreiben.html", f"Anschreiben_{person_name}_{firma}_{css_pfad.stem}"))

    env = Environment(
        loader=FileSystemLoader(TEMPLATE_ORDNER),
        autoescape=True,
        trim_blocks=True,
        lstrip_blocks=True,
    )
    probleme = 0
    for art, template_name, dateiname in dokumente:
        ordner = AUSGABE_ORDNER[art]
        ordner.mkdir(parents=True, exist_ok=True)
        try:
            html = env.get_template(template_name).render(kontext)
        except Exception as e:
            print(f"[FEHLER] Render-Fehler bei {template_name}: {e}")
            probleme += 1
            continue

        html_pfad = ordner / f"{dateiname}.html"
        pdf_pfad = ordner / f"{dateiname}.pdf"
        html_pfad.write_text(html, encoding="utf-8")

        if args.format in ("html", "beides"):
            print(f"[OK] HTML gespeichert: {html_pfad.name}")

        if args.format in ("pdf", "beides"):
            erfolg = pdf_exportieren(html_pfad, pdf_pfad)
            if not erfolg:
                probleme += 1
            elif args.format == "pdf":
                html_pfad.unlink(missing_ok=True)

    return 1 if probleme else 0


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Lebenslauf und Anschreiben aus YAML erzeugen. Ohne Argumente startet ein Menü.",
    )
    parser.add_argument("person", nargs="?", help="Name der Personen-YAML in data/ (ohne Endung)")
    parser.add_argument("--was", choices=["lebenslauf", "anschreiben", "beides"], default="lebenslauf")
    parser.add_argument("--anschreiben", metavar="NAME", help="Anschreiben-YAML aus data/anschreiben/")
    parser.add_argument("--style", metavar="NAME", help="CSS aus templates/css/ (ohne Endung)")
    parser.add_argument("--format", choices=["html", "pdf", "beides"], default="pdf")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    try:
        args = parse_args(argv) if argv else interaktiv()
        return generieren(args)
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
