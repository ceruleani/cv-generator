/* Oberfläche: Formular + YAML-Editor + Live-Vorschau. Alle Daten bleiben im Browser. */
(function () {
  "use strict";
  const E = window.CVEngine;
  const $ = (s) => document.querySelector(s);
  const KEY = "cv-generator-v1";

  // ── Zustand ────────────────────────────────────────────────
  let S = { design:E.design(), cv: null, brief: null, foto: "", style: "horizont", tab: "cv", mode: "form" };

  let letters = [], index = 0, dirty = false, revision = 0;
  function load() {
    const ex = E.examples();
    S.cv = ex.cv; S.brief = ex.brief; S.brief.datum = E.heute();
    letters = [S.brief];
    try { $("#legacy").hidden = !localStorage.getItem(KEY); } catch {}
  }
  const past = [], future = [], folded = new Map();
  let current, saved, lastField, lastTime=0;
  function snapshot() {
    const {photo,...data}=project();
    return {data:JSON.stringify(data),photo,index,tab:S.tab};
  }
  function same(a,b) { return a?.data===b.data && a?.photo===b.photo; }
  function controls() {
    dirty=!!parseError || !same(current,saved);
    $("#state").textContent=dirty ? "Ungespeichert" : saved.label;
    $("#undo").disabled=!past.length || !!parseError;
    $("#redo").disabled=!future.length || !!parseError;
    $("#export").disabled=!!parseError;
  }
  function baseline(label) {
    past.length=future.length=0;
    saved=current=snapshot(); saved.label=label; lastField=null; controls();
  }
  function save() {
    if(!parseError) {
      const next=snapshot(), field=document.activeElement, now=Date.now();
      if(!same(current,next)){
        if(!field?.matches("textarea,input:not([type=file])") || lastField!==field || now-lastTime>700) {
          past.push(current);
          if(past.length>40) past.shift();
        }
        future.length=0;
        lastTime=now; lastField=field;
      }
      current=next;
    }
    controls();
  }
  function travel(from,to) {
    if(!from.length || parseError)return;
    to.push(current); current=from.pop(); lastField=null;
    const d=JSON.parse(current.data);
    letters=d.letters; index=current.index;
    Object.assign(S,{cv:d.cv,brief:letters[index],foto:current.photo,style:d.style,design:E.design(d.design),tab:current.tab});
    $("#style").value=S.style;
    refreshChrome(); reload(false); controls();
  }
  window.addEventListener("beforeunload", ev => {
    if (dirty) { ev.preventDefault(); ev.returnValue = ""; }
  });
  function project() {
    letters[index] = S.brief;
    return {version:2,cv:S.cv,letters,photo:S.foto,style:S.style,design:S.design};
  }
  function canReplace() {
    return !dirty || confirm("Ungespeicherte Änderungen verwerfen?");
  }
  function showLetters() {
    letters[index] = S.brief;
    $("#letter-tools").hidden = S.tab !== "brief" || S.mode==="design";
    $("#letters").replaceChildren(...letters.map((b,i) =>
      h("option",{value:String(i)},(i+1)+". "+(b.firma || "Neues Anschreiben"))));
    $("#letters").value = String(index);
    $("#remove-letter").disabled = letters.length < 2;
  }
  function openProject(obj) {
    if (obj.version !== 2 || !obj.cv?.persönliche_daten || !Array.isArray(obj.letters) ||
        !obj.letters.length || obj.letters.some(b=>!b || typeof b!=="object" || Array.isArray(b)) ||
        !E.styles().some(st=>st.id===obj.style) ||
        (obj.photo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(obj.photo)))
      throw Error("Projektdatei ungültig");
    if (!canReplace()) return;
    index=0; letters=obj.letters;
    Object.assign(S,{cv:obj.cv,brief:letters[0],style:obj.style,design:E.design(obj.design),foto:obj.photo||"",tab:"cv",mode:"form"});
    $("#style").value=S.style;
    $(".scroll").scrollTop=$(".canvas").scrollTop=0;
    $("#yaml").value="";
    folded.clear(); refreshChrome(); reload(false); baseline("Projekt geöffnet");
  }
  function files() {
    $("#backup").onclick=()=>{
      if (parseError) return alert("Bitte YAML korrigieren.");
      download("bewerbung.json",JSON.stringify(project(),null,2),"application/json");
      saved=snapshot(); saved.label="Download gestartet"; lastField=null; controls();
    };
    $("#open").onclick=()=>$("#project-file").click();
    $("#project-file").onchange=async e=>{
      const f=e.target.files[0]; e.target.value="";
      if(f) try {openProject(JSON.parse(await f.text()));} catch(err){alert(err.message);}
    };
    $("#recover").onclick=()=>{
      const old=JSON.parse(localStorage.getItem(KEY));
      if(old) download("alter-entwurf.json",JSON.stringify({version:2,cv:old.cv,letters:[old.brief],style:old.style,photo:old.foto||""}),"application/json");
    };
    $("#forget").onclick=()=>{
      if(confirm("Alten Browserentwurf endgültig löschen? Vorher als Datei sichern.")){
        localStorage.removeItem(KEY); $("#legacy").hidden=true;
      }
    };
    $("#reset").onclick=()=>{if(confirm("Aktuelles Projekt aus der Sitzung entfernen? Ungespeicherte Änderungen gehen verloren.")){
      dirty=false; ++revision; clearTimeout(timer); $("#yaml").value=""; $("#form").replaceChildren(); $("#frame").srcdoc=""; location.reload();
    }};
    function switchTo(i,edited=true) {
      $(".scroll").scrollTop=$(".canvas").scrollTop=0;
      index=i; S.brief=letters[i]; reload(edited);
      if(!edited) { current.index=i; lastField=null; }
    }
    $("#duplicate").onclick=()=>{
      if(parseError)return;
      const copy=structuredClone(S.brief);
      Object.assign(copy,{firma:"",ansprechpartner:"",strasse:"",plz_ort:"",datum:E.heute(),anrede:""});
      letters.push(copy); switchTo(letters.length-1);
    };
    $("#duplicate").title="Betreff und Text übernehmen. Empfänger und Anrede bleiben leer.";
    $("#letters").onchange=e=>{if(!parseError) switchTo(Number(e.target.value),false);else showLetters();};
    $("#new-letter").onclick=()=>{if(!parseError){letters.push(E.emptyBrief());switchTo(letters.length-1);}};
    $("#remove-letter").onclick=()=>{
      if(!parseError && letters.length>1 && confirm("Dieses Anschreiben aus der Sitzung entfernen?")){
        letters.splice(index,1);switchTo(0);
      }
    };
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
    save(); revision++; lock(true); $("#frame").inert=true;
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
  function lock(value) {
    $("#print").disabled = $("#save-html").disabled = value;
  }
  function status(label,bad) {
    $("#status").textContent=label;
    $("#status").classList.toggle("bad",bad);
  }
  function update() {
    clearTimeout(timer);
    const id=++revision, frame=$("#frame");
    frame.inert=true;
    showLetters(); lock(true); status("Vorschau …",false);

    try {
      const v=S.tab==="cv"?E.validateCV(S.cv):E.validateBrief(S.brief);
      showMessages({...v,parse:parseError});
      const interactive=S.mode==="form";
      $("#quick-tip").hidden=!interactive;
      const planMode=interactive && S.style!=="midnight_cloud";
      const out=E.render(S.tab==="cv"?"lebenslauf":"anschreiben",S.cv,S.brief,S.foto,S.style,planMode,S.design);
      const html=planMode?Sage.html(out):out;
      frame.onload=async()=>{
        const doc=frame.contentDocument;
        if(id!==revision || !doc?.querySelector(".resume,.letter-container"))return;
        try{
          const targets=interactive?PreviewEdit.targets(doc,planMode?out:null):null;
          const result=await paginate(doc);
          if(id!==revision)return;
          S.lastHtml="<!doctype html>\n"+doc.documentElement.outerHTML;
          if(targets) PreviewEdit.bind(doc,targets,target=>{
            if(id!==revision || S.mode!=="form")return;
            PreviewEdit.open(S,target,()=>{renderForm();changed();});
          });
          fit(); frame.inert=false;
          const msg=result.error||parseError||v.errors[0];
          status(msg||result.label,!!msg);
          lock(!!msg);
        }catch(e){if(id===revision) status(e.message,true);}
      };
      frame.srcdoc=html;
    } catch(e){status(e.message,true);}
  }

  function fit() {
    const frame = $("#frame"), stage = $("#stage");
    const doc = frame.contentDocument;
    if (!doc || !doc.documentElement) return;
    const canvas=stage.parentElement;
    const width=canvas.clientWidth-2*parseFloat(getComputedStyle(canvas).paddingLeft);
    if(width<=0)return;
    const scale=Number($("#zoom").value)||Math.min(1,width/794);
    stage.style.width=Math.floor(794*scale)+"px";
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
      if (fileIn.files[0]) { const photo = await downscale(fileIn.files[0]); if (fileIn.isConnected) { S.foto=photo;changed();renderForm(); } }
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
        btn(S.foto ? "Foto ändern" : "Foto auswählen", () => fileIn.click(), "ghost"),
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
    const card=h("div", { class: "card" },head,body);
    const grip=h("span",{class:"grip",draggable:true,title:"Abschnitt auf einen anderen Abschnitt ziehen"},"⠿");
    card.prepend(grip);
    const fold=collapse(card,s.key,s.titel,false);
    title.addEventListener("input",()=>fold.textContent=title.value||"Abschnitt");
    grip.ondragstart=e=>{
      dragging={list,i,s}; e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setData("text/plain",s.titel);
    };
    grip.ondragend=()=>{dragging=null;card.classList.remove("drop");};
    card.ondragover=e=>{if(dragging){e.preventDefault();card.classList.add("drop");}};
    card.ondragleave=()=>card.classList.remove("drop");
    card.ondrop=e=>{
      card.classList.remove("drop");
      if(!dragging)return;
      e.preventDefault();
      const src=dragging; dragging=null;
      if(src.s===s)return;
      src.list.splice(src.i,1); list.splice(i,0,src.s); structural();
    };
    return card;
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
      folded.set(key,false); structural();
    };
    return h("div", { class: "card" }, h("h2", {}, "Abschnitt hinzufügen"),
      h("div", { class: "add-section", style: "margin-top:8px" }, titel, typ, btn("+", go, "primary")), h("div", { style: "margin-top:6px" }, spalte));
  }

  let dragging=null;
  function collapse(card,key,label,initial) {
    const content=h("div",{},...[...card.children].filter(n=>!n.matches(".grip")));
    const toggle=btn(label||"Abschnitt",()=>{folded.set(key,!content.hidden); sync();},"fold");
    function sync(){
      content.hidden=folded.get(key)??!initial;
      toggle.setAttribute("aria-expanded",String(!content.hidden));
    }
    card.append(toggle,content); sync();
    return toggle;
  }
  function cvForm(root) {
    const person=personCard();
    person.querySelector(".card-head").remove();
    collapse(person,"@person","Persönliche Daten",true);
    root.append(person);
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
    const scroll = $(".scroll").scrollTop;
    root.replaceChildren();
    (S.tab === "cv" ? cvForm : briefForm)(root);
    $(".scroll").scrollTop=scroll;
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
      if (S.tab === "cv") { S.cv = obj; }
      else S.brief = Object.assign({}, obj);
    } catch (e) {
      parseError = String(e.reason ? `${e.reason} (Zeile ${e.mark.line + 1})` : e.message);
    }
    changed();
  }

  // ── Modus/Tab-Wechsel ──────────────────────────────────────
  function setMode(m) {
    if (m !== "yaml" && parseError) { alert("Das YAML enthält noch einen Syntaxfehler – bitte zuerst korrigieren."); return; }
    if(S.mode===m)return;
    S.mode = m; $(".scroll").scrollTop=0;
    refreshChrome();
    if (m === "yaml") { $("#form").replaceChildren(); $("#yaml").value = toYaml(); } else { $("#yaml").value=""; renderForm(); }
    update();
  }
  function refreshChrome() {
    document.querySelectorAll("#mode button").forEach((b) => b.classList.toggle("on", b.dataset.mode === S.mode));
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === S.tab));
    $("#design").hidden=S.mode!=="design";
    syncDesign();
    $("#heading").textContent=S.mode==="design"?"Design anpassen":S.tab==="cv"?"Lebenslauf":"Anschreiben";
    document.querySelectorAll(".tabs button,#mode button").forEach(b=>b.setAttribute("aria-pressed",String(b.classList.contains("on"))));
    $("#form").hidden = S.mode !== "form";
    $("#yaml").hidden = S.mode !== "yaml";
  }
  function setTab(t) {
    if (parseError) { alert("Das YAML enthält noch einen Syntaxfehler – bitte zuerst korrigieren."); return; }
    letters[index]=S.brief; S.tab = t; current.tab=t; lastField=null; $(".scroll").scrollTop=$(".canvas").scrollTop=0; refreshChrome();
    if (S.mode === "yaml") { $("#form").replaceChildren(); $("#yaml").value = toYaml(); } else renderForm();
    update();
  }

  // ── Beispiel / Leeren / Import / Export ────────────────────
  function reload(edited=true) {
    parseError = "";
    if (S.mode === "yaml") { $("#form").replaceChildren(); $("#yaml").value = toYaml(); } else renderForm();
    update(); if(edited)save();
  }
  function download(name, text, type) {
    const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const baseName = () => E.slug((S.cv["persönliche_daten"] || {}).name || "lebenslauf");

  const palette=[
    ["Wald","#345845"],["Petrol","#08666d"],["Marine","#25486e"],
    ["Pflaume","#69416b"],["Bordeaux","#8b3848"],["Kupfer","#904b28"],["Graphit","#39414b"]
  ];
  function syncDesign(){
    const d=S.design;
    for(const button of document.querySelectorAll("#gallery button"))button.setAttribute("aria-pressed",String(button.dataset.theme===S.style));
    const wide=["folio","raster"].includes(S.style);
    $("#template-note").textContent=wide?"Die Kontaktzeile steht im Kopf. Weitere Inhalte der Seitenleiste folgen nach der Hauptspalte.":"";
    $("#template-note").hidden=!wide;
    $("#side").disabled=wide&&!S.foto;
    $("#side-label").textContent=wide?"Position des Fotos":"Seitenleiste im Lebenslauf";
    if(wide){
      const onRight=(S.style==="raster")!==(d.side==="right");
      $("#side").value=onRight?"right":"left";
    }
    $("#autoFit").checked=d.autoFit;
    for(const key of ["font","spacing","side","margin"])$("#"+key).value=String(d[key]);
    const accent=d.accent||Collection.themes[S.style]?.accent||(S.style==="sage"?"#3a4d40":"#0e7490");
    $("#accent").value=accent;
    $("#hex").textContent=accent.toUpperCase();
    $("#native-color").disabled=!d.accent;
    $("#reset-design").disabled=JSON.stringify(d)===JSON.stringify(E.design());
    for(const b of document.querySelectorAll("#palette button"))b.setAttribute("aria-pressed",String(d.accent===b.dataset.color));
    const [r,g,b]=accent.slice(1).match(/../g).map(hex=>{
      const c=parseInt(hex,16)/255;
      return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
    });
    $("#contrast").hidden=1.05/(0.2126*r+0.7152*g+0.0722*b+0.05)>=4.5;
  }
  function designTools(){
    const tiles=window.TEMPLATE_IMAGES;
    for(const {id,label} of E.styles().sort((a,b)=>Number(b.id==="horizont")-Number(a.id==="horizont")||Number(a.id==="midnight_cloud")-Number(b.id==="midnight_cloud"))){
      const button=h("button",{type:"button","data-theme":id,
        title:Collection.themes[id]?.label||label,
        onclick:()=>{if(S.style!==id){S.style=id;$("#style").value=id;syncDesign();changed();}}
      },tiles?.[id]?h("img",{src:tiles[id],alt:""}):null,h("span",{},label));
      $("#gallery").append(button);
    }
    function apply(patch){
      S.design=E.design(patch?{...S.design,...patch}:{});
      syncDesign(); changed();
    }
    for(const [name,color] of palette){
      const swatch=h("button",{type:"button",class:"swatch",title:name,"aria-label":name,
        "data-color":color,onclick:()=>apply({accent:color})});
      swatch.style.backgroundColor=color;
      $("#palette").append(swatch);
    }
    $("#autoFit").onchange=e=>apply({autoFit:e.target.checked});
    $("#accent").oninput=e=>apply({accent:e.target.value});
    $("#native-color").onclick=()=>apply({accent:""});
    $("#reset-design").onclick=()=>apply(null);
    for(const key of ["font","spacing","side","margin"]){
      $("#"+key).onchange=e=>{
        let v=e.target.value;
        if(key==="side"&&S.style==="raster")v=v==="left"?"right":"left";
        apply({[key]:["spacing","margin"].includes(key)?Number(v):v});
      };
    }
  }
  function wire() {
    designTools();
    $("#undo").onclick=()=>travel(past,future);
    $("#redo").onclick=()=>travel(future,past);
    document.addEventListener("keydown",ev=>{
      if($("#quick").open)return;
      if(ev.key==="Escape")$("details").open=false;
      if(!(ev.ctrlKey||ev.metaKey)||ev.altKey||parseError||ev.isComposing)return;
      const k=ev.key.toLowerCase();
      if(k==="s"){ev.preventDefault();$("#backup").click();}
      if(k!=="z" && k!=="y")return;
      if(ev.target.matches("input,textarea"))return;
      ev.preventDefault();
      $(k==="y"||ev.shiftKey?"#redo":"#undo").click();
    });
    document.addEventListener("click",ev=>{if(!ev.target.closest("summary"))$("details").open=false;});
    $("#zoom").onchange=fit;
    $("#mobile").onclick=()=>{
      const visible=document.body.classList.toggle("previewing");
      $("#mobile").textContent=visible?"Weiter bearbeiten":"Vorschau anzeigen";
      fit();
    };
    document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    document.querySelectorAll("#mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    const sel = $("#style");
    E.styles().forEach((s) => sel.append(h("option", { value: s.id }, s.label)));
    sel.value = S.style;
    sel.addEventListener("change", () => { S.style = sel.value; syncDesign(); changed(); });
    $("#yaml").addEventListener("input", yamlInput);
    $("#load-example").addEventListener("click", () => {
      if (!confirm("Aktuelle Eingaben durch das Beispiel ersetzen?")) return;
      const ex = E.examples();
      if (S.tab === "cv") { S.cv = ex.cv; S.foto=""; } else S.brief = ex.brief;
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
        if (!canReplace()) return;
        if (S.tab === "cv") { S.cv = obj; S.foto=""; } else S.brief = obj;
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
  wire(); files();
  refreshChrome();
  if (S.mode === "yaml") $("#yaml").value = toYaml(); else renderForm();
  baseline("Beispiel");
  update();
})();
