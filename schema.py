"""Validierung der Lebenslauf-Daten und des Layouts (Pydantic).

Ziel: Tippfehler und falsche Werte (z. B. `beschreibug`, `niveau: 7`) fallen
beim Laden mit einer klaren Meldung auf – nicht erst im fertigen PDF.
"""
from __future__ import annotations

from typing import Literal, Optional, Union

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    TypeAdapter,
    ValidationError,
    model_validator,
)

Text = Union[str, list[str]]
Typ = Literal["timeline", "skills", "sprachen", "tags", "text", "kontakt"]


class PersoenlicheDaten(BaseModel):
    # extra="allow": weitere Felder (z. B. für das Anschreiben) sind erlaubt
    model_config = ConfigDict(extra="allow")

    name: str
    beruf: Optional[str] = None
    ort: Optional[str] = None
    stadt: Optional[str] = None  # Ort für das Briefdatum (sonst wird `ort` verwendet)
    telefon: Optional[str] = None
    email: Optional[str] = None
    linkedin: Optional[str] = None
    linkedin_alias: Optional[str] = None  # Anzeigetext für den LinkedIn-Link
    foto: Optional[str] = None


class Eintrag(BaseModel):
    """Eintrag einer Timeline (Berufserfahrung, Ausbildung, Praktika, ...)."""

    model_config = ConfigDict(extra="forbid")

    zeitraum: str
    position: Optional[str] = None
    abschluss: Optional[str] = None
    arbeitgeber: Optional[str] = None
    institution: Optional[str] = None
    ort: Optional[str] = None
    schwerpunkt: Optional[str] = None
    beschreibung: Optional[Text] = None

    @model_validator(mode="after")
    def titel_vorhanden(self) -> "Eintrag":
        if not (self.position or self.abschluss):
            raise ValueError("'position' oder 'abschluss' fehlt")
        return self


class Skill(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    niveau: int = Field(ge=1, le=5)


class Sprache(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sprache: str
    niveau: int = Field(ge=1, le=5)


class Sektion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    titel: str
    typ: Typ


class Sektionen(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sidebar: list[Sektion] = []
    main: list[Sektion] = []


# Welche Datenform gehört zu welchem Sektionstyp?
SEKTIONSTYPEN: dict[str, TypeAdapter] = {
    "timeline": TypeAdapter(list[Eintrag]),
    "skills": TypeAdapter(list[Skill]),
    "sprachen": TypeAdapter(list[Sprache]),
    "tags": TypeAdapter(list[str]),
    "text": TypeAdapter(Text),
}


def _pfad(prefix: str, loc: tuple) -> str:
    """('berufserfahrung', (0, 'zeitraum')) → 'berufserfahrung[0].zeitraum'"""
    pfad = prefix
    for teil in loc:
        pfad += f"[{teil}]" if isinstance(teil, int) else f".{teil}"
    return pfad


def validiere(daten: dict, sektionen: dict) -> tuple[list[str], list[str]]:
    """Prüft Personen-Daten und Layout.

    Rückgabe: (fehler, warnungen). Bei Fehlern sollte nicht gerendert werden.
    """
    fehler: list[str] = []
    warnungen: list[str] = []

    def sammle(prefix: str, e: ValidationError) -> None:
        for f in e.errors():
            fehler.append(f"{_pfad(prefix, f['loc'])}: {f['msg']}")

    try:
        PersoenlicheDaten.model_validate(daten.get("persönliche_daten") or {})
    except ValidationError as e:
        sammle("persönliche_daten", e)

    try:
        layout = Sektionen.model_validate(sektionen)
    except ValidationError as e:
        sammle("sektionen", e)
        return fehler, warnungen

    geprueft: set[str] = set()
    for liste in (layout.sidebar, layout.main):
        for s in liste:
            if s.typ == "kontakt" or s.key in geprueft:
                continue
            geprueft.add(s.key)

            if daten.get(s.key) is None:
                warnungen.append(
                    f"Sektion '{s.titel}' (key: {s.key}): keine Daten in der YAML – wird übersprungen."
                )
                continue
            try:
                SEKTIONSTYPEN[s.typ].validate_python(daten[s.key])
            except ValidationError as e:
                sammle(s.key, e)

    return fehler, warnungen
