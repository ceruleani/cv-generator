# CV-Generator 2.7 – Bewerbungsstudio

Ein Lebenslauf, mehrere Anschreiben. Webeditor und Python nutzen dieselbe JavaScript-Engine mit acht Designs. Die eigenständige Datei `docs/index.html` ist der gesamte Editor. Sie lässt sich lokal ohne Server oder als statische GitHub Page verwenden.

## Horizont in Version 2.7

Das alpine Panorama ist als Vektorgrafik in der Offline-Datei enthalten. Die neue Vorlage startet mit Beispieldaten. „Projekt öffnen“ übernimmt die gespeicherte Vorlage. Anschließend unter „Design“ auf „Horizont“ klicken. „Design zurücksetzen“ stellt die Originalfarben und Schriften wieder her.

Der Lebenslauf zeigt das Foto am Übergang von der Landschaft zur Seitenleiste. Ohne Foto beginnt die Kontaktliste darunter. Bei knappen Umbrüchen können Position und Zeitraum nebeneinander stehen. Auf Folgeseiten erscheint eine schmale Bergsilhouette. Die Akzentfarbe ändert die Textdetails, die Landschaft behält ihre eigene Farbpalette.

Für den lokalen PDF-Export `python generate.py beispiel --all --style horizont` verwenden. Der Quellcode für das Panorama steht in `web/horizont.js`.

## Vorlagen in Version 2.6

Über „Design“ eine Vorschau anklicken oder die Vorlage direkt über dem Dokument wechseln. Die Galerie zeigt öffentliche Beispieldaten. Die große Vorschau verwendet die eigenen Eingaben. Die Wahl gilt für alle Anschreiben und den Lebenslauf. Individuelle Schrift- und Farbeinstellungen bleiben beim Wechsel erhalten. „Design zurücksetzen“ stellt die Originalgestaltung wieder her.

| Vorlage | Gestaltung | CLI |
| --- | --- | --- |
| Atlas | Dunkelblaue Seitenleiste, goldene Details, Monogramm ohne Foto | `--style atlas` |
| Folio | Zentrierter Briefkopf, feine Doppellinien und Serifenschrift | `--style folio` |
| Raster | Nummerierte Abschnitte, blaue Akzente und eigene Datumsspalte | `--style raster` |
| Dune | Sandfarbener Kopfbereich, Terrakotta und kursiver Name | `--style dune` |
| Nord | Petrol, chronologische Linie und kompakte Schlagwörter | `--style nord` |

Folio und Raster setzen die Kontaktdaten der Seitenleiste in den Kopf. Die übrigen Seitenleistenabschnitte folgen unter dem Hauptteil. Mit Foto lässt sich dessen Position wählen. Für die anderen Vorlagen legt der Schalter die Position der Seitenleiste fest. Ältere Projekte öffnen weiterhin mit der gespeicherten Vorlage. Zum Öffnen neu gespeicherter Projekte mit den fünf zusätzlichen Designs ist Version 2.6 erforderlich.

## Schnellstart für den Browser

1. `docs/index.html` herunterladen und in einem aktuellen Desktop-Browser öffnen. Für vertrauliche Unterlagen die geprüfte lokale Kopie verwenden. Eine Netzwerkverbindung ist dafür nicht nötig.
2. Unter „Lebenslauf“ unter „Optionen“ auf „Dokument leeren“ klicken oder eigene YAML öffnen. Das Foto separat auswählen. Das erste Beispielanschreiben ebenfalls leeren oder ersetzen.
3. Unter „Anschreiben“ mit „+ Neu“ weitere Briefe hinzufügen. Die Absenderdaten kommen aus dem Lebenslauf.
4. Über „Projekt speichern“ eine **unverschlüsselte JSON-Datei** mit Lebenslauf, Foto, Design und allen Briefen sichern. Die Datei enthält auch ausgeblendete Abschnitte. Sie gehört weder ins Repository noch in die Bewerbung. Zum Weiterarbeiten „Projekt öffnen“ verwenden.
5. „PDF speichern“ öffnet den Druckdialog des aktiven Dokuments. A4, 100 %, keine Ränder, Kopf- und Fußzeilen aus, Hintergrundgrafiken an. Druckvorschau und PDF kontrollieren, insbesondere Schlussformel und Seitenübergänge. Nur die jeweils vorgesehenen PDFs an Arbeitgeber senden.
6. Nach dem Speichern unter „Optionen“ auf „Sitzung leeren“ klicken. Ein Download ist keine automatische Sicherung. Auf einem gemeinsam genutzten Rechner auch Downloadordner und Papierkorb beachten.

**Kein Autosave.** Beim Schließen oder Neuladen können ungesicherte Änderungen verloren gehen. „YAML speichern“ sichert ausschließlich das aktive Dokument ohne eingebettetes Foto. Das Foto bleibt bei manuellen YAML-Änderungen erhalten, beim Dateiimport eines Lebenslaufs wird es zurückgesetzt.

## Seitenaufteilung in Version 2.5

„Design“ → „Seitenaufteilung“ → „Kurze letzte Seite vermeiden“ ist standardmäßig aktiv, auch beim Öffnen älterer Projekte. Zum Beibehalten der bisherigen Aufteilung das Häkchen entfernen und das Projekt speichern. In der JSON-Datei steht die Einstellung unter `design.autoFit`.

Wenn nur das obere Drittel der letzten Lebenslaufseite belegt ist, prüft der Generator schrittweise engere Abstände in der Hauptspalte. Nur eine fehlerfreie Variante mit weniger Seiten wird übernommen. Die Vorschau zeigt die Seitenersparnis an. Schriftgrößen, Seitenleiste und Anschreiben bleiben unverändert. Der Inhalt wird für die verfügbare Breite neu umgebrochen. Die Druckvorschau vor dem Versand prüfen.

## Design anpassen in Version 2.4

Unter „Design“ lassen sich Akzentfarbe, Schrift für Namen und Überschriften, Abstände, Position der Seitenleiste im Lebenslauf und seitliche Ränder der Briefe ändern. Die Vorlagenauswahl befindet sich über der Vorschau. Die Einstellungen gelten für alle Dokumente im Projekt. Beim Vorlagenwechsel bleiben sie erhalten. „Design zurücksetzen“ stellt die Werte der gewählten Vorlage wieder her. Eine helle Akzentfarbe kann auf Papier schlecht lesbar sein. Die Vorschau zeigt eine Warnung bei geringem Kontrast auf Weiß.

„Projekt speichern“ sichert die Einstellungen im optionalen Feld `design` der JSON-Datei. Der Python-Export mit `--project` übernimmt sie. YAML enthält weiterhin nur Inhalte und Abschnittsstruktur. Alte Projekte verwenden automatisch die Vorlagenwerte. Nach jeder Designänderung alle Seiten und Briefe auf Umbrüche prüfen.

## Bearbeiten in Version 2.3

Im Formularmodus einen Text in der Vorschau anklicken, etwa eine berufliche Station, das Kurzprofil, den Betreff oder einen Absatz im Anschreiben. Es öffnet sich ein Dialog für die zugehörigen Felder. „Übernehmen“ aktualisiert das Projekt und die Vorschau. „Abbrechen“ oder Esc verwirft den Entwurf. Ein Klick auf den Absender ändert die gemeinsamen persönlichen Daten für alle Dokumente. Die Änderungen lassen sich als ein Schritt rückgängig machen.

Die Schnellbearbeitung ist für alle acht Vorlagen verfügbar. Fehlende Inhalte, Fotos und neue Stationen im Formular ergänzen. Im YAML-Modus dient die Vorschau ausschließlich der Kontrolle.

Abschnitte per Klick auf den Titel aufklappen. Am Griff rechts lassen sie sich auf andere Abschnitte ziehen. Die Pfeile im aufgeklappten Abschnitt funktionieren auch per Tastatur. Zum Vergrößern der Vorschau oben rechts den Zoom wechseln. Auf schmalen Bildschirmen mit „Vorschau anzeigen“ zwischen Eingabe und Dokument wechseln.

„Kopieren“ übernimmt Betreff und Brieftext, setzt das Datum auf heute und leert Adresse, Firma, Kontakt und Anrede. Firmennamen im Fließtext vor dem Versand anpassen.

Die beiden Pfeile neben dem Formularmodus machen bis zu 40 Änderungen rückgängig oder wiederholen sie. Der Verlauf bleibt nur für die Sitzung erhalten. In Textfeldern gelten die Tastenkürzel des Browsers. Strg+S bzw. Cmd+S startet den Projektdownload.

## Wechsel von Version 1

Zuerst die bisherigen Daten über den bisherigen Editor sichern. Die neue Version erkennt den alten Schlüssel `cv-generator-v1` nur im selben Browserprofil und auf derselben Origin. Die Offline-Datei kann den alten GitHub-Pages-Speicher nicht lesen. Auf derselben Origin bietet der Editor „Als Datei sichern“ und „Alten Entwurf löschen“ an. Vor dem Löschen die gesicherte JSON-Datei öffnen und kontrollieren. Der alte Eintrag wird weder automatisch geladen noch gelöscht.

Bei einem Update das bisherige öffentliche `docs/` nach Sicherung durch genau die beiden Dateien aus diesem Paket ersetzen. Das bloße Überkopieren lässt alte Dateien liegen. Bereits von Git verfolgte Dateien und die Historie bleiben von .gitignore unberührt. Keine vertraulichen Dateinamen oder Inhalte in Commits, Issues, Actions-Artefakten oder Screenshots veröffentlichen.

## Python

Python ab 3.10, Pydantic 2, PyYAML, ReportLab und Playwright. Für Sage und die sechs neuen Vorlagen wird Node.js aus dem System oder aus der Playwright-Installation genutzt. Die Installation benötigt Internet. Nach der Installation funktioniert die lokale Verarbeitung offline. Chromium wird nur für Midnight Cloud und den Browsertest benötigt.

```sh
uv sync
uv run playwright install chromium  # optional für Midnight Cloud und Browsertest
uv run generate.py beispiel --all --format beides
uv run generate.py --project "/pfad/zur/bewerbung.json" --all
uv run generate.py --project "/pfad/zur/bewerbung.json" --was anschreiben --letter 2
```

Alternativ in einer virtuellen Umgebung mit `python -m pip install "pydantic>=2.5" pyyaml playwright reportlab` und `python -m playwright install chromium` installieren. Danach `python generate.py` verwenden. Ohne Argumente öffnet sich die interaktive YAML-Auswahl.

Die privaten Ordner entstehen beim ersten Aufruf unter `~/.cv-generator/` (Windows im Benutzerprofil). Über CV_HOME lässt sich ein anderes privates Verzeichnis außerhalb des Repositorys auswählen. Altdaten vor der Migration separat sichern.

| Datei oder Ordner | Verwendung |
|---|---|
| data/person.yaml | Ein eigener Lebenslauf im bisherigen Format |
| photos/bild.jpg | Im YAML mit `foto: photos/bild.jpg` verweisen |
| data/anschreiben/person/firma.yaml | Alle Briefe dieser Person für `python generate.py person --all` |
| data/anschreiben/firma.yaml | Einzelner Brief für `python generate.py person --letter firma` |
| output/ | Private Exporte, gleichnamige Dateien können überschrieben werden |

Die Dateinamen „beispiel“ und „layout“ sind reserviert. Beispiele nur als Vorlage in den privaten Ordner kopieren. Fotos als JPEG, PNG oder WebP verwenden. Briefe akzeptieren einfache Absätze mit Leerzeilen oder ältere p- und br-Tags. Sonstige HTML-Formatierung wird entfernt. Standarddesign der CLI ist Sage, die Webanwendung startet mit Horizont. Projektdateien übernehmen das gespeicherte Design.

## Datenschutz und Veröffentlichung

Der öffentliche Build enthält Programmcode, Styles, das Standardlayout und fiktive Beispiele. Die Website verarbeitet Eingaben im Tab. Sie enthält keine Upload-Funktion, Analytics oder externen Schriftarten. Die Inhaltsrichtlinie sperrt Netzwerkverbindungen der Anwendung. Ein bewusst angeklickter Link kann eine andere Seite öffnen. Beim Online-Aufruf erhält GitHub Verbindungsdaten wie die IP-Adresse. Browsererweiterungen, Gerätezugriff, synchronisierte Ordner, Druckdienste und Änderungen an einer gehosteten Version liegen außerhalb dieser Schutzmaßnahmen.

- Den privaten Ordner außerhalb öffentlicher und synchronisierter Verzeichnisse halten. Laufwerksverschlüsselung und getrennte Benutzerkonten verwenden.
- In GitHub Pages ausschließlich `docs/` als Quelle auswählen. Bei einem öffentlichen Repository sind auch Dateien außerhalb dieses Ordners einsehbar.
- Keine persönlichen Angaben in Beispieldateien oder Quellcode schreiben. Der Build prüft die drei öffentlichen YAML-Dateien gegen feste Prüfsummen. Eine Änderung stoppt den Build. Das verhindert keinen manuellen Git-Commit.
- Vor der Veröffentlichung den Git-Diff und alle Dateien in `docs/` prüfen. Das Paket führt selbst kein Deployment aus.

## Entwicklung und Tests

```sh
python tools/build_web.py
python -m unittest discover -s tests -v
node tests/render.js
python tests/browser.py
```

Der letzte Test benötigt Chromium. Er prüft die acht Designs mit langen Beispieldaten, Projekt-Export, Überlauf, externe HTTP-Anfragen und CLI-PDFs. Die anderen Tests prüfen statische Eigenschaften und HTML-Ausgabe. Sie ersetzen keine visuelle Kontrolle.

`web/` enthält Editor, Renderer und Seitenlogik. Vorlagen liegen unter `templates/`. Nur die in `tools/build_web.py` aufgelisteten Ressourcen werden eingebunden. Für neue Designs auch die CLI-Auswahl ergänzen. Sage und die sechs Vorlagen in `web/collection.js` verwenden eingebettete Schriftarten. Midnight Cloud verwendet Systemschriften. Ganze Stationen bleiben zusammen. Überlange einzelne Einträge, zu volle Seitenleisten und mehrseitige Briefe müssen gekürzt oder aufgeteilt werden. Der Export ist in diesen Fällen gesperrt.

## Sage 2.1

`web/sage.js` berechnet die Positionen aller Textzeilen, Bilder und Linien in PDF-Punkten. Die Webseite zeichnet pro Seite ein SVG mit Text. Die Python-CLI nutzt dieselben Positionen mit ReportLab in `tools/sage_pdf.py`. Das frühere Sage-CSS ist für diese Ausgabe nicht maßgeblich. Inter und Cormorant Garamond werden lokal eingebettet. Lizenztexte liegen unter fonts/.

Ein bestehendes Projekt im Editor mit „Projekt öffnen“ laden. Lebenslauf und Anschreiben bleiben getrennt exportierbar. Fehlende Adressen und Datumsangaben verhindern den Versandexport eines Briefs. Für einen reinen Lebenslaufexport genügt `uv run generate.py --project "/pfad/zur/bewerbung.json"`. Mit `--all` erst nach Vervollständigung aller Anschreiben starten.

Sage zeigt Kenntnisse als Tags, ohne die Zahlenwerte der Daten zu ändern. Individuelle Sprachniveaus lassen sich mit einem Abschnitt vom Typ text mit dem Schlüssel sprachen angeben. Pro Sprache eine Zeile im Format „Sprache – Niveau“ verwenden. Für den Datenaustausch mit älteren Versionen bleiben numerische Sprachwerte unterstützt.
