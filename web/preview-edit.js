/* Preview-only links. No editor markup is serialized to HTML or printed. */
(function(root){
  "use strict";
  const E=root.CVEngine;
  function targets(doc,plan){
    const map=new Map();
    if(plan){
      const nodes=doc.querySelectorAll("svg.sheet text");
      const lines=plan.pages.flat().filter(o=>o.type==="text");
      if(nodes.length===lines.length)lines.forEach((op,i)=>{
        if(op.edit)map.set(nodes[i],op.edit);
      });
      return map;
    }
    const group=(selector,group)=>doc.querySelectorAll(selector).forEach(n=>map.set(n,{group}));
    group("#profil .name,#profil .title,.sender-name,.signature-area","person");
    group(".sender-details,.resume-section[data-typ=kontakt]","contact");
    group(".recipient-info","recipient");
    group(".letter-meta","datum");
    group(".letter-subject","betreff");
    group(".letter-body > p:first-child","anrede");
    group(".letter-body > p:not(:first-child):not(:last-of-type)","text");
    // Pagination moves the original timeline items but clones the section headings.
    for(const sec of doc.querySelectorAll(".resume-section:not([data-typ=kontakt])")){
      const key=sec.id==="kurzprofil"?"profil":sec.id;
      if(sec.dataset.typ==="timeline"){
        sec.querySelectorAll(".timeline-item").forEach((node,index)=>map.set(node,{group:"entry",key,index}));
      }else map.set(sec,{group:"section",key});
    }
    return map;
  }

  function bind(doc,map,open){
    const css=doc.createElement("style");
    css.textContent='@media screen{[data-edit]{cursor:pointer}[data-edit]:hover,[data-edit]:focus-visible{outline:1.5px dashed #438975;outline-offset:3px;background:#589a7c12}}';
    doc.head.append(css);
    let previous=null;
    for(const [node,target] of map){
      if(!node.isConnected)continue;
      node.setAttribute("data-edit","");
      if(previous!==target){
        node.setAttribute("tabindex","0");
        node.setAttribute("role","button");
        node.setAttribute("aria-label","Bearbeiten – "+node.textContent.trim().slice(0,80));
      }
      previous=target;
      node.addEventListener("click",ev=>{
        if(doc.getSelection()?.toString())return;
        ev.preventDefault();open(target);
      });
      node.addEventListener("keydown",ev=>{
        if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();open(target);}
      });
    }
  }

  // Build a detached draft. Only explicitly changed fields are written back.
  function draft(S,{group,key,index}){
    const fields=[];
    let title="";
    function add(obj,k,label,options={}){
      const value=obj[k];
      const initial=String(options.read?options.read(value):value??"");
      fields.push({label,initial,...options,apply(v){
        if(v!==initial)obj[k]=options.write?options.write(v):v;
      }});
    }
    const personal=S.cv.persönliche_daten;
    if(group==="person"||group==="contact"){
      if(!personal)return;
      title=group==="person"?"Persönliche Daten · alle Dokumente":"Kontaktdaten · alle Dokumente";
      const names=group==="person"?{name:"Name",beruf:"Berufsbezeichnung"}:
        {ort:"Adresse",stadt:"Ort für das Briefdatum",telefon:"Telefon",email:"E-Mail",linkedin:"LinkedIn-URL",linkedin_alias:"Anzeigename"};
      for(const [k,l] of Object.entries(names))add(personal,k,l,{full:k==="ort"||group==="person"});
    }else if(group==="recipient"){
      title="Empfänger";
      for(const [k,l] of Object.entries({firma:"Firma",ansprechpartner:"Ansprechpartner",strasse:"Straße",plz_ort:"PLZ und Ort"}))add(S.brief,k,l,{full:true});
    }else if(["datum","anrede","betreff","text"].includes(group)){
      title={datum:"Datum",anrede:"Anrede",betreff:"Betreff",text:"Anschreiben"}[group];
      add(S.brief,group,group==="text"?"Brieftext · Leerzeile für einen neuen Absatz":title,group==="text"?
        {rows:15,full:true,read:E.htmlToText,write:E.textToHtml}:{full:true});
    }else{
      const sec=E.COLUMNS.flatMap(c=>S.cv.sektionen?.[c]||[]).find(s=>s.key===key);
      if(!sec)return;
      title=sec.titel||"Abschnitt";
      const data=S.cv[key];
      const lines={read:v=>Array.isArray(v)?v.join("\n"):v??"",write:v=>v.split("\n").map(x=>x.trim()).filter(Boolean)};
      if(group==="entry"){
        // The renderer removes blank entries, so a rendered index is not a raw array index.
        const row=data.filter(r=>E.clean([r]).length)[index];
        if(!row)return;
        const edu=!!(row.abschluss||row.institution||key==="ausbildung");
        add(row,"zeitraum","Zeitraum",{full:true});
        add(row,edu?"abschluss":"position",edu?"Abschluss":"Position",{full:true});
        add(row,edu?"institution":"arbeitgeber",edu?"Institution":"Arbeitgeber");
        add(row,"ort","Ort");
        if(edu||row.schwerpunkt)add(row,"schwerpunkt","Schwerpunkt",{full:true});
        add(row,"beschreibung","Beschreibung · Ein Stichpunkt pro Zeile",{full:true,rows:5,read:lines.read,write:v=>{
          const a=lines.write(v);return a.length>1||Array.isArray(row.beschreibung)?a:a[0]||"";
        }});
      }else{
        add(sec,"titel","Überschrift",{full:true});
        if(sec.typ==="text")add(S.cv,key,"Text",{full:true,rows:7,read:lines.read,write:v=>Array.isArray(data)?lines.write(v):v});
        if(sec.typ==="tags")add(S.cv,key,"Ein Eintrag pro Zeile",{full:true,rows:7,...lines});
        if(sec.typ==="skills"||sec.typ==="sprachen"){
          const lang=sec.typ==="sprachen";
          for(const row of data){
            add(row,lang?"sprache":"name",lang?"Sprache":"Kenntnis");
            add(row,"niveau","Niveau",{choices:E.NIVEAU_LABELS,write:Number});
          }
        }
      }
    }
    return {title,fields};
  }
  function open(S,target,commit){
    const d=draft(S,target);
    if(!d)return;
    const dialog=document.querySelector("#quick"),form=document.querySelector("#quick-form");
    const box=document.querySelector("#quick-fields");
    document.querySelector("#quick-title").textContent=d.title;
    box.replaceChildren();
    const controls=d.fields.map(f=>{
      const label=document.createElement("label");
      label.className=f.full?"f full":"f";
      label.textContent=f.label;
      const input=document.createElement(f.choices?"select":f.rows?"textarea":"input");
      if(f.choices)f.choices.forEach((name,i)=>input.add(new Option(name,String(i+1))));
      if(f.rows)input.rows=f.rows;
      input.autocomplete="off";
      input.value=f.initial;
      label.append(input);box.append(label);
      return input;
    });
    document.querySelector("#cancel-edit").onclick=()=>dialog.close();
    form.onsubmit=ev=>{
      ev.preventDefault();
      const changed=d.fields.some((f,i)=>controls[i].value!==f.initial);
      if(changed)d.fields.forEach((f,i)=>f.apply(controls[i].value));
      dialog.close();
      if(changed)commit();
    };
    dialog.onclose=()=>{box.replaceChildren();form.onsubmit=null;};
    dialog.showModal();
    box.scrollTop=0;
    controls.find(c=>c.tagName==="TEXTAREA")?.focus({preventScroll:true});
  }
  root.PreviewEdit={targets,bind,draft,open};
})(globalThis);
