"""Lokaler CV-Generator. Die CLI und der Editor teilen sich Renderer und Seitenlogik."""
from __future__ import annotations
import argparse
import base64
import json
import mimetypes
import os
import re
import sys
from pathlib import Path
from typing import NoReturn
import yaml
from tools.build_web import WEB, PUBLIC, STYLES, engine, read
from schema import validiere

BASIS_VERZEICHNIS = Path(__file__).resolve().parent
PRIVATE = Path(os.environ.get("CV_HOME", Path.home()/".cv-generator")).expanduser().resolve()
DATEN_ORDNER = PRIVATE/"data"
ANSCHREIBEN_ORDNER = DATEN_ORDNER/"anschreiben"
CSS_ORDNER = BASIS_VERZEICHNIS/"templates"/"css"
LAYOUT_PFAD = PUBLIC/"layout.yaml"
AUSGABE_BASIS = PRIVATE/"output"

def fehler(text: str) -> NoReturn:
    raise SystemExit(f"[FEHLER] {text}")


def yamls(ordner: Path) -> list[Path]:
    if not ordner.is_dir():
        return []
    return sorted([*ordner.glob("*.yaml"), *ordner.glob("*.yml")])


def personen_yamls() -> list[Path]:
    return [PUBLIC/"beispiel.yaml"] + [p for p in yamls(DATEN_ORDNER) if p.stem not in ("layout","beispiel")]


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



def foto(pd):
    name = pd.get("foto")
    if not name:
        return ""
    folder = (PRIVATE/"photos").resolve()
    path = (PRIVATE/name).resolve()
    if not path.is_relative_to(folder) or path.suffix.lower() not in (".jpg",".jpeg",".png",".webp"):
        raise ValueError("Fotos bitte unter photos/ ablegen (JPEG, PNG oder WebP).")
    return "data:"+mimetypes.guess_type(path.name)[0]+";base64,"+base64.b64encode(path.read_bytes()).decode()

def sicher(text):
    return re.sub(r"[^\w-]+","_",text).strip("_") or "Dokument"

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
        liste = [PUBLIC/"anschreiben"/"beispiel.yaml"] + yamls(ANSCHREIBEN_ORDNER)
        if not liste:
            fehler(f"Keine Anschreiben-YAMLs in '{ANSCHREIBEN_ORDNER}' gefunden.")
        anschreiben = liste[menue("Verfügbare Anschreiben:", [p.stem for p in liste])].stem

    styles = STYLES
    style = None
    if len(styles) > 1:
        style = styles[menue("Verfügbare Styles:", list(styles))]

    fmt = ("html", "pdf", "beides")[menue("Ausgabeformat:", ["Nur HTML", "Nur PDF", "HTML + PDF"])]
    return argparse.Namespace(person=person, was=was, anschreiben=anschreiben, style=style, format=fmt)


# ─── Generierung ──────────────────────────────────────────────

def inputs(args):
    args.design = {}
    if args.project:
        obj = json.loads(args.project.read_text(encoding="utf-8"))
        if obj.get("version") != 2:
            raise ValueError("Projektversion unbekannt")
        args.design = obj.get("design", {})
        cv, letters = obj["cv"], obj["letters"]
        photo = obj.get("photo","")
        style = args.style or obj.get("style")
        if not args.all and args.was != "lebenslauf":
            number = int(args.anschreiben or 1)
            if not 1 <= number <= len(letters):
                raise ValueError("Anschreiben-Nummer fehlt im Projekt")
            letters = [letters[number-1]]
    else:
        source = ermittle(args.person,personen_yamls(),"Personen-YAML")
        cv = yaml_laden(source)
        photo = foto(cv["persönliche_daten"])
        style = args.style
        available = yamls(ANSCHREIBEN_ORDNER)
        demo = PUBLIC/"anschreiben"/"beispiel.yaml"
        letters = []
        if args.all:
            # One folder per person for batch generation. Never mix applications by accident.
            files = [demo] if source.parent == PUBLIC else yamls(ANSCHREIBEN_ORDNER/source.stem)
            if not files:
                raise ValueError("Keine Anschreiben unter data/anschreiben/"+source.stem+"/")
            letters = [yaml_laden(f) for f in files]
        elif args.was != "lebenslauf":
            letters = [yaml_laden(ermittle(args.anschreiben,[demo]+available+yamls(ANSCHREIBEN_ORDNER/source.stem),"Anschreiben"))]
    errors,warnings = validiere(cv,cv.get("sektionen") or yaml_laden(LAYOUT_PFAD)["sektionen"])
    if errors:
        raise ValueError("\n".join(errors))
    for warning in warnings:
        print("[Hinweis]",warning)
    return cv,letters,photo,style or "sage"

def render(browser, renderer, payload, dest, fmt):
    html = renderer.evaluate("""x=>{
      const E=CVEngine;
      const v=x.kind==='anschreiben'?E.validateBrief(x.letter):E.validateCV(x.cv);
      if(v.errors.length) throw Error(v.errors.join(' / '));
      return E.render(x.kind,x.cv,x.letter,x.photo,x.style,false,x.design)
    }""",payload)
    page=browser.new_page()
    try:
        page.route("**/*",lambda route:route.abort())
        page.set_content(html)
        result=page.evaluate("async () => {\n"+read(WEB/"pages.js")+"\nreturn paginate(document);}")
        if result["error"]:
            raise ValueError(result["error"])
        dest.parent.mkdir(parents=True,exist_ok=True)
        if fmt in ("pdf","beides"):
            page.pdf(path=str(dest.with_suffix(".pdf")),prefer_css_page_size=True,print_background=True)
        if fmt in ("html","beides"):
            dest.with_suffix(".html").write_text(page.content(),encoding="utf-8")
        print(result["label"],dest.name)
    finally:
        page.close()

def main():
    parser=argparse.ArgumentParser(description="Bewerbungen lokal erzeugen")
    parser.add_argument("person",nargs="?")
    parser.add_argument("--project",type=Path,help="Projektdatei des Webeditors")
    parser.add_argument("--was",choices=["lebenslauf","anschreiben","beides"],default="lebenslauf")
    parser.add_argument("--anschreiben","--letter",help="YAML-Name oder Nummer im Projekt (ab 1)")
    parser.add_argument("--style",choices=STYLES)
    parser.add_argument("--format",choices=["html","pdf","beides"],default="pdf")
    parser.add_argument("--all",action="store_true",help="Lebenslauf und alle zugehörigen Briefe")
    if PRIVATE.is_relative_to(BASIS_VERZEICHNIS):
        fehler("CV_HOME muss außerhalb des Repositorys liegen.")
    for folder in (ANSCHREIBEN_ORDNER,PRIVATE/"photos",AUSGABE_BASIS):
        folder.mkdir(parents=True,exist_ok=True,mode=0o700)
    args=parser.parse_args() if len(sys.argv)>1 else interaktiv()
    if not hasattr(args,"project"):
        args.project=None
        args.all=False
    if args.anschreiben and args.was=="lebenslauf":
        args.was="beides"
    cv,letters,photo,style=inputs(args)
    person=sicher(cv["persönliche_daten"]["name"])
    jobs=[]
    if args.all or args.was!="anschreiben":
        jobs.append(("lebenslauf",{},f"Lebenslauf_{person}_{style}"))
    if args.all or args.was!="lebenslauf":
        for i,b in enumerate(letters,1):
            jobs.append(("anschreiben",b,f"Anschreiben_{person}_{i:02}_{sicher(b['firma'])}_{style}"))
    if style not in STYLES:
        raise ValueError("Unbekannte Vorlage")
    if style!="midnight_cloud":
        from tools.sage_pdf import export
        for kind,b,name in jobs:
            export(dict(kind=kind,cv=cv,letter=b,photo=photo,style=style,design=args.design),
                   AUSGABE_BASIS/person/name,args.format)
        print("Ordner:",AUSGABE_BASIS/person)
        return
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        renderer=browser.new_page()
        renderer.route("**/*",lambda route:route.abort())
        renderer.add_script_tag(content=engine())
        for kind,b,name in jobs:
            render(browser,renderer,dict(kind=kind,cv=cv,letter=b,photo=photo,style=style,design=args.design),
                   AUSGABE_BASIS/person/name,args.format)
        browser.close()
    print("Ordner:",AUSGABE_BASIS/person)

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        fehler(str(exc))
