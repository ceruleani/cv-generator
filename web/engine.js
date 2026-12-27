/* CV-Engine: Rendern, Validieren und Hilfsfunktionen – ohne DOM, damit sie auch in Node testbar ist.
 * Spiegelt die Logik von generate.py / schema.py. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CVEngine = api;
})(typeof self !== "undefined" ? self : globalThis, function (root) {
  "use strict";

  const bundle = () => root.CV_BUNDLE;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const isStr = (v) => typeof v === "string";
  const COLUMNS = ["sidebar", "main"];

  const TYPE_LABELS = {
    timeline: "Zeitleiste (Stationen mit Zeitraum)",
    tags: "Stichworte",
    skills: "Kenntnisse mit Balken",
    sprachen: "Sprachen mit Balken",
    text: "Textabsatz",
  };
  const NIVEAU_LABELS = ["Grundlagen", "Solide", "Gut", "Sehr gut", "Exzellent"];

  // ── Daten ──────────────────────────────────────────────────

  function styles() {
    return Object.keys(bundle().styles).map((id) => ({
      id,
      label: id.replace(/[_-]+/g, " ").replace(/\b\p{L}/gu, (c) => c.toUpperCase()),
    }));
  }
  const defaultLayout = () => clone(bundle().layout);
  const examples = () => clone(bundle().examples);

  function emptyCV() {
    return {
      "persönliche_daten": { name: "", beruf: "", ort: "", stadt: "", telefon: "", email: "", linkedin: "", linkedin_alias: "" },
      profil: "",
      berufserfahrung: [],
      ausbildung: [],
      praktika: [],
      faehigkeiten: [],
      sprachen: [],
      interessen: [],
    };
  }

  function heute() {
    return new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  }

  function emptyBrief() {
    return { firma: "", ansprechpartner: "", strasse: "", plz_ort: "", datum: heute(), betreff: "", anrede: "Sehr geehrte Damen und Herren", text: "" };
  }

  // ── Aufräumen ──────────────────────────────────────────────

  const isEmpty = (v) =>
    v === undefined || v === null || v === "" ||
    (Array.isArray(v) && v.length === 0) ||
    (isObj(v) && Object.keys(v).length === 0);

  /** Entfernt leere Strings, leere Listen und leere Objekte (rekursiv). */
  function clean(x) {
    if (Array.isArray(x)) return x.map(clean).filter((v) => !isEmpty(v));
    if (isObj(x)) {
      const o = Object.create(null);
      for (const [k, v] of Object.entries(x)) {
        const c = clean(v);
        if (!isEmpty(c)) o[k] = c;
      }
      return o;
    }
    if (isStr(x) && x.trim() === "") return "";
    return x;
  }

  /** Wie clean(), zusätzlich: Balken-Zeilen ohne Namen entfallen. */
  function cleanForRender(cv) {
    const c = clean(cv || {});
    const layout = isObj(c.sektionen) ? c.sektionen : defaultLayout();
    for (const col of COLUMNS) {
      for (const s of Array.isArray(layout[col]) ? layout[col] : []) {
        if (!isObj(s) || !s.key || !Array.isArray(c[s.key])) continue;
        if (s.typ === "skills") c[s.key] = c[s.key].filter((r) => isObj(r) && r.name);
        if (s.typ === "sprachen") c[s.key] = c[s.key].filter((r) => isObj(r) && r.sprache);
        if (c[s.key].length === 0) delete c[s.key];
      }
    }
    return c;
  }

  // ── Rendern ────────────────────────────────────────────────

  // Accept only documented values. Imported projects never supply raw CSS.
  function design(options) {
    const o=options||{};
    return {
      accent:typeof o.accent==="string" && /^#[0-9a-f]{6}$/i.test(o.accent)?o.accent.toLowerCase():"",
      font:["inter","classic","roman"].includes(o.font)?o.font:"default",
      autoFit:o.autoFit!==false,
      spacing:[80,90,100,110,120].includes(o.spacing)?o.spacing:100,
      side:o.side==="right"?"right":"left",
      margin:[15,24].includes(o.margin)?o.margin:0
    };
  }
  function customCSS(o,B){
    let css=":root{--cv-fit:"+(o.autoFit?1:0)+";--cv-gap:"+o.spacing/100+"}";
    if(o.accent)css+=":root{--accent-deep:"+o.accent+";--indigo:"+o.accent+"} .letter-container .letter-subject{color:"+o.accent+"}";
    if(o.font!=="default"){
      const id=o.font==="inter"?"B":o.font==="classic"?"I":"S";
      css+="@font-face{font-family:StudioTitle;src:url(data:font/ttf;base64,"+B.fonts[id].data+") format('truetype');font-weight:400 900}"+
        ".resume .section-title,.resume #profil .name,.letter-container .sender-name,.letter-container .letter-subject{font-family:StudioTitle,serif!important;letter-spacing:normal}";
    }
    if(o.side==="right")css+=".sheet .resume:has(#sidebar){grid-template-columns:var(--margin-x) 1fr var(--gap) var(--sidebar-w) var(--margin-x)}.sheet .resume #sidebar{grid-column:4}.sheet .resume:has(#sidebar) .cv-main{grid-column:2}";
    const k=o.spacing/100;
    if(k!==1)css+=".sheet .cv-main .timeline{gap:"+2*k+"mm}.sheet .cv-main .timeline-item{padding-block:"+1.6*k+"mm}.sheet .cv-main .resume-section:not(:last-child){margin-bottom:"+4*k+"mm}.sheet #sidebar .resume-section:not(:first-child){margin-top:"+3*k+"mm;padding-top:"+4*k+"mm}.letter-container .letter-body p{margin-bottom:"+3*k+"mm}";
    if(o.margin)css+="body .letter-container{padding-inline:"+o.margin+"mm}";
    return css;
  }
  let env = null;
  function getEnv() {
    if (!env) {
      const MJ = root.MiniJinja || (typeof require === "function" ? require("./minijinja.js") : null);
      env = MJ.createEnvironment(bundle().templates);
    }
    return env;
  }

  /** @param {"lebenslauf"|"anschreiben"} kind */
  function render(kind, cv, brief, foto, styleId, asPlan=false, options) {
    const settings=design(options);
    const B = bundle();
    if (!Object.hasOwn(B.styles,styleId)) throw new Error("Design nicht gefunden: " + styleId);
    const data = cleanForRender(cv);
    const pd = Object.assign({}, data["persönliche_daten"]);
    delete pd.foto; // Pfade aus der YAML gibt es im Browser nicht; das Foto kommt aus dem Upload
    if (foto) {
      if (!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(foto)) throw Error("Ungültiges Foto");
      pd.foto = foto;
    }
    if (pd.linkedin && !/^https:\/\/(?:[a-z]+\.)?linkedin\.com\//i.test(pd.linkedin)) delete pd.linkedin;
    data["persönliche_daten"] = pd;
    const b = clean(brief || {});
    const ctx = Object.assign({}, b, data, {
      sektionen: data.sektionen || defaultLayout(),
      daten: data,
      anschreiben: b,
      css_inhalt: B.styles[styleId] + B.paper + (styleId==="midnight_cloud"?customCSS(settings,B):""),
      brief_absatz: htmlToText(b.text).split(/\n\s*\n/).map(x => x.trim()).filter(Boolean),
    });
    if(root.Collection.themes[styleId]){
      const plan=root.Collection.layout(styleId,data,ctx.sektionen,b,ctx.brief_absatz,kind==="anschreiben",settings);
      return asPlan ? plan : root.Sage.html(plan);
    }
    if(styleId==="sage"){
      const plan=root.Sage.layout(data,ctx.sektionen,b,ctx.brief_absatz,kind==="anschreiben",settings);
      return asPlan ? plan : root.Sage.html(plan);
    }
    return getEnv().render(kind + ".html", ctx);
  }

  // ── Validierung (Gegenstück zu schema.py) ──────────────────

  const TYPES = ["timeline", "skills", "sprachen", "tags", "text", "kontakt"];
  const ENTRY_FIELDS = ["zeitraum", "position", "abschluss", "arbeitgeber", "institution", "ort", "schwerpunkt", "beschreibung"];
  const isTextOrLines = (v) => isStr(v) || (Array.isArray(v) && v.every(isStr));

  function checkSection(key, typ, data, errors) {
    const at = (i, f) => `${key}[${i}]` + (f ? "." + f : "");
    if (typ === "text") {
      if (!isTextOrLines(data)) errors.push(`${key}: erwartet einen Text.`);
      return;
    }
    if (!Array.isArray(data)) {
      errors.push(`${key}: erwartet eine Liste.`);
      return;
    }
    data.forEach((e, i) => {
      if (typ === "tags") {
        if (!isStr(e) && typeof e !== "number") errors.push(`${at(i)}: erwartet einen Text.`);
        return;
      }
      if (!isObj(e)) {
        errors.push(`${at(i)}: erwartet einen Eintrag mit Feldern.`);
        return;
      }
      if (typ === "timeline") {
        Object.keys(e).filter((k) => !ENTRY_FIELDS.includes(k))
          .forEach((k) => errors.push(`${at(i, k)}: unbekanntes Feld (erlaubt: ${ENTRY_FIELDS.join(", ")}).`));
        if (!e.zeitraum) errors.push(`${at(i, "zeitraum")}: Pflichtfeld.`);
        if (!e.position && !e.abschluss) errors.push(`${at(i)}: 'position' oder 'abschluss' fehlt.`);
        if (e.beschreibung !== undefined && !isTextOrLines(e.beschreibung)) errors.push(`${at(i, "beschreibung")}: erwartet Text oder eine Liste von Texten.`);
      } else {
        const nameKey = typ === "skills" ? "name" : "sprache";
        Object.keys(e).filter((k) => k !== nameKey && k !== "niveau")
          .forEach((k) => errors.push(`${at(i, k)}: unbekanntes Feld (erlaubt: ${nameKey}, niveau).`));
        if (!e[nameKey]) errors.push(`${at(i, nameKey)}: Pflichtfeld.`);
        if (!Number.isInteger(e.niveau) || e.niveau < 1 || e.niveau > 5) errors.push(`${at(i, "niveau")}: muss eine ganze Zahl von 1 bis 5 sein.`);
      }
    });
  }

  /** @returns {{errors: string[], warnings: string[]}} */
  function validateCV(cvRaw) {
    const cv = cleanForRender(cvRaw);
    const errors = [];
    const warnings = [];
    const pd = cv["persönliche_daten"];
    if (!isObj(pd) || !isStr(pd.name) || !pd.name.trim()) errors.push("persönliche_daten.name: Der Name fehlt.");

    const layout = cv.sektionen === undefined ? defaultLayout() : cv.sektionen;
    if (!isObj(layout)) {
      errors.push("sektionen: erwartet die Spalten 'sidebar' und 'main'.");
      return { errors, warnings };
    }
    const used = new Set(["persönliche_daten", "sektionen"]);
    for (const col of COLUMNS) {
      const list = layout[col] === undefined ? [] : layout[col];
      if (!Array.isArray(list)) {
        errors.push(`sektionen.${col}: erwartet eine Liste.`);
        continue;
      }
      list.forEach((s, i) => {
        const at = `sektionen.${col}[${i}]`;
        if (!isObj(s) || !s.key || !s.titel || !s.typ) { errors.push(`${at}: key, titel und typ sind Pflicht.`); return; }
        if (!TYPES.includes(s.typ)) { errors.push(`${at}.typ: '${s.typ}' ist unbekannt (erlaubt: ${TYPES.join(", ")}).`); return; }
        if (s.typ === "kontakt") return;
        used.add(s.key);
        if (cv[s.key] !== undefined) checkSection(s.key, s.typ, cv[s.key], errors);
      });
    }
    Object.keys(cv).filter((k) => !used.has(k))
      .forEach((k) => warnings.push(`'${k}' steht in keinem Abschnitt des Layouts und wird nicht angezeigt (Tippfehler?).`));
    return { errors, warnings };
  }

  const BRIEF_FIELDS = { firma: "Firma", strasse: "Straße", plz_ort: "PLZ und Ort", datum: "Datum", betreff: "Betreff", anrede: "Anrede", text: "Brieftext" };

  function validateBrief(briefRaw) {
    const b = clean(briefRaw || {});
    const errors = Object.entries(BRIEF_FIELDS)
      .filter(([k]) => !isStr(b[k]) || !b[k].trim())
      .map(([k, label]) => `${k}: ${label} fehlt.`);
    const warnings = Object.keys(b)
      .filter((k) => !["ansprechpartner", ...Object.keys(BRIEF_FIELDS)].includes(k))
      .map((k) => `'${k}' wird im Anschreiben nicht verwendet (Tippfehler?).`);
    return { errors, warnings };
  }

  // ── Text-Helfer ────────────────────────────────────────────

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /** Einfacher Text (Absätze durch Leerzeile) → HTML mit <p> (wie in den Anschreiben-YAMLs). */
  function textToHtml(text) {
    return String(text || "")
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>")
      .join("\n\n");
  }

  function htmlToText(html) {
    return String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&")
      .trim();
  }

  function slug(s) {
    return (
      String(s).toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "abschnitt"
    );
  }

  return {
    TYPE_LABELS, NIVEAU_LABELS, COLUMNS,
    design, styles, defaultLayout, examples, emptyCV, emptyBrief, heute,
    clean, cleanForRender, render, validateCV, validateBrief,
    textToHtml, htmlToText, slug, clone,
  };
});
