const fs = require('node:fs'),vm = require('node:vm'),assert = require('node:assert/strict');
const html = fs.readFileSync('docs/index.html','utf8');
const code = html.split('<script>')[1].split('</script>')[0];
new vm.Script(code);
const c = vm.createContext({});
vm.runInContext('self=window=globalThis;'+code.slice(0,code.indexOf('/* Oberfläche:')),c);
const E=c.CVEngine;
for(const {id} of E.styles()){
  const {cv,brief}=E.examples();
  assert.equal(E.validateCV(cv).errors.length,0);
  assert.equal(E.validateBrief(brief).errors.length,0);
  const a=E.render("lebenslauf",cv,brief,"",id);
  const b=E.render("anschreiben",cv,brief,"",id);
  assert(a.includes("Senior Projektmanager"));
  assert(b.includes("Digitalisierungsvorhaben"));
  assert(b.includes("Mit freundlichen Grüßen"));
  assert(!a.includes("fonts.googleapis.com"));
  assert(!b.includes("overflow: hidden !important"));
  const cloned=c.jsyaml.load(c.jsyaml.dump(cv));
  assert.equal(E.render("lebenslauf",cloned,brief,"",id),a);
  cv.persönliche_daten.name="Test & Text";
  assert(E.render("lebenslauf",cv,brief,"",id).includes("Test &amp; Text"));
  console.log(id, "CV und Brief, YAML und Sonderzeichen OK");
}
{
  const {cv,brief}=E.examples();
  cv.berufserfahrung=Array(6).fill(cv.berufserfahrung).flat();
  const result=E.render("lebenslauf",cv,brief,"","sage",true);
  assert(!result.error,result.error);
  assert(result.pages.length>1);
  assert.equal(result.pages.flat().filter(o=>o.value==="Senior Projektmanager").length,6);
  brief.text="Langer Brief ".repeat(600);
  assert.match(E.render("anschreiben",cv,brief,"","sage",true).error,/zu lang/);
  console.log("Sage Seitenwechsel und Briefüberlauf OK");
}
{
  const {cv,brief}=E.examples();
  cv.sektionen=E.defaultLayout();
  const original=cv.berufserfahrung[0];
  cv.berufserfahrung=[{},...Array.from({length:10},()=>E.clone(original))];
  const state={cv,brief};
  const plan=E.render("lebenslauf",cv,brief,"","sage",true);
  const items=plan.pages.flat().filter(o=>o.value===original.position);
  assert.equal(items.length,10);
  const last=items.at(-1);
  assert(!plan.pages[0].includes(last));
  const P=c.PreviewEdit;
  const nodes=plan.pages.flat().filter(o=>o.type==="text").map(o=>({textContent:o.value}));
  const map=P.targets({querySelectorAll:()=>nodes},plan);
  const lastNode=nodes.filter(n=>n.textContent===original.position).at(-1);
  assert.equal(map.get(lastNode),last.edit);
  const entry=P.draft(state,last.edit);
  entry.fields.find(f=>f.label==="Position").apply("Neue Position");
  assert.equal(cv.berufserfahrung[10].position,"Neue Position");
  assert.equal(cv.berufserfahrung[9].position,original.position);
  const letter=E.render("anschreiben",cv,brief,"","sage",true);
  const groups=new Set(letter.pages.flat().map(o=>o.edit?.group));
  for(const name of ["person","contact","recipient","datum","anrede","betreff","text"])assert(groups.has(name));
  const body=P.draft(state,{group:"text"});
  body.fields[0].apply("A & B\n\n<Zweiter Absatz>");
  assert.equal(E.htmlToText(brief.text),"A & B\n\n<Zweiter Absatz>");
  const tags=P.draft(state,{group:"section",key:"faehigkeiten"});
  tags.fields[1].apply("Office\nExcel");
  assert.equal(cv.faehigkeiten.join(","),"Office,Excel");
  for(const {id} of E.styles()){
    const output=E.render("lebenslauf",cv,brief,"",id);
    assert(output.includes("Neue Position"));
    assert(!output.includes("data-edit"));
  }
  console.log("Vorschau – mehrseitige Stationen, Brief, Tags und Export OK");
}
{
  const {cv,brief}=E.examples();
  const options={font:"inter",accent:"#25486e",spacing:90,side:"right",margin:15};
  const render=(style,kind,plan,settings)=>E.render(kind,cv,brief,"",style,plan,settings);
  for(const {id} of E.styles()){
    for(const kind of ["lebenslauf","anschreiben"]){
      const base=render(id,kind,false);
      assert.equal(base,render(id,kind,false,E.design({})));
      assert.equal(base,render(id,kind,false,{accent:"</style>",font:"bad",spacing:"x",margin:500,side:"x"}));
      const custom=render(id,kind,false,options);
      assert(custom.includes(options.accent));
      assert.notEqual(base,custom);
    }
  }
  const plan=render("sage","lebenslauf",true,options);
  assert(!plan.error,plan.error);
  const name=plan.pages[0].find(o=>o.value===cv.persönliche_daten.name&&o.edit?.group==="person");
  assert.equal(name.f,"B");assert.equal(name.x,40);
  assert(plan.pages[0].find(o=>o.value===cv.persönliche_daten.email).x>400);
  const letter=render("sage","anschreiben",true,options);
  assert(Math.abs(letter.pages[0][0].x-15*72/25.4)<0.001);
  console.log("Design – Standardwerte, Eingabeprüfung, Schrift, Farbe, Spalten und Ränder OK");
}
{
  const {cv,brief}=E.examples();
  const render=(fit,kind="lebenslauf")=>E.render(kind,cv,brief,"","sage",true,{autoFit:fit});
  const base=render(false), fit=render(true);
  assert.equal(base.pages.length,2);
  assert.equal(fit.pages.length,1);
  assert.equal(fit.savedPages,1);
  assert(!fit.error);
  assert(fit.pages[0].some(o=>o.value==="Praktikant"));
  assert(fit.pages[0].every(o=>!o.edit || o.y<=785));
  assert.deepEqual(render(false,"anschreiben"),render(true,"anschreiben"));
  const entries=p=>[...new Set(p.pages.flat().filter(o=>o.edit?.group==="entry").map(o=>o.edit.key+":"+o.edit.index))];
  assert.deepEqual(entries(fit),entries(base));
  assert.equal(fit.pages[0].find(o=>o.value==="Senior Projektmanager").s,base.pages[0].find(o=>o.value==="Senior Projektmanager").s);
  const original=E.clone(cv.berufserfahrung);
  let unchanged=0,shortened=0;
  for(let n=1;n<=24;n++){
    cv.berufserfahrung=Array.from({length:n},(_,i)=>({...original[i%3],position:"Position "+i}));
    const a=render(false),b=render(true);
    assert.deepEqual(entries(a),entries(b));
    if(a.pages.length===b.pages.length){assert.deepEqual(a,b);unchanged++;}
    else {assert(!b.error);assert(b.pages.length<a.pages.length);shortened++;}
  }
  assert(unchanged && shortened);
  cv.berufserfahrung[0].beschreibung="Wort ".repeat(1200);
  assert(render(true).error);
  console.log("Seitenautomatik – 24 Längen, Rückfall, Überlauf und Anschreiben OK");
}
for(const id of Object.keys(c.Collection.themes)){
  const {cv,brief}=E.examples();
  const build=(cfg={},photo="")=>E.render("lebenslauf",cv,brief,photo,id,true,cfg);
  assert.equal(build().pages.length,1);
  assert(!build().error);
  const items=E.clone(cv.berufserfahrung);
  cv.berufserfahrung=Array(6).fill(items).flat();
  for(const side of ["left","right"]){
    for(const font of ["default","inter","classic"]){
      const result=build({side,font},"data:image/png;base64,AAAA");
      assert(!result.error,result.error);
      assert(result.pages.length>1);
      const ops=result.pages.flat();
      assert.equal(ops.filter(o=>o.type==="photo").length,1);
      assert.equal(ops.filter(o=>o.value==="Senior Projektmanager").length,6);
      assert.equal(new Set(ops.filter(o=>o.edit?.key==="berufserfahrung"&&o.edit.group==="entry").map(o=>o.edit.index)).size,18);
      assert(!ops.some(o=>o.edit&&o.y>785));
    }
  }
  brief.text="Langer Brief ".repeat(600);
  assert.match(E.render("anschreiben",cv,brief,"",id,true).error,/zu lang/);
  console.log(id,"Foto, Positionen, Schriftwechsel, 18 Stationen und Überlauf OK");
}
