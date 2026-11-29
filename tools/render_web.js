// Hilfsskript für tools/check_web.py: rendert Templates mit der Web-Engine (docs/minijinja.js).
// Eingabe (stdin): JSON-Liste [{id, template, context}], Ausgabe (stdout): JSON {id: html | {error}}.
const fs = require("fs");
const path = require("path");

const docs = path.join(__dirname, "..", "docs");
globalThis.window = globalThis;
require(path.join(docs, "bundle.js"));
const MiniJinja = require(path.join(docs, "minijinja.js"));

const env = MiniJinja.createEnvironment(window.CV_BUNDLE.templates);
const jobs = JSON.parse(fs.readFileSync(0, "utf8"));
const result = {};
for (const job of jobs) {
  try {
    result[job.id] = env.render(job.template, job.context);
  } catch (e) {
    result[job.id] = { error: String(e && e.message ? e.message : e) };
  }
}
process.stdout.write(JSON.stringify(result));
