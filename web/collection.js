/* The same point-based page plan drives the editor, HTML and PDF. */
(function(root){
  "use strict";
  const themes={
    horizont:{accent:"#16645e",ink:"#103d42",soft:"#f8f4e9",title:"S",label:"Alpenpanorama im Abendlicht"},
    atlas:{accent:"#19344c",ink:"#152b40",soft:"#e8eef2",title:"S",label:"Marine & Messing"},
    folio:{accent:"#753145",ink:"#312328",soft:"#f4ecec",title:"S",label:"Klassischer Buchsatz"},
    raster:{accent:"#204cce",ink:"#141a22",soft:"#eaf0ff",title:"B",label:"Schweizer Typografie"},
    dune:{accent:"#90472f",ink:"#462e29",soft:"#f4e8df",title:"I",label:"Ton & Sand"},
    nord:{accent:"#00665e",ink:"#133939",soft:"#e1f1ee",title:"B",label:"Petrol & Zeitleiste"}
  };
  function layout(id,d,sections,b,paragraphs,letter,o){
    const make=level=>compose(id,d,sections,b,paragraphs,letter,o,level);
    const base=make(0);
    if(letter||!o.autoFit||base.error||base.pages.length<2||base.pages.at(-1).some(t=>t.edit&&t.y>260))return base;
    for(let i=1;i<=6;i++){
      const alt=make(i);
      if(!alt.error&&alt.pages.length<base.pages.length){
        alt.savedPages=base.pages.length-alt.pages.length;
        return alt;
      }
    }
    return base;
  }
  function compose(id,d,sections,b,paragraphs,letter,o,level){
    const t=themes[id],accent=o.accent||t.accent,ink=t.ink,muted="#53616a",body="#2e3840",white="#ffffff";
    const atlas=id==="atlas",folio=id==="folio",raster=id==="raster",dune=id==="dune",nord=id==="nord";
    const alps=id==="horizont";
    const single=folio||raster, flip=o.side==="right",gap=o.spacing/100,space=Math.max(.63,gap-level*.06);
    const title=({classic:"I",roman:"S",inter:"B"})[o.font]||t.title;
    const p=d.persönliche_daten,name=p.name||"",job=p.beruf||d.berufserfahrung?.[0]?.position||"";
    const contact=[p.ort,p.telefon,p.email,p.linkedin&&(p.linkedin_alias||p.linkedin)].filter(Boolean);
    const initials=name.trim().split(/\s+/).filter((_,i,a)=>!i||i===a.length-1).map(v=>v[0]).join("").toUpperCase();
    const pages=[[]],errors=new Set();
    let ops=pages[0],edit=null;
    const width=(v,f,s)=>[...String(v)].reduce((a,c)=>a+(root.CV_BUNDLE.fonts[f].widths[c.codePointAt(0)]??600),0)*s/1000;
    function rect(x,y,w,h,color,r=0){ops.push({type:"rect",x,y,w,h,color,r});}
    function txt(x,y,v,f="L",s=10,color=body,align="left"){
      if(!v)return;
      const value=String(v),w=width(value,f,s);
      if(align==="center")x-=w/2;
      if(align==="right")x-=w;
      if(x<0||x+w>595)errors.add("Text überschreitet den Seitenrand.");
      ops.push({type:"text",x,y,value,f,s,color,edit});
    }
    function lines(v,w,f,s){
      if(!v)return [];
      const out=[];
      for(const row of String(v).split(/\r?\n/)){
        let line="";
        for(const word of row.trim().split(/\s+/)){
          if(line&&width(line+" "+word,f,s)>w){out.push(line);line="";}
          if(line)line+=" ";
          if(width(word,f,s)<=w){line+=word;continue;}
          for(const c of word){
            if(width(line+c,f,s)>w){out.push(line);line="";}
            line+=c;
          }
        }
        out.push(line);
      }
      return out;
    }
    function para(x,y,v,w,f="L",s=9.6,color=body,dy=13.5,align="left"){
      const start=x+(align==="center"?w/2:align==="right"?w:0);
      for(const l of lines(v,w,f,s)){txt(start,y,l,f,s,color,align);y+=dy;}
      return y;
    }
    function photo(x,y,size,radius=size/2){
      if(p.foto)ops.push({type:"photo",x,y,size,radius,src:p.foto});
    }
    const group=g=>{edit={group:g};};
    const sep=a=>a.filter(Boolean).join("   ·   ");
    const active=sec=>sec.typ==="kontakt"?contact.length:!!d[sec.key];
    const side=(sections.sidebar||[]).filter(active),main=(sections.main||[]).filter(active);
    const hasContact=side.some(s=>s.typ==="kontakt");
    const hasSide=!single&&!!(side.length||(atlas||alps)&&p.foto);
    const sx=flip?413:0, mainX=hasSide&&!flip?209:39, mainW=hasSide?347:517;
    const size=title==="B"?29:39;
    const number=n=>String(n).padStart(2,"0");
    function vals(sec){
      if(sec.typ==="kontakt")return contact;
      const v=d[sec.key];
      if(sec.typ==="skills")return v.map(r=>r.name);
      if(sec.typ==="sprachen")return v.map(r=>r.sprache+" – "+root.CVEngine.NIVEAU_LABELS[r.niveau-1]);
      return Array.isArray(v)?v:String(v).split(/\r?\n/);
    }
    function headingTarget(sec){edit=sec.typ==="kontakt"?{group:"contact"}:{group:"section",key:sec.key};}
    function aside(start){
      const x=sx+23,w=138;
      let y=start;
      if(alps){
        const edge=start-31;
        rect(sx,edge,182,796-edge,t.soft);
        if(p.foto){
          rect(sx+32,edge-52,118,118,t.soft,59);
          photo(sx+37,edge-47,108);
          y=edge+95;
        }
      }
      if(atlas){
        rect(sx,0,182,842,ink);
        rect(sx+22,0,35,5,"#dbb87e");
        if(p.foto){photo(sx+37,40,108);y=190;}
        else{
          rect(sx+23,37,47,1,"#dbb87e");txt(x,83,initials,"S",46,"#f1d6a5");
          rect(x,98,137,.6,"#657684");y=139;
        }
      }
      if(nord)rect(flip?sx+2:sx+184,start-12,.65,Math.max(1,790-start),"#bed6d3");
      for(const sec of side){
        headingTarget(sec);
        const a=vals(sec);
        const fg=atlas?white:ink;
        if(alps)rect(x,y-14,18,1.8,"#ce7044");
        if(dune){rect(x,y-15,22,1.3,accent);}
        y=para(x,y,dune?sec.titel:sec.titel.toUpperCase(),w,dune?"I":"B",dune?16:9.1,atlas?"#ebca91":accent,dune?20:14)+6;
        if(sec.typ==="tags"||sec.typ==="skills"){
          if(nord||alps){
            let xx=x;
            for(const v of a){
              const ww=width(v,"L",8.6)+12;
              if(xx>x&&xx+ww>x+w){xx=x;y+=23;}
              if(ww>w){y=para(x,y,v,w,"L",8.6,fg,13)+9;continue;}
              rect(xx,y-11,ww,17,alps?"#e1e9de":t.soft,alps?8:4);txt(xx+6,y+.5,v,"L",8.6,fg);xx+=ww+4;
            }
            y+=22;
          }else if(dune)y=para(x,y,sep(a),w,"L",9.4,fg,16);
          else for(const v of a){rect(x,y-4,3,3,"#dbb87e");y=para(x+10,y,v,w-10,"L",9.2,fg,14)+3;}
        }else for(const [index,v] of a.entries()){
          if(sec.typ==="timeline")edit={group:"entry",key:sec.key,index};
          const value=typeof v==="object"?sep([v.zeitraum,v.position||v.abschluss,v.arbeitgeber||v.institution,v.ort,v.schwerpunkt,...[v.beschreibung].flat()]):v;
          const size=sec.typ==="kontakt"&&!/\s/.test(value)?Math.max(8,Math.min(9.15,137.9/width(value,"L",1))):9.15;
          y=para(x,y,value,w,"L",size,fg,13.2)+5;
        }
        y+=gap*(dune?32:24);
      }
      if(y-gap*(dune?32:24)>804)errors.add("Seitenleiste zu lang. Bitte einen Bereich verschieben.");
    }
    function masthead(){
      group("person");
      const portrait=!!p.foto&&!letter;
      const info=letter?[p.ort,p.telefon,p.email].filter(Boolean):hasContact?contact:[];
      if(alps){
        const face=title==="B"?29:letter?37:44;
        const sub=letter?sep(info):job.toUpperCase().split(/\s+/).map(word=>[...word].join(" ")).join("  ·  ");
        const heading=lines(name,312,title,face);
        const desc=lines(sub,letter?342:315,letter?"L":"B",letter?8.7:8.5);
        const offset=Math.max(0,heading.length-1)*(face+1)+Math.max(0,desc.length-1)*13;
        const h=(letter?142:176)+offset;
        root.Horizont.vista(ops,h,letter?.74:1);
        let y=letter?46:59;
        for(const row of heading){txt(35,y,row,title,face,ink);y+=face+1;}
        if(letter)group("contact");
        y-=face-(letter?15:19);
        for(const row of desc){txt(37,y,row,letter?"L":"B",letter?8.7:8.5,accent);y+=13;}
        return h+31;
      }
      if(folio){
        rect(40,25,515,1.25,accent);rect(40,29,515,.45,accent);
        const offset=portrait?84:0;
        if(portrait)photo(flip?481:40,41,74,37);
        const left=40+(flip?0:offset),w=515-offset;
        let y=para(left,65,name,w,title,size,ink,size+1,"center")-size+21;
        if(!letter)y=para(left,y,job.toUpperCase(),w,"B",8.6,accent,14,"center")+3;
        group("contact");y=para(left,y,sep(info),w,"L",8.65,muted,13,"center");
        y=Math.max(y,portrait?125:0);
        rect(40,y+1,515,.55,accent);rect(295,y-1.3,5,5,accent);
        return y+26;
      }
      if(raster){
        rect(39,30,30,9,accent);rect(73,30,9,9,ink);
        const block=portrait?90:0;
        if(portrait)photo(flip?39:472,31,84,0);
        const x=39+(flip?block:0),w=517-block;
        if(flip&&portrait){ops[0].x=x;ops[1].x=x+34;}
        let y=para(x,79,name,w,title,title==="B"?35:41,ink,43)-18;
        if(!letter)y=para(x,y,job,w,"B",12,accent,16);
        group("contact");y=para(x,y+3,sep(info),w,"L",8.9,muted,13);
        y=Math.max(y,portrait?123:0);
        rect(39,y+4,517,2,ink);
        return y+30;
      }
      if(atlas){
        const x=letter?52:mainX,w=letter?491:mainW;
        if(letter){
          rect(0,0,595.28,110,ink);rect(52,0,42,5,"#dbb87e");
          let y=para(x,55,name,w,title,size,white,size+2)-size+21;
          group("contact");y=para(x,y,sep(info),w,"L",9,"#f3d9ae",14);
          ops[0].h=y+15;
          return y+48;
        }
        let y=para(x,64,name,w,title,size,ink,size+2)-size+21;
        y=para(x,y,job.toUpperCase(),w,"B",9.2,accent,14);
        rect(x,y+4,45,2,"#b48748");return y+28;
      }
      const x=portrait&&!flip?145:40,w=portrait?408:515;
      if(dune){
        rect(0,0,595.28,129,t.soft);
        if(portrait)photo(flip?461:36,20,96,12);
        let y=para(x,67,name,w,title,title==="B"?32:44,ink,45)-21;
        if(!letter)y=para(x,y,job.toUpperCase(),w,"B",9,accent,13);
        else{group("contact");y=para(x,y,sep(info),w,"L",9,accent,13);}
        ops[0].h=Math.max(portrait?136:115,y+14);
        rect(x,ops[0].h-2,57,4,accent);
        return ops[0].h+37;
      }
      rect(28,24,539,102,t.soft,13);
      if(portrait)photo(flip?470:42,36,78);
      const left=x+6,span=w-14;
      let y=para(left,70,name,span,title,size,ink,size+5)-size+20;
      if(!letter)y=para(left,y,job,span,"L",11,accent,15);
      else{group("contact");y=para(left,y,sep(info),span,"L",9.1,accent,14);}
      ops[0].h=Math.max(108,y-9);
      return ops[0].h+56;
    }
    function cv(){
      let y=masthead(),x=mainX,w=mainW;
      if(y>780)errors.add("Kopfbereich zu lang. Bitte Namen und Kontaktdaten prüfen.");
      if(hasSide)aside(y);
      let count=0;
      const next=()=>{
        ops=[];pages.push(ops);x=39;w=517;
        group("person");
        if(alps)root.Horizont.crest(ops,421,43,accent);
        if(atlas)rect(0,0,595.28,5,ink);
        if(nord)rect(31,20,533,36,t.soft,6);
        y=para(x,43,name,380,title,title==="B"?14:21,ink,23);
        edit=null;txt(556,42,"LEBENSLAUF","B",8.5,accent,"right");
        if(!nord)rect(x,y-8,w,folio?.6:1,accent);
        y+=17;
      };
      function label(sec,top){
        headingTarget(sec);
        if(alps){
          root.Horizont.crest(ops,x,top,accent);
          const f=o.font==="default"?"I":title;
          return para(x+32,top,sec.titel,w-32,f,f==="B"?13:19,ink,21)+3;
        }
        const f=o.font!=="default"?title:folio?"I":dune?"S":"B";
        const s=f==="B"?(atlas?10:12.4):17.6;
        if(raster){
          txt(x,top,number(count),"B",10,accent);
          return para(x+116,top,sec.titel,w-116,f,s,accent,s+3)+5;
        }
        if(folio){
          const end=para(x,top,sec.titel,w,f,s,accent,s+2,"center");
          return end+1;
        }
        if(nord)rect(x,top-10,4,12,accent,2);
        const inset=nord?12:0;
        const end=para(x+inset,top,atlas?sec.titel.toUpperCase():sec.titel,w-inset,f,s,accent,s+3);
        if(!nord)rect(x,end-s+2,w,.65,dune?"#dcc4b9":"#c3cdd5");
        return end+(nord?6:9);
      }
      function entry(e,top){
        const full=single||pages.length>1;
        const dx=full?116:nord?14:0,xx=x+dx,ww=w-dx;
        const lead=1-level*.011;
        let bottom=top;
        if(full)bottom=para(x,top,e.zeitraum,106,"L",8.8,muted,12.4);
        else if(nord){
          rect(x+2,top-5,1.1,6,"#a8cdc8");
          rect(x-1,top-7,7,7,accent,3.5);
        }
        const role=e.position||e.abschluss,org=[e.arbeitgeber||e.institution,e.ort].filter(Boolean).join(", ");
        const inline=alps&&!full&&level>0&&role&&e.zeitraum&&
          width(role,"B",10.35)+width(e.zeitraum,"L",8.6)+16<=ww;
        if(inline)txt(xx+ww,top,e.zeitraum,"L",8.6,accent,"right");
        else if(!full)top=para(xx,top,e.zeitraum,ww,"L",8.6,accent,13*lead);
        const isShort=full&&role&&org&&!e.beschreibung&&!e.schwerpunkt&&width(role+" · "+org,"B",9.6)<=ww;
        if(isShort)top=para(xx,top,role+" · "+org,ww,"B",9.6,ink,13);
        else{
          top=para(xx,top,role,ww,"B",10.35,ink,14*lead);
          top=para(xx,top,org,ww,folio||dune?"I":"L",folio||dune?11.8:9.35,accent,13.4*lead);
        }
        if(e.schwerpunkt)top=para(xx,top,"Schwerpunkt "+e.schwerpunkt,ww,"L",9.35,body,13.5*lead);
        if(e.beschreibung){
          top+=2;
          for(const row of [e.beschreibung].flat()){
            const bullet=Array.isArray(e.beschreibung);
            if(bullet)rect(xx,top-4,2.7,2.7,accent,nord?1.35:0);
            top=para(xx+(bullet?9:0),top,row,ww-(bullet?9:0),"L",9.5,body,13.1*lead)+.8;
          }
        }
        if(nord&&!full)rect(x+2,bottom,1.1,Math.max(1,top-bottom-8),"#a8cdc8");
        return Math.max(bottom,top)+space*(full?9:11);
      }
      const extra=single?side.filter(s=>s.typ!=="kontakt"):[];
      for(const sec of [...main,...extra]){
        const a=vals(sec);
        if(!a.length)continue;
        const intro=sec.key==="profil"&&sec.typ==="text";
        const timeline=sec.typ==="timeline";
        const rows=timeline?a:[sec.typ==="text"?a.join("\n"):sep(a)];
        if(!intro)count++;
        // Keep a section title with at least two short entries near a page break.
        if(timeline&&rows.length>1&&y>640){
          const mark=ops.length;
          const trial=entry(rows[1],entry(rows[0],label(sec,y+8*space)));
          ops.length=mark;
          if(trial>800)next();
        }
        for(const [index,row] of rows.entries()){
          function place(fresh){
            let top=y;
            headingTarget(sec);
            if(!intro&&(!index||fresh)){
              if(y>180&&!fresh)top+=space*8;
              if(raster&&!fresh)rect(x,top-15,w,.55,"#bac4d0");
              top=label(sec,top);
            }
            if(timeline){
              edit={group:"entry",key:sec.key,index};
              return entry(row,top);
            }
            const indent=raster?116:0;
            if(raster&&intro){edit=null;txt(x,top,"PROFIL","B",8.8,accent);headingTarget(sec);}
            return para(x+indent,top,row,w-indent,"L",intro?10:9.5,body,(intro?14.4:13.6)*(1-level*.01),folio&&extra.includes(sec)?"center":"left")+(intro?14:9)*space;
          }
          const mark=ops.length;
          let end=place(false);
          if(end>800||ops.slice(mark).some(o=>o.y>785)){
            ops.length=mark;next();end=place(true);
            if(end>800||ops.some(o=>o.y>785))errors.add("Ein Abschnitt ist zu lang für A4. Bitte aufteilen.");
          }
          y=end;
        }
      }
      edit=null;
      pages.forEach((page,i)=>{
        ops=page;
        const left=!i&&atlas?mainX:39,span=!i&&atlas?mainW:517;
        if(alps)root.Horizont.horizon(ops,817,25);
        else rect(left,798,span,.55,"#c4cbd0");
        if(raster)rect(left,798,27,3,accent);
        txt(left,alps?810:815,"LEBENSLAUF","B",7.5,muted);
        txt(left+span,alps?810:815,number(i+1)+"   /   "+number(pages.length),"B",8,accent,"right");
      });
    }
    function brief(){
      let y=masthead();
      const left=o.margin?o.margin*72/25.4:folio?61:52,w=595-2*left;
      group("recipient");
      const dateTop=y;
      y=para(left,y,b.firma,w*.61,"B",10,ink,14);
      for(const v of [b.ansprechpartner,b.strasse,b.plz_ort])y=para(left,y,v,w*.61,"L",9.8,body,14);
      group("datum");
      y=Math.max(y,para(left+w*.63,dateTop,[p.stadt||p.ort,b.datum].filter(Boolean).join(", "),w*.37,"L",9.3,muted,13,"right"))+24*gap;
      group("betreff");
      if(raster)rect(left,y-12,4,15,accent);
      const shift=raster?13:0;
      y=para(left+shift,y,b.betreff,w-shift,title,title==="B"?14:20,accent,title==="B"?18:22,folio?"center":"left")+12*gap;
      group("anrede");
      y=para(left,y,(b.anrede||"").replace(/,+$/,"")+",",w,"L",10.45,body,15)+9*gap;
      group("text");
      for(const v of paragraphs)y=para(left,y,v,w,"L",10.45,body,15)+10*gap;
      edit=null;txt(left,y+4,"Mit freundlichen Grüßen","L",10.45,body);
      group("person");y=para(left,y+32,name,w,"B",10.3,ink,14);
      edit=null;
      if(y>800)errors.add("Anschreiben etwa "+Math.ceil((y-800)*25.4/72)+" mm zu lang für A4.");
      if(alps)root.Horizont.horizon(ops,806,36);
      else if(atlas)rect(0,835,595.28,7,ink);
      else if(nord)rect(28,810,539,4,accent,2);
      else if(dune)rect(0,819,595.28,23,t.soft);
      else if(folio){rect(40,812,515,.45,accent);rect(40,816,515,1.25,accent);}
      else rect(39,809,30,6,accent);
    }
    if(letter)brief();else cv();
    return {pages,error:[...errors].join(" "),name,isLetter:letter,words:paragraphs.join(" ").split(/\s+/).filter(Boolean).length};
  }
  root.Collection={themes,layout};
})(globalThis);
