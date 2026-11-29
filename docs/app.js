/* Oberfläche: Formular + YAML-Editor + Live-Vorschau. Alle Daten bleiben im Browser. */
(function () {
  "use strict";
  const E = window.CVEngine;
  const $ = (s) => document.querySelector(s);
  const KEY = "cv-generator-v1";

  // ── Zustand ────────────────────────────────────────────────
  let S = { cv: null, brief: null, foto: "", style: E.styles()[0].id, tab: "cv", mode: "form" };

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && raw.cv && raw.brief) { Object.assign(S, raw); return; }
    } catch (e) { /* kein Speicher: egal */ }
    const ex = E.examples();
    S.cv = ex.cv; S.brief = ex.brief;
    S.brief.datum = E.heute();
  }
  if (!E.styles().some((s) => s.id === S.style)) S.style = E.styles()[0].id;
  function save() {
    try { const { lastHtml, ...rest } = S; localStorage.setItem(KEY, JSON.stringify(rest)); } catch (e) { /* Speicher voll/gesperrt */ }
  }

  // ── DOM-Helfer ─────────────────────────────────────────────
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  }
  const btn = (text, fn, cls, title) => h("button", { type: "button", class: cls || "", title: title || "", onclick: fn }, text);

  /** Textfeld, das direkt in obj[key] schreibt (ohne das Formular neu aufzubauen). */
  function field(label, obj, key, opts = {}) {
    const val = opts.get ? opts.get(obj[key]) : obj[key] ?? "";
    const input = opts.area
      ? h("textarea", { rows: opts.rows || 3, placeholder: opts.ph || "" }, "")
      : h("input", { type: opts.type || "text", placeholder: opts.ph || "", autocomplete: "off" });
    input.value = val;
    input.addEventListener("input", () => {
      obj[key] = opts.set ? opts.set(input.value) : input.value;
      changed();
    });
    return h("label", { class: "f" + (opts.full ? " full" : "") }, label, input);
  }

  // ── Änderungen & Vorschau ──────────────────────────────────
  let timer = 0;
  function changed() {
    save();
    clearTimeout(timer);
    timer = setTimeout(update, 120);
  }

  function showMessages(res) {
    const box = $("#messages");
    const { errors = [], warnings = [], parse } = res;
    box.hidden = !(errors.length || warnings.length || parse);
    box.replaceChildren();
    if (parse) box.append(h("div", { class: "err" }, "YAML-Syntax: " + parse));
    if (errors.length) box.append(h("div", { class: "err" }, "Bitte prüfen:"), h("ul", {}, errors.map((m) => h("li", {}, m))));
    if (warnings.length) box.append(h("div", { class: "warn" }, "Hinweise:"), h("ul", {}, warnings.map((m) => h("li", {}, m))));
  }

  let parseError = "";
  function update() {
    const v = S.tab === "cv" ? E.validateCV(S.cv) : E.validateBrief(S.brief);
    showMessages({ ...v, parse: parseError });
    $("#brief-tip").hidden = S.tab !== "brief";
    const frame = $("#frame");
    let html;
    try {
      html = E.render(S.tab === "cv" ? "lebenslauf" : "anschreiben", S.cv, S.brief, S.foto, S.style);
    } catch (e) {
      html = "<body style='font:14px sans-serif;padding:24px'><b>Vorschau nicht möglich:</b><br>" + String(e.message).replace(/</g, "&lt;") + "</body>";
    }
    S.lastHtml = html;
    frame.onload = fit;
    frame.srcdoc = html;
  }

  function fit() {
    const frame = $("#frame"), stage = $("#stage");
    const doc = frame.contentDocument;
    if (!doc || !doc.documentElement) return;
    const scale = Math.min(1, stage.clientWidth / 980);
    frame.style.height = "10px";
    const hgt = Math.max(doc.documentElement.scrollHeight, doc.body ? doc.body.scrollHeight : 0, 600);
    frame.style.height = hgt + "px";
    frame.style.transform = "scale(" + scale + ")";
    stage.style.height = Math.ceil(hgt * scale) + "px";
  }
  window.addEventListener("resize", () => { clearTimeout(fit.t); fit.t = setTimeout(fit, 100); });

  // ── Formular: Lebenslauf ───────────────────────────────────
  function ensureLayout() {
    if (!S.cv.sektionen) S.cv.sektionen = E.defaultLayout();
    for (const c of E.COLUMNS) if (!Array.isArray(S.cv.sektionen[c])) S.cv.sektionen[c] = [];
    return S.cv.sektionen;
  }
  const structural = () => { changed(); renderForm(); };

  function moveIn(list, i, d) {
    const j = i + d;
    if (j < 0 || j >= list.length) return false;
    [list[i], list[j]] = [list[j], list[i]];
    return true;
  }

  function personCard() {
    const pd = (S.cv["persönliche_daten"] ||= {});
    const fileIn = h("input", { type: "file", accept: "image/*", hidden: true });
    fileIn.addEventListener("change", async () => {
      if (fileIn.files[0]) { S.foto = await downscale(fileIn.files[0]); changed(); renderForm(); }
    });
    return h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h2", {}, "Persönliche Daten")),
      h("div", { class: "grid" },
        field("Name *", pd, "name"), field("Berufsbezeichnung", pd, "beruf"),
        field("Adresse", pd, "ort", { full: true, ph: "Straße, PLZ Ort" }),
        field("Ort (für das Datum im Brief)", pd, "stadt"), field("Telefon", pd, "telefon", { type: "tel" }),
        field("E-Mail", pd, "email", { type: "email", full: true }),
        field("LinkedIn-URL", pd, "linkedin", { type: "url" }), field("Angezeigter LinkedIn-Name", pd, "linkedin_alias")),
      h("div", { class: "photo", style: "margin-top:10px" },
        S.foto ? h("img", { src: S.foto, alt: "Foto" }) : null,
        btn(S.foto ? "Foto ändern" : "Foto hochladen", () => fileIn.click(), "ghost"),
        S.foto ? btn("Entfernen", () => { S.foto = ""; changed(); renderForm(); }, "ghost") : null,
        fileIn));
  }

  function downscale(file) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const max = 400, r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => resolve("");
      img.src = URL.createObjectURL(file);
    });
  }

  function entryEditor(list, i, edu) {
    const e = list[i];
    const fields = edu
      ? [["zeitraum", "Zeitraum"], ["abschluss", "Abschluss"], ["institution", "Institution"], ["ort", "Ort"], ["schwerpunkt", "Schwerpunkt"]]
      : [["zeitraum", "Zeitraum"], ["position", "Position"], ["arbeitgeber", "Arbeitgeber"], ["ort", "Ort"]];
    const lines = (v) => (Array.isArray(v) ? v.join("\n") : v ?? "");
    const toVal = (t) => { const l = t.split("\n").map((x) => x.trim()).filter(Boolean); return l.length > 1 ? l : l[0] || ""; };
    return h("div", { class: "entry" },
      h("div", { class: "entry-tools" },
        btn("↑", () => moveIn(list, i, -1) && structural(), "icon", "Nach oben"),
        btn("↓", () => moveIn(list, i, 1) && structural(), "icon", "Nach unten"),
        btn("✕", () => { list.splice(i, 1); structural(); }, "icon del", "Entfernen")),
      h("div", { class: "grid" }, fields.map(([k, l]) => field(l, e, k, { full: k === "abschluss" || k === "position" })),
        field("Beschreibung (eine Zeile pro Stichpunkt)", e, "beschreibung", { area: true, rows: 4, full: true, get: lines, set: toVal })));
  }

  function listEditor(s) {
    const key = s.key;
    const data = (S.cv[key] ||= s.typ === "text" ? "" : []);
    if (s.typ === "text") return field("Text", S.cv, key, { area: true, rows: 5, get: (v) => (Array.isArray(v) ? v.join("\n\n") : v ?? ""), full: true });
    if (!Array.isArray(data)) return h("p", { class: "tip" }, "Dieser Abschnitt hat ein ungültiges Format – bitte im YAML-Modus korrigieren.");
    if (s.typ === "tags") {
      const input = h("input", { type: "text", placeholder: "Neuer Eintrag, Enter zum Hinzufügen" });
      const add = () => { const v = input.value.trim().replace(/,$/, ""); if (v) { data.push(v); structural(); } };
      input.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === ",") { ev.preventDefault(); add(); } });
      return h("div", {}, h("div", { class: "chips" }, data.map((t, i) => h("span", { class: "chip" }, String(t), btn("✕", () => { data.splice(i, 1); structural(); }, "", "Entfernen")))), input);
    }
    if (s.typ === "skills" || s.typ === "sprachen") {
      const nk = s.typ === "skills" ? "name" : "sprache";
      return h("div", {},
        data.map((r, i) => {
          const sel = h("select", { "aria-label": "Niveau" }, E.NIVEAU_LABELS.map((l, n) => h("option", { value: n + 1 }, `${n + 1} – ${l}`)));
          sel.value = String(r.niveau || 3);
          if (!r.niveau) r.niveau = 3;
          sel.addEventListener("change", () => { r.niveau = Number(sel.value); changed(); });
          const name = h("input", { type: "text", placeholder: s.typ === "skills" ? "Kenntnis" : "Sprache" });
          name.value = r[nk] || "";
          name.addEventListener("input", () => { r[nk] = name.value; changed(); });
          return h("div", { class: "row" }, name, sel, btn("✕", () => { data.splice(i, 1); structural(); }, "icon del", "Entfernen"));
        }),
        btn("+ Zeile", () => { data.push({ [nk]: "", niveau: 3 }); structural(); }, "add"));
    }
    const edu = key === "ausbildung" || data.some((e) => e && e.abschluss);
    return h("div", {}, data.map((_, i) => entryEditor(data, i, edu)),
      btn("+ Eintrag", () => { data.push(edu ? { zeitraum: "", abschluss: "", institution: "", ort: "" } : { zeitraum: "", position: "", arbeitgeber: "", ort: "" }); structural(); }, "add"));
  }

  function sectionCard(col, i) {
    const lay = ensureLayout(), list = lay[col], s = list[i];
    const title = h("input", { type: "text", class: "title", value: s.titel, "aria-label": "Titel" });
    title.addEventListener("input", () => { s.titel = title.value; changed(); });
    const other = col === "sidebar" ? "main" : "sidebar";
    const head = h("div", { class: "card-head" }, title,
      btn("↑", () => moveIn(list, i, -1) && structural(), "icon", "Nach oben"),
      btn("↓", () => moveIn(list, i, 1) && structural(), "icon", "Nach unten"),
      btn("⇄", () => { list.splice(i, 1); lay[other].push(s); structural(); }, "icon", col === "sidebar" ? "In die Hauptspalte" : "In die Seitenleiste"),
      btn("✕", () => { if (confirm(`Abschnitt „${s.titel}“ entfernen? Die Inhalte bleiben im YAML erhalten.`)) { list.splice(i, 1); structural(); } }, "icon del", "Abschnitt entfernen"));
    const body = s.typ === "kontakt" ? h("p", { class: "tip" }, "Zeigt die persönlichen Daten (oben).") : listEditor(s);
    return h("div", { class: "card" }, head, body);
  }

  function addSectionCard() {
    const typ = h("select", {}, Object.entries(E.TYPE_LABELS).map(([k, l]) => h("option", { value: k }, l)));
    const titel = h("input", { type: "text", placeholder: "Titel, z. B. Zertifikate" });
    const spalte = h("select", {}, h("option", { value: "main" }, "Hauptspalte"), h("option", { value: "sidebar" }, "Seitenleiste"));
    const go = () => {
      const t = titel.value.trim(); if (!t) { titel.focus(); return; }
      const lay = ensureLayout();
      const taken = new Set([...lay.sidebar, ...lay.main].map((x) => x.key).concat(Object.keys(S.cv)));
      let key = E.slug(t), n = 2; while (taken.has(key)) key = E.slug(t) + "_" + n++;
      lay[spalte.value].push({ key, titel: t, typ: typ.value });
      S.cv[key] = typ.value === "text" ? "" : [];
      structural();
    };
    return h("div", { class: "card" }, h("h2", {}, "Abschnitt hinzufügen"),
      h("div", { class: "add-section", style: "margin-top:8px" }, titel, typ, btn("+", go, "primary")), h("div", { style: "margin-top:6px" }, spalte));
  }

  function cvForm(root) {
    root.append(personCard());
    const lay = ensureLayout();
    const names = { sidebar: "Seitenleiste", main: "Hauptspalte" };
    for (const col of E.COLUMNS) {
      root.append(h("div", { class: "col-title" }, names[col]));
      lay[col].forEach((_, i) => root.append(sectionCard(col, i)));
    }
    root.append(addSectionCard());
  }

  // ── Formular: Anschreiben ──────────────────────────────────
  function briefForm(root) {
    const b = S.brief;
    root.append(h("div", { class: "card" }, h("h2", {}, "Empfänger"),
      h("div", { class: "grid", style: "margin-top:8px" },
        field("Firma *", b, "firma", { full: true }), field("Ansprechpartner", b, "ansprechpartner", { full: true }),
        field("Straße *", b, "strasse", { full: true }), field("PLZ und Ort *", b, "plz_ort", { full: true }))));
    root.append(h("div", { class: "card" }, h("h2", {}, "Brief"),
      h("div", { class: "grid", style: "margin-top:8px" },
        field("Datum *", b, "datum"), field("Anrede *", b, "anrede"),
        field("Betreff *", b, "betreff", { full: true }),
        field("Text (Absätze durch Leerzeile trennen) *", b, "text", { area: true, rows: 16, full: true, get: E.htmlToText, set: E.textToHtml }))));
  }

  function renderForm() {
    const root = $("#form");
    const scroll = window.scrollY;
    root.replaceChildren();
    (S.tab === "cv" ? cvForm : briefForm)(root);
    window.scrollTo(0, scroll);
  }

  // ── YAML-Modus ─────────────────────────────────────────────
  function toYaml() {
    const obj = S.tab === "cv" ? E.clean(S.cv) : E.clean(S.brief);
    if (S.tab === "cv" && obj["persönliche_daten"]) delete obj["persönliche_daten"].foto;
    if (S.tab === "cv" && obj.sektionen && JSON.stringify(obj.sektionen) === JSON.stringify(E.defaultLayout())) delete obj.sektionen;
    return jsyaml.dump(obj, { lineWidth: 100, noRefs: true, sortKeys: false });
  }

  function yamlInput() {
    const text = $("#yaml").value;
    try {
      const obj = jsyaml.load(text);
      if (obj === null || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Oben muss eine Zuordnung (Schlüssel: Wert) stehen.");
      parseError = "";
      if (S.tab === "cv") { S.cv = Object.assign({}, obj); }
      else S.brief = Object.assign({}, obj);
    } catch (e) {
      parseError = String(e.reason ? `${e.reason} (Zeile ${e.mark.line + 1})` : e.message);
    }
    changed();
  }

  // ── Modus/Tab-Wechsel ──────────────────────────────────────
  function setMode(m) {
    if (m === "form" && parseError) { alert("Das YAML enthält noch einen Syntaxfehler – bitte zuerst korrigieren."); return; }
    S.mode = m;
    refreshChrome();
    if (m === "yaml") $("#yaml").value = toYaml(); else renderForm();
    update(); save();
  }
  function refreshChrome() {
    document.querySelectorAll("#mode button").forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    $("#form").hidden = S.mode !== "form";
    $("#yaml").hidden = S.mode !== "yaml";
  }
  function setTab(t) {
    if (parseError) { alert("Das YAML enthält noch einen Syntaxfehler – bitte zuerst korrigieren."); return; }
    S.tab = t; refreshChrome();
    if (S.mode === "yaml") $("#yaml").value = toYaml(); else renderForm();
    update(); save();
  }

  // ── Beispiel / Leeren / Import / Export ────────────────────
  function reload() {
    parseError = "";
    if (S.mode === "yaml") $("#yaml").value = toYaml(); else renderForm();
    update(); save();
  }
  function download(name, text, type) {
    const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const baseName = () => E.slug((S.cv["persönliche_daten"] || {}).name || "lebenslauf");

  function wire() {
    document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    document.querySelectorAll("#mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    const sel = $("#style");
    E.styles().forEach((s) => sel.append(h("option", { value: s.id }, s.label)));
    sel.value = S.style;
    sel.addEventListener("change", () => { S.style = sel.value; changed(); });
    $("#yaml").addEventListener("input", yamlInput);
    $("#load-example").addEventListener("click", () => {
      if (!confirm("Aktuelle Eingaben durch das Beispiel ersetzen?")) return;
      const ex = E.examples();
      if (S.tab === "cv") S.cv = ex.cv; else S.brief = ex.brief;
      reload();
    });
    $("#clear").addEventListener("click", () => {
      if (!confirm("Alle Eingaben dieses Dokuments löschen?")) return;
      if (S.tab === "cv") { S.cv = E.emptyCV(); S.foto = ""; } else S.brief = E.emptyBrief();
      reload();
    });
    $("#export").addEventListener("click", () => {
      const name = S.tab === "cv" ? baseName() : "anschreiben_" + E.slug(S.brief.firma || "firma");
      download(name + ".yaml", toYaml(), "text/yaml");
    });
    $("#import").addEventListener("click", () => $("#import-file").click());
    $("#import-file").addEventListener("change", async (ev) => {
      const f = ev.target.files[0]; ev.target.value = "";
      if (!f) return;
      try {
        const obj = jsyaml.load(await f.text());
        if (obj === null || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Keine gültige YAML-Datei.");
        if (S.tab === "cv") S.cv = obj; else S.brief = obj;
        reload();
      } catch (e) { alert("Import fehlgeschlagen: " + e.message); }
    });
    $("#print").addEventListener("click", () => {
      const w = $("#frame").contentWindow;
      w.focus(); w.print();
    });
    $("#save-html").addEventListener("click", () => download((S.tab === "cv" ? baseName() : "anschreiben") + ".html", S.lastHtml || "", "text/html"));
  }

  load();
  wire();
  refreshChrome();
  if (S.mode === "yaml") $("#yaml").value = toYaml(); else renderForm();
  update();
})();
