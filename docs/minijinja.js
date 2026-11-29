/* MiniJinja – kleine Jinja-Teilmenge für den Browser (keine Abhängigkeiten).
 *
 * Die Webseite rendert dieselben Templates wie der Python-Generator (templates/).
 * Diese Engine kann genau das, was diese Templates brauchen – nicht mehr:
 *
 *   Tags:     extends, block, include, from … import, macro, set, if/elif/else, for, Kommentare
 *   Ausdrücke: Strings, Zahlen, true/false/none, Listen, name.attr, name[idx], Makro-Aufrufe,
 *              or / and / not, == != < > <= >=, in, is [not] <test>, + - * / // % ~,
 *              Inline-If (a if b else c), Filter (safe, e, trim, replace, join, default, length, upper, lower)
 *   Verhalten: Autoescape (wie Jinja), trim_blocks und lstrip_blocks (wie im Python-Generator)
 *
 * Alles andere wirft einen verständlichen Fehler. `uv run tools/check_web.py` prüft, dass Python
 * (Jinja) und diese Engine für die Beispieldaten identisches HTML erzeugen.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MiniJinja = api;
})(typeof self !== "undefined" ? self : globalThis, function () {
  "use strict";

  class TemplateError extends Error {}

  /** Bereits escapter HTML-Text (Ergebnis von |safe und von Makros). */
  class Safe {
    constructor(s) { this.s = String(s); }
    toString() { return this.s; }
  }

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&#34;" };
  const escapeHtml = (s) => String(s).replace(/[&<>'"]/g, (c) => ESC[c]);

  const IDENT = "[\\p{L}_][\\p{L}\\p{N}_]*";
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // ───────────────────────── Lexer (Template-Ebene) ─────────────────────────

  function countLines(s) {
    let n = 0;
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) n++;
    return n;
  }

  /** Zerlegt den Quelltext in Text-, Variablen-, Block- und Kommentar-Stücke (trim_blocks + lstrip_blocks). */
  function lex(src, name) {
    const chunks = [];
    const re = /\{\{|\{%|\{#/g;
    let pos = 0;
    let line = 1;
    let lineStart = true;
    let m;
    while ((m = re.exec(src))) {
      let text = src.slice(pos, m.index);
      const open = m[0];
      const close = open === "{{" ? "}}" : open === "{%" ? "%}" : "#}";
      const end = src.indexOf(close, m.index + 2);
      if (end < 0) throw new TemplateError(`${name}: '${open}' nicht geschlossen (Zeile ${line + countLines(text)})`);

      if (open !== "{{") {
        // lstrip_blocks: Einrückung vor Block-/Kommentar-Tags entfernen, wenn nur Leerraum in der Zeile steht
        const l = text.lastIndexOf("\n") + 1;
        if ((l > 0 || lineStart) && /^[ \t]*$/.test(text.slice(l))) text = text.slice(0, l);
      }
      if (text) {
        chunks.push({ t: "text", v: text, line });
        lineStart = text.endsWith("\n");
      }
      line += countLines(src.slice(pos, m.index));

      const inner = src.slice(m.index + 2, end);
      const kind = open === "{{" ? "var" : open === "{%" ? "block" : "comment";
      if (kind !== "comment" && (/^[-+]/.test(inner) || /[-+]$/.test(inner))) {
        throw new TemplateError(`${name}:${line}: Whitespace-Steuerung ({%- … -%}) wird nicht unterstützt`);
      }
      chunks.push({ t: kind, v: inner.trim(), line });
      line += countLines(inner);
      pos = end + 2;

      if (kind === "var") {
        lineStart = false;
      } else if (src[pos] === "\n") {          // trim_blocks: erstes Newline nach dem Tag entfernen
        pos += 1; line += 1; lineStart = true;
      } else if (src.startsWith("\r\n", pos)) {
        pos += 2; line += 1; lineStart = true;
      } else {
        lineStart = false;
      }
      re.lastIndex = pos;
    }
    if (pos < src.length) chunks.push({ t: "text", v: src.slice(pos), line });
    return chunks;
  }

  // ───────────────────────── Ausdrücke ─────────────────────────

  const TOKEN = new RegExp(
    `\\s*(?:('(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")|(\\d+(?:\\.\\d+)?)|(${IDENT})|(==|!=|<=|>=|\\/\\/|[-+*\\/%~()\\[\\],.|<>=]))`,
    "uy"
  );

  function unquote(s) {
    return s.slice(1, -1).replace(/\\(.)/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
  }

  function tokenize(src, where) {
    const toks = [];
    let pos = 0;
    while (pos < src.length) {
      if (/^\s*$/.test(src.slice(pos))) break;
      TOKEN.lastIndex = pos;
      const m = TOKEN.exec(src);
      if (!m) throw new TemplateError(`${where}: Unerwartetes Zeichen »${src.slice(pos, pos + 12).trim()}« in »${src.trim()}«`);
      pos = TOKEN.lastIndex;
      if (m[1] !== undefined) toks.push({ k: "str", v: unquote(m[1]) });
      else if (m[2] !== undefined) toks.push({ k: "num", v: Number(m[2]) });
      else if (m[3] !== undefined) toks.push({ k: "name", v: m[3] });
      else toks.push({ k: "op", v: m[4] });
    }
    return toks;
  }

  const LITERALS = { true: true, True: true, false: false, False: false, none: null, None: null };

  function parseExpr(src, where) {
    const toks = tokenize(src, where);
    let i = 0;
    const isOp = (v, o = 0) => toks[i + o] && toks[i + o].k === "op" && toks[i + o].v === v;
    const isName = (v, o = 0) => toks[i + o] && toks[i + o].k === "name" && toks[i + o].v === v;
    const fail = (msg) => { throw new TemplateError(`${where}: ${msg} in »${src.trim()}«`); };
    const expectOp = (v) => { if (!isOp(v)) fail(`'${v}' erwartet`); i++; };

    function args(close) {
      const list = [];
      while (!isOp(close)) {
        list.push(cond());
        if (isOp(",")) i++; else break;
      }
      expectOp(close);
      return list;
    }

    function cond() {
      const a = or();
      if (isName("if")) {
        i++;
        const test = or();
        let b = null;
        if (isName("else")) { i++; b = cond(); }
        return { t: "cond", test, a, b };
      }
      return a;
    }
    function or() { let l = and(); while (isName("or")) { i++; l = { t: "or", l, r: and() }; } return l; }
    function and() { let l = not(); while (isName("and")) { i++; l = { t: "and", l, r: not() }; } return l; }
    function not() { if (isName("not")) { i++; return { t: "not", e: not() }; } return compare(); }
    function compare() {
      let l = add();
      for (;;) {
        const t = toks[i];
        if (!t) break;
        if (t.k === "op" && ["==", "!=", "<", ">", "<=", ">="].includes(t.v)) { i++; l = { t: "cmp", op: t.v, l, r: add() }; }
        else if (isName("in")) { i++; l = { t: "in", l, r: add(), neg: false }; }
        else if (isName("not") && isName("in", 1)) { i += 2; l = { t: "in", l, r: add(), neg: true }; }
        else if (isName("is")) {
          i++;
          let neg = false;
          if (isName("not")) { i++; neg = true; }
          const n = toks[i++];
          if (!n || n.k !== "name") fail("Name des Tests erwartet");
          l = { t: "is", e: l, test: n.v, neg };
        } else break;
      }
      return l;
    }
    function add() {
      let l = mul();
      while (isOp("+") || isOp("-") || isOp("~")) { const op = toks[i++].v; l = { t: "bin", op, l, r: mul() }; }
      return l;
    }
    function mul() {
      let l = unary();
      while (isOp("*") || isOp("/") || isOp("//") || isOp("%")) { const op = toks[i++].v; l = { t: "bin", op, l, r: unary() }; }
      return l;
    }
    function unary() {
      if (isOp("-")) { i++; return { t: "neg", e: unary() }; }
      if (isOp("+")) { i++; return unary(); }
      return postfix(primary());
    }
    function primary() {
      const t = toks[i++];
      if (!t) fail("Ausdruck endet unerwartet");
      if (t.k === "str" || t.k === "num") return { t: "lit", v: t.v };
      if (t.k === "name") return has(LITERALS, t.v) ? { t: "lit", v: LITERALS[t.v] } : { t: "name", name: t.v };
      if (t.v === "(") { const e = cond(); expectOp(")"); return e; }
      if (t.v === "[") return { t: "list", items: args("]") };
      return fail(`Unerwartetes Token '${t.v}'`);
    }
    function postfix(e) {
      for (;;) {
        if (isOp(".")) {
          i++;
          const n = toks[i++];
          if (!n || n.k !== "name") fail("Attributname erwartet");
          e = { t: "attr", o: e, name: n.v };
        } else if (isOp("[")) {
          i++;
          const idx = cond();
          expectOp("]");
          e = { t: "index", o: e, i: idx };
        } else if (isOp("(")) {
          i++;
          e = { t: "call", f: e, args: args(")") };
        } else if (isOp("|")) {
          i++;
          const n = toks[i++];
          if (!n || n.k !== "name") fail("Filtername erwartet");
          let fargs = [];
          if (isOp("(")) { i++; fargs = args(")"); }
          e = { t: "filter", e, name: n.v, args: fargs };
        } else return e;
      }
    }

    const e = cond();
    if (i < toks.length) fail(`Unerwartetes Token '${toks[i].v}'`);
    return e;
  }

  // ───────────────────────── Parser (Tags → Baum) ─────────────────────────

  const RE_TAG = /^(\w+)(?:\s+([\s\S]*))?$/;
  const RE_FOR = new RegExp(`^(${IDENT})\\s+in\\s+([\\s\\S]+)$`, "u");
  const RE_SET = new RegExp(`^(${IDENT})\\s*=\\s*([\\s\\S]+)$`, "u");
  const RE_MACRO = new RegExp(`^(${IDENT})\\s*\\(([\\s\\S]*)\\)\\s*$`, "u");
  const RE_FROM = /^("[^"]*"|'[^']*')\s+import\s+([\s\S]+)$/;
  const NOT_SUPPORTED = ["with", "filter", "call", "raw", "import", "do", "autoescape", "macro_call"];

  function parseTemplate(src, name) {
    const chunks = lex(src, name);
    let i = 0;
    let extendsName = null;

    function parseUntil(stops) {
      const nodes = [];
      while (i < chunks.length) {
        const c = chunks[i];
        const where = `${name}:${c.line}`;
        if (c.t === "text") { nodes.push({ t: "text", v: c.v }); i++; continue; }
        if (c.t === "comment") { i++; continue; }
        if (c.t === "var") { nodes.push({ t: "out", e: parseExpr(c.v, where), where }); i++; continue; }

        const m = RE_TAG.exec(c.v);
        if (!m) throw new TemplateError(`${where}: Leerer oder ungültiger Tag`);
        const kw = m[1];
        const rest = (m[2] || "").trim();
        if (stops.includes(kw)) return { nodes, kw, rest };
        i++;

        switch (kw) {
          case "if": {
            const branches = [];
            let cond = parseExpr(rest, where);
            let r = parseUntil(["elif", "else", "endif"]);
            branches.push({ cond, body: r.nodes });
            for (;;) {
              if (r.kw === "elif") { i++; cond = parseExpr(r.rest, where); r = parseUntil(["elif", "else", "endif"]); branches.push({ cond, body: r.nodes }); }
              else if (r.kw === "else") { i++; r = parseUntil(["endif"]); branches.push({ cond: null, body: r.nodes }); }
              else { i++; break; }
            }
            nodes.push({ t: "if", branches });
            break;
          }
          case "for": {
            const f = RE_FOR.exec(rest);
            if (!f) throw new TemplateError(`${where}: for-Schleife nur in der Form »for x in liste« unterstützt`);
            const r = parseUntil(["endfor"]);
            i++;
            nodes.push({ t: "for", var: f[1], seq: parseExpr(f[2], where), body: r.nodes });
            break;
          }
          case "set": {
            const s = RE_SET.exec(rest);
            if (!s) throw new TemplateError(`${where}: set nur in der Form »set name = ausdruck« unterstützt`);
            nodes.push({ t: "set", name: s[1], e: parseExpr(s[2], where) });
            break;
          }
          case "macro": {
            const mm = RE_MACRO.exec(rest);
            if (!mm) throw new TemplateError(`${where}: ungültige Makro-Definition »${rest}«`);
            const params = mm[2].split(",").map((p) => p.trim()).filter(Boolean).map((p) => {
              const [pn, ...def] = p.split("=");
              return { name: pn.trim(), def: def.length ? parseExpr(def.join("="), where) : null };
            });
            const r = parseUntil(["endmacro"]);
            i++;
            nodes.push({ t: "macro", name: mm[1], params, body: r.nodes });
            break;
          }
          case "block": {
            const r = parseUntil(["endblock"]);
            i++;
            nodes.push({ t: "block", name: rest, body: r.nodes });
            break;
          }
          case "extends": {
            extendsName = String(evalExpr(parseExpr(rest, where), new Scope(null), null));
            break;
          }
          case "include":
            nodes.push({ t: "include", e: parseExpr(rest, where) });
            break;
          case "from": {
            const f = RE_FROM.exec(rest);
            if (!f) throw new TemplateError(`${where}: from-Import nur in der Form »from "datei" import name« unterstützt`);
            const names = f[2].split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
              const [a, b] = s.split(/\s+as\s+/);
              return { name: a, as: b || a };
            });
            nodes.push({ t: "from", tpl: unquote(f[1]), names });
            break;
          }
          default:
            throw new TemplateError(
              NOT_SUPPORTED.includes(kw)
                ? `${where}: Tag »${kw}« wird von der Web-Engine nicht unterstützt`
                : `${where}: Unbekannter oder unerwarteter Tag »${kw}«`
            );
        }
      }
      if (stops.length) throw new TemplateError(`${name}: Block nicht geschlossen (erwartet: ${stops.join(" / ")})`);
      return { nodes };
    }

    const { nodes } = parseUntil([]);
    return { nodes, extends: extendsName };
  }

  // ───────────────────────── Auswertung ─────────────────────────

  class Scope {
    constructor(parent) { this.vars = new Map(); this.parent = parent || null; }
    get(n) {
      for (let s = this; s; s = s.parent) if (s.vars.has(n)) return s.vars.get(n);
      return undefined;
    }
    set(n, v) { this.vars.set(n, v); }
  }

  class Macro {
    constructor(def, scope) { this.def = def; this.scope = scope; }
  }

  const plain = (v) => (v instanceof Safe ? v.s : v);

  function show(v) {
    if (v === undefined || v === null) return "";
    if (v instanceof Safe) return v.s;
    if (typeof v === "boolean") return v ? "True" : "False";
    return String(v);
  }

  function truthy(v) {
    if (v instanceof Safe) return v.s !== "";
    if (Array.isArray(v)) return v.length > 0;
    if (v instanceof Macro) return true;
    if (v && typeof v === "object") return Object.keys(v).length > 0;
    return !!v;
  }

  function getAttr(o, k) {
    o = plain(o);
    k = plain(k);
    if (o === undefined || o === null) return undefined;
    if (Array.isArray(o)) return typeof k === "number" ? o[k < 0 ? o.length + k : k] : undefined;
    if (typeof o === "object" && !(o instanceof Macro)) return has(o, k) ? o[k] : undefined;
    return undefined;
  }

  const TESTS = {
    string: (v) => typeof v === "string" || v instanceof Safe,
    defined: (v) => v !== undefined,
    undefined: (v) => v === undefined,
    none: (v) => v === null,
    number: (v) => typeof v === "number",
    boolean: (v) => typeof v === "boolean",
    mapping: (v) => !!v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Safe) && !(v instanceof Macro),
    sequence: (v) => Array.isArray(v) || typeof v === "string",
    iterable: (v) => Array.isArray(v) || typeof v === "string",
  };

  const FILTERS = {
    safe: (v) => (v instanceof Safe ? v : new Safe(show(v))),
    e: (v) => (v instanceof Safe ? v : new Safe(escapeHtml(show(v)))),
    escape: (v) => FILTERS.e(v),
    trim: (v) => { const s = show(v).trim(); return v instanceof Safe ? new Safe(s) : s; },
    replace: (v, a, b) => { const s = show(v).split(show(a)).join(show(b)); return v instanceof Safe ? new Safe(s) : s; },
    join: (v, sep = "") => (Array.isArray(v) ? v.map(show).join(show(sep)) : show(v)),
    default: (v, d = "") => (v === undefined ? d : v),
    d: (v, d = "") => (v === undefined ? d : v),
    length: (v) => (v === undefined || v === null ? 0 : Array.isArray(v) || typeof v === "string" ? v.length : Object.keys(v).length),
    upper: (v) => show(v).toUpperCase(),
    lower: (v) => show(v).toLowerCase(),
  };

  function evalExpr(n, sc, env) {
    const ev = (x) => evalExpr(x, sc, env);
    switch (n.t) {
      case "lit": return n.v;
      case "name": return sc.get(n.name);
      case "attr": return getAttr(ev(n.o), n.name);
      case "index": return getAttr(ev(n.o), ev(n.i));
      case "list": return n.items.map(ev);
      case "or": { const l = ev(n.l); return truthy(l) ? l : ev(n.r); }
      case "and": { const l = ev(n.l); return truthy(l) ? ev(n.r) : l; }
      case "not": return !truthy(ev(n.e));
      case "neg": return -ev(n.e);
      case "cond": return truthy(ev(n.test)) ? ev(n.a) : n.b ? ev(n.b) : undefined;
      case "cmp": {
        const a = plain(ev(n.l)), b = plain(ev(n.r));
        switch (n.op) {
          case "==": return a === b;
          case "!=": return a !== b;
          case "<": return a < b;
          case ">": return a > b;
          case "<=": return a <= b;
          default: return a >= b;
        }
      }
      case "in": {
        const a = plain(ev(n.l)), b = plain(ev(n.r));
        const r = Array.isArray(b) ? b.includes(a)
          : typeof b === "string" ? b.includes(String(a))
          : b && typeof b === "object" ? has(b, a) : false;
        return n.neg ? !r : r;
      }
      case "is": {
        const t = TESTS[n.test];
        if (!t) throw new TemplateError(`Test »${n.test}« wird nicht unterstützt`);
        const r = t(ev(n.e));
        return n.neg ? !r : r;
      }
      case "bin": {
        const a = plain(ev(n.l)), b = plain(ev(n.r));
        switch (n.op) {
          case "+": return a + b;
          case "-": return a - b;
          case "*": return a * b;
          case "/": return a / b;
          case "//": return Math.floor(a / b);
          case "%": return a % b;
          default: return show(a) + show(b); // ~
        }
      }
      case "call": {
        const f = ev(n.f);
        if (!(f instanceof Macro)) throw new TemplateError("Aufgerufen werden können nur Makros");
        return callMacro(f, n.args.map(ev), env);
      }
      case "filter": {
        const f = FILTERS[n.name];
        if (!f) throw new TemplateError(`Filter »${n.name}« wird nicht unterstützt`);
        return f(ev(n.e), ...n.args.map(ev));
      }
      default: throw new TemplateError(`Interner Fehler: Knoten ${n.t}`);
    }
  }

  function callMacro(m, args, env) {
    const sc = new Scope(m.scope);
    m.def.params.forEach((p, i) => {
      sc.set(p.name, i < args.length ? args[i] : p.def ? evalExpr(p.def, m.scope, env) : undefined);
    });
    const out = [];
    renderNodes(m.def.body, sc, out, env, null);
    return new Safe(out.join(""));
  }

  function renderNodes(nodes, sc, out, env, blocks) {
    for (const n of nodes) {
      switch (n.t) {
        case "text": out.push(n.v); break;
        case "out": {
          const v = evalExpr(n.e, sc, env);
          out.push(v instanceof Safe ? v.s : escapeHtml(show(v)));
          break;
        }
        case "if":
          for (const b of n.branches) {
            if (b.cond === null || truthy(evalExpr(b.cond, sc, env))) { renderNodes(b.body, sc, out, env, blocks); break; }
          }
          break;
        case "for": {
          const seq = evalExpr(n.seq, sc, env);
          const items = Array.isArray(seq) ? seq : seq && typeof seq === "object" ? Object.keys(seq) : [];
          const inner = new Scope(sc);
          items.forEach((item, idx) => {
            inner.set(n.var, item);
            inner.set("loop", { index: idx + 1, index0: idx, first: idx === 0, last: idx === items.length - 1, length: items.length });
            renderNodes(n.body, inner, out, env, blocks);
          });
          break;
        }
        case "set": sc.set(n.name, evalExpr(n.e, sc, env)); break;
        case "macro": sc.set(n.name, new Macro(n, sc)); break;
        case "block": renderNodes((blocks && blocks[n.name] ? blocks[n.name] : n).body, new Scope(sc), out, env, blocks); break;
        case "include": renderTemplate(env, show(plain(evalExpr(n.e, sc, env))), new Scope(sc), out, null); break;
        case "from": {
          const mod = env.module(n.tpl);
          for (const { name, as } of n.names) {
            if (!mod.has(name)) throw new TemplateError(`${n.tpl}: »${name}« nicht gefunden`);
            sc.set(as, mod.get(name));
          }
          break;
        }
        default: throw new TemplateError(`Interner Fehler: Knoten ${n.t}`);
      }
    }
  }

  function collectBlocks(nodes, into) {
    for (const n of nodes) {
      if (n.t === "block") {
        if (!has(into, n.name)) into[n.name] = n;
        collectBlocks(n.body, into);
      } else if (n.t === "if") n.branches.forEach((b) => collectBlocks(b.body, into));
      else if (n.t === "for") collectBlocks(n.body, into);
    }
  }

  function renderTemplate(env, name, sc, out, blocks) {
    const tpl = env.load(name);
    if (tpl.extends) {
      const overrides = Object.assign({}, blocks || {});
      collectBlocks(tpl.nodes, overrides);
      // Top-Level-Definitionen des Kind-Templates (set/macro/from) gelten auch für die Blöcke
      renderNodes(tpl.nodes.filter((n) => ["set", "macro", "from"].includes(n.t)), sc, [], env, null);
      renderTemplate(env, tpl.extends, sc, out, overrides);
      return;
    }
    renderNodes(tpl.nodes, sc, out, env, blocks);
  }

  /** @param {Object<string,string>} templates Name → Quelltext (z. B. "sections/tags.html") */
  function createEnvironment(templates) {
    const asts = new Map();
    const modules = new Map();
    const env = {
      load(name) {
        if (!asts.has(name)) {
          if (!has(templates, name)) throw new TemplateError(`Template nicht gefunden: ${name}`);
          // Jinja entfernt (ohne keep_trailing_newline) ein einzelnes Newline am Dateiende
          asts.set(name, parseTemplate(templates[name].replace(/\r?\n$/, ""), name));
        }
        return asts.get(name);
      },
      module(name) {
        if (!modules.has(name)) {
          const sc = new Scope(null);
          renderNodes(env.load(name).nodes, sc, [], env, null);
          modules.set(name, sc.vars);
        }
        return modules.get(name);
      },
      render(name, context) {
        const sc = new Scope(null);
        for (const [k, v] of Object.entries(context)) sc.set(k, v);
        const out = [];
        renderTemplate(env, name, sc, out, null);
        return out.join("");
      },
    };
    return env;
  }

  return { createEnvironment, TemplateError };
});
