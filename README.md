# Lebenslauf-Generator

YAML → HTML/PDF. Inhalte, Layout und Design sind getrennt.

```
generate.py            CLI (ohne Argumente: interaktives Menü)
schema.py              Validierung der YAML (Pydantic)
data/
  layout.yaml          Standard-Layout (welche Sektion wo, in welcher Reihenfolge)
  <person>.yaml        nur Inhalte; optional eigener `sektionen:`-Block
  anschreiben/*.yaml   Anschreiben-Daten
templates/
  base.html            gemeinsame Basis (Head, Fonts, CSS)
  lebenslauf.html      erbt von base.html
  anschreiben.html     erbt ebenfalls von base.html; Text kommt als HTML aus der Anschreiben-YAML
  sections/<typ>.html  ein Template pro Sektionstyp
  css/*.css            Designs
```

## Benutzung

Das Projekt nutzt [uv](https://docs.astral.sh/uv/) (Abhängigkeiten stehen in `pyproject.toml`).

```bash
uv sync                              # .venv anlegen, Abhängigkeiten installieren, uv.lock erzeugen
uv run playwright install chromium   # einmalig, für den PDF-Export

uv run generate.py                                    # Menü
uv run generate.py kevin --style sage --format pdf    # direkt
uv run generate.py kevin --format html                # nur HTML
uv run generate.py jessi --was beides --anschreiben BewerbungConflex --style midnight_cloud
```

`uv.lock` nach dem ersten `uv sync` ins Repo einchecken, dann sind alle Läufe reproduzierbar.

Optionen: `--was lebenslauf|anschreiben|beides`, `--format html|pdf|beides`,
`--style <css>`, `--anschreiben <yaml>`. Gibt es nur eine Person bzw. nur
einen Style, werden sie automatisch gewählt.

## Neuen Sektionstyp hinzufügen

1. `templates/sections/<typ>.html` anlegen (siehe `tags.html` als kleinstes Beispiel)
2. In `schema.py` den Typ in `Typ` und `SEKTIONSTYPEN` ergänzen
3. In `data/layout.yaml` (oder der Personen-YAML) eine Sektion mit `typ: <typ>` eintragen

## Hinweise

- `beschreibung` darf ein Text oder eine YAML-Liste sein (Liste → echte Aufzählung).
- Fehlt der Datenblock zu einer Sektion, wird sie mit Hinweis übersprungen.
- Das Anschreiben nutzt Fallbacks für Theme-Variablen (`--paper`, `--ink`, …), es funktioniert
  daher mit jedem Theme. Der Key `profil` bekommt die HTML-ID `kurzprofil` (`#profil` ist der Header).
- Jinja läuft mit `autoescape=True`. Enthält ein Template bewusst HTML aus
  den Daten, dort `| safe` verwenden.

## Web-Version für Freunde (GitHub Pages)

Der Ordner `docs/` ist eine statische Webseite mit Formular, YAML-Editor und Live-Vorschau für
Lebenslauf und Anschreiben (beide Designs, Foto-Upload). Alle Eingaben bleiben im Browser
(localStorage); das PDF entsteht über den Druckdialog des Browsers
(„Als PDF speichern“, Kopf-/Fußzeilen einschalten, ggf. „Hintergrundgrafiken“).

**Veröffentlichen:** Repo auf GitHub pushen → *Settings → Pages → Branch `main`, Ordner `/docs`*.
Lokal testen: `python -m http.server -d docs` bzw. `docs/index.html` direkt öffnen.

**Quelle der Wahrheit** sind weiterhin `templates/` und `data/layout.yaml`. Die Seite rendert dieselben
Templates mit einer kleinen eigenen Jinja-Engine (`docs/minijinja.js`). Nach Änderungen an Templates,
CSS oder Beispieldaten:

```bash
uv run tools/build_web.py   # erzeugt docs/bundle.js
uv run tools/check_web.py   # prüft: Web-Ausgabe == Python/Jinja-Ausgabe (benötigt Node.js)
```

Hinweise: Das Anschreiben ist für eine A4-Seite ausgelegt (längerer Text wird beim Drucken abgeschnitten).
Schriften/Icons lädt der Browser von Google Fonts.
