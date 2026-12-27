/* A4 in points. A single list of drawing operations feeds the SVG and PDF outputs. */
(function(root){
  const W=595.2756,H=841.8898,ink='#1a1c1e',gray='#363d42',
    line='#d6ded9',muted='#626e78';
  const levels=['Grundlagen','Solide','Gut','Sehr gut','Exzellent'];
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function layout(d,sections,b,paragraphs,isLetter,settings={}){
    const render=step=>compose(d,sections,b,paragraphs,isLetter,settings,step);
    const original=render(0);
    if(isLetter || settings.autoFit===false || original.error || original.pages.length<2)return original;
    const tail=original.pages.at(-1);
    if(tail.some(o=>o.edit && o.y>260))return original;
    // Keep the least compact successful layout. Recompose so all text is measured
    // at its actual column width, including entries moved back to page one.
    for(let step=1;step<=8;step++){
      const candidate=render(step);
      if(!candidate.error && candidate.pages.length<original.pages.length){
        candidate.savedPages=original.pages.length-candidate.pages.length;
        return candidate;
      }
    }
    return original;
  }
  function compose(d,sections,b,paragraphs,isLetter,settings,step){
    const leaf=settings.accent||'#3a4d40',sage=settings.accent||'#4c6654';
    const gap=(settings.spacing||100)/100;
    const bodyGap=Math.max(0.65,gap-step*0.05);
    const leading=1-step*0.008;
    function font(f,s){
      if(s<17 || !['I','S'].includes(f))return f;
      return ({inter:'B',classic:'I',roman:'S'})[settings.font]||f;
    }
    const adjustSize=(f,s)=>settings.font==='inter'&&font(f,s)!==f?s*.85:s;
    const p=d.persönliche_daten, name=p.name||'',job=p.beruf||d.berufserfahrung?.[0]?.position||'';
    const pages=[[]],errors=new Set();
    let ops=pages[0], edit=null;
    const fail=s=>errors.add(s);
    function width(text,f,size){
      const metrics=root.CV_BUNDLE.fonts[font(f,size)].widths;
      size=adjustSize(f,size);
      return [...String(text)].reduce((v,ch)=>v+(metrics[ch.codePointAt(0)]??600),0)*size/1000;
    }
    function text(x,y,value,f='L',s=9.9,color=gray,right=false){
      if(!value)return;
      value=String(value);
      if(right)x-=width(value,f,s);
      if(x<0||x+width(value,f,s)>W-10)fail("Text überschreitet den Seitenrand.");
      ops.push({type:'text',x,y,value,f:font(f,s),s:adjustSize(f,s),color,edit});
    }
    function para(x,y,value,w,f='L',s=9.9,color=gray,dy=14.2){
      if(!value)return y;
      for(const row of String(value).split(/\r?\n/)){
        let chunk='';
        for(let word of row.trim().split(/\s+/)){
          const test=chunk?chunk+' '+word:word;
          if(width(test,f,s)<=w){chunk=test;continue;}
          if(chunk){text(x,y,chunk,f,s,color);y+=dy;chunk='';}
          for(const ch of word){
            if(width(chunk+ch,f,s)>w){text(x,y,chunk,f,s,color);y+=dy;chunk='';}
            chunk+=ch;
          }
        }
        text(x,y,chunk,f,s,color);y+=dy;
      }
      return y;
    }
    const rule=(x,y,r=555)=>ops.push({type:'line',x,y,r,color:line});
    function bodyPara(x,y,value,w,f,s,color,dy=14.2){
      return para(x,y,value,w,f,s,color,dy*leading);
    }
    function heading(x,y,title){
      y=para(x,y,title,555-x,'I',17.5,leaf,20)-20;
      rule(x,y+9);return y+20+10*bodyGap;
    }
    function role(x,y,e,full,compact){
      const left=x;
      if(full){
        const dateEnd=bodyPara(x,y,e.zeitraum,110,'L',8.9,muted,13);
        x+=119;
        if(compact) return Math.max(dateEnd,bodyPara(x,y,[e.arbeitgeber,e.ort].filter(Boolean).join(', '),555-x,'L',10.1,ink,14))+8*bodyGap;
        if(dateEnd>y+29) y=dateEnd-13;
      } else y=bodyPara(left,y,e.zeitraum,555-left,'L',8.6,muted,15);
      y=bodyPara(x,y,e.position||e.abschluss,555-x,'B',10.7,ink,15);
      y=bodyPara(x,y,[e.arbeitgeber||e.institution,e.ort].filter(Boolean).join(', '),555-x,'I',11.9,sage,14.2);
      if(e.schwerpunkt)y=bodyPara(x,y,'Schwerpunkt '+e.schwerpunkt,555-x);
      if(e.beschreibung){
        y+=3;
        if(Array.isArray(e.beschreibung)){
          for(const v of e.beschreibung){text(x,y,'•','L',8.6,sage);y=bodyPara(x+11,y,v,544-x,'L',9.9,gray,14.1)+1;}
        }else y=bodyPara(x,y,e.beschreibung,555-x);
      }
      return y+(full?10:14)*bodyGap;
    }
    const contact=()=>[p.ort,p.telefon,p.email,p.linkedin&&(p.linkedin_alias||p.linkedin)].filter(Boolean);
    function values(sec){
      if(sec.typ==='kontakt')return contact();
      const v=d[sec.key];
      if(!v)return [];
      if(sec.typ==='skills')return v.map(k=>k.name);
      if(sec.typ==='sprachen')return v.map(k=>k.sprache+' – '+levels[k.niveau-1]);
      return Array.isArray(v)?v:String(v).split(/\r?\n/);
    }
    function sidebar(){
      let y=66;
      if(p.foto){ops.push({type:'photo',x:50,y:44,size:102,src:p.foto});y=196;}
      for(const sec of sections.sidebar||[]){
        const a=values(sec);
        if(!a.length)continue;
        edit=sec.typ==='kontakt'?{group:'contact'}:{group:'section',key:sec.key};
        rule(28,y-20,175);
        const title=sec.typ==='skills'&&/^(IT-Kenntnisse|Kenntnisse)$/i.test(sec.titel)?'Fähigkeiten':sec.titel;
        y=para(28,y,[...title.toUpperCase()].join(' '),147,'L',8.6,leaf,13)-13;
        if(sec.typ==='kontakt'){
          y+=24;
          for(const r of a)y=para(28,y,r,147,'L',r===p.email?9.2:9.7,gray,19);
          y+=35*gap;
        }else if(sec.typ==='sprachen'||sec.key==='sprachen'){
          y+=28;
          for(const v of a){
            const [lang,...rest]=String(v).split(/\s+[–-]\s+/),level=rest.join(' – ');
            if(width(lang,'L',9.6)+width(level,'L',9)>141)y=para(28,y,v,147,'L',9.5,gray,14)+9;
            else {text(28,y,lang,'L',9.6,ink);text(175,y,level,'L',9,muted,true);y+=23;}
          }
          y+=39*gap;
        }else if(sec.key==='interessen'){
          y+=28;
          for(let i=0;i<a.length;i+=2){
            const row=a.slice(i,i+2).join('   ·   ');
            if(width(row,'L',9.6)<=147){text(28,y,row,'L',9.6);y+=20;}
            else y=para(28,y,row,147,'L',9.6,gray,20);
          }
          y+=34*gap;
        }else if(['skills','tags'].includes(sec.typ)){
          let x=28;y+=17;
          const pending=a.slice();
          while(pending.length){
            const pos=pending.findIndex(v=>x+width(v,'L',9.4)+16<=175);
            const [v]=pending.splice(Math.max(0,pos),1);
            const w=width(v,'L',9.4)+16;
            if(x>28&&x+w>175){x=28;y+=30;}
            if(w>147){y=para(28,y+13,v,147,'L',9.4,ink,13)+3;continue;}
            ops.push({type:'box',x,y,w,color:'#cdd7d0'});
            text(x+8,y+15,v,'L',9.4,ink);x+=w+6;
          }
          y+=78*gap;
        }else{
          y+=24;
          for(const [index,v] of a.entries()){
            if(sec.typ==='timeline')edit={group:'entry',key:sec.key,index};
            const str=typeof v==='object'?[v.zeitraum,v.position||v.abschluss,v.arbeitgeber||v.institution,v.ort,v.schwerpunkt,...[v.beschreibung].flat()].filter(Boolean).join(' · '):v;
            y=para(28,y,str,147,'L',9.4,gray,13)+5;
          }
          y+=36*gap;
        }
      }
      if(ops.some(o=>o.y>785))fail("Seitenleiste zu lang. Bitte einen Bereich verschieben.");
    }
    function cv(){
      sidebar();
      const sideCount=ops.length;
      edit={group:'person'};
      let x=211,y=para(x,67,name,344,'S',35,ink,37)-37;
      y=para(x+1,y+21,[...job.toUpperCase()].join(' '),344,'L',9.1,leaf,13)+18;
      function next(){
        edit={group:'person'};
        ops=[];pages.push(ops);x=40;
        const top=para(40,46,name,245,'S',19,ink,22);
        const cap=[...job.toUpperCase()].join(' ');
        let end=46;
        if(width(cap,'L',8.2)<=255)text(555,46,cap,'L',8.2,leaf,true);
        else end=para(300,46,cap,255,'L',8.2,leaf,13);
        y=Math.max(top,end)+22;
      }
      let first=true,continued=false;
      for(const sec of sections.main||[]){
        const a=values(sec);if(!a.length)continue;
        const section=sec.typ==='kontakt'?{group:'contact'}:{group:'section',key:sec.key};
        edit=section;
        const intro=first&&sec.typ==='text'&&sec.key==='profil';
        if(intro){y=bodyPara(x,y,a.join('\n'),555-x,'L',10.2,gray,15.2)+19-step;first=false;continue;}
        if(!first&&pages.length>1)y+=(continued?11:21)*bodyGap;
        continued=false;
        first=false;
        for(let i=0;i<a.length;i++){
          function place(start){
            edit=section;
            let top=y;
            if(start)top=heading(x,top,sec.titel);
            else if(pages.length===1&&sec.typ==='timeline')rule(x,top-16.5-7*(bodyGap-1));
            if(sec.typ==='timeline'){
              edit={group:'entry',key:sec.key,index:i};
              const e=a[i],compact=sec.key==='praktika'&&/^Praktikant(in)?$/i.test(e.position)&&e.arbeitgeber&&!e.beschreibung&&!e.schwerpunkt;
              return role(x,top,e,pages.length>1,compact);
            }
            return bodyPara(x,top,a[i],555-x)+7-step*.35;
          }
          const mark=ops.length;
          let end=place(i===0);
          if(end>800){
            ops.length=mark;next();continued=true;end=place(true);
            if(end>800)fail("Ein Eintrag ist zu lang für eine Seite. Bitte aufteilen.");
          }
          y=end;
        }
      }
      edit=null;
      pages.forEach((page,i)=>{
        ops=page;const left=i?40:211;
        if(page.some(o=>o.y>785))fail("Text reicht in die Fußzeile.");
        rule(left,795);
        text(left,813,name.toUpperCase()+'     /     LEBENSLAUF','L',7.5,muted);
        text(555,813,String(i+1).padStart(2,'0')+'   /   '+String(pages.length).padStart(2,'0'),'L',8,muted,true);
      });
      if(settings.side==='right'){
        // Keep all text coordinates relative to the original column widths.
        pages[0].forEach((op,i)=>{
          const dx=i<sideCount?392:-171;
          op.x+=dx;
          if(op.type==='line')op.r+=dx;
        });
      }
    }
    function letter(){
      const left=settings.margin?settings.margin*72/25.4:55;
      const right=595-left, span=right-left;
      edit={group:'person'};
      let y=para(left,65,name,span,'S',32,ink,34)-12;
      edit={group:'contact'};
      y=para(left,y,[p.ort,p.telefon,p.email].filter(Boolean).join('   ·   '),span,'L',9.4,muted,13);
      rule(left,y+3,right);y+=36;
      edit={group:'recipient'};
      y=para(left,y,b.firma,span,'B',10.5,ink,15);
      for(const field of [b.ansprechpartner,b.strasse,b.plz_ort])y=para(left,y,field,span,'L',10.5,gray,15);
      edit={group:'datum'};
      text(right,y+14,[p.stadt||p.ort,b.datum].filter(Boolean).join(', '),'L',10,muted,true);
      edit={group:'betreff'};
      y=para(left,y+51,b.betreff,span,'I',18.5,leaf,21)+12*gap;
      edit={group:'anrede'};
      y=para(left,y,(b.anrede||'').replace(/,+$/,'')+',',span,'L',10.8,ink,16)+10*gap;
      edit={group:'text'};
      for(const s of paragraphs)y=para(left,y,s,span,'L',10.8,ink,15.7)+10*gap;
      edit=null;
      text(left,y+5,'Mit freundlichen Grüßen','L',10.8,ink);
      edit={group:'person'};
      text(left,y+34,name,'L',10.8,ink);
      if(y+34>790)fail('Anschreiben etwa '+Math.ceil((y+34-790)*25.4/72)+' mm zu lang für A4.');
    }
    if(isLetter)letter();else cv();
    return {pages,error:[...errors].join(' '),name,isLetter,words:paragraphs.join(' ').split(/\s+/).filter(Boolean).length};
  }
  function html(plan){
    const portrait=plan.pages[0].find(o=>o.type==='photo');
    const clip=portrait?'<defs><clipPath id="portrait"><rect x="'+portrait.x+'" y="'+portrait.y+'" width="'+portrait.size+'" height="'+portrait.size+'" rx="'+(portrait.radius??portrait.size/2)+'"/></clipPath></defs>':'';
    const fonts=Object.entries(root.CV_BUNDLE.fonts).map(([id,f])=>'@font-face{font-family:Sage'+id+';src:url(data:font/ttf;base64,'+f.data+') format("truetype")}').join('');
    function svg(o){
      const pos=' x="'+o.x+'" y="'+o.y+'"';
      if(o.type==='poly')return '<polygon points="'+o.points.map(p=>p.join(',')).join(' ')+'" fill="'+o.color+'"/>';
      if(o.type==='rect')return '<rect'+pos+' width="'+o.w+'" height="'+o.h+'" rx="'+o.r+'" fill="'+o.color+'"/>';
      if(o.type==='photo')return '<image'+pos+' width="'+o.size+'" height="'+o.size+'" preserveAspectRatio="xMidYMid slice" clip-path="url(#portrait)" href="'+esc(o.src)+'"/>';
      if(o.type==='line')return '<path d="M'+o.x+' '+o.y+'H'+o.r+'" stroke="'+o.color+'" stroke-width=".5"/>';
      if(o.type==='box')return '<rect'+pos+' width="'+o.w+'" height="23" rx="2.1" fill="none" stroke="'+o.color+'" stroke-width=".55"/>';
      return '<text'+pos+' font-family="Sage'+o.f+'" font-size="'+o.s+'" fill="'+o.color+'">'+esc(o.value)+'</text>';
    }
    return '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; font-src data:; img-src data:; style-src &#39;unsafe-inline&#39;"><title>'+esc(plan.name)+'</title><style>'+fonts+
      '@page{size:A4;margin:0}body{margin:0;background:#e2e5e4}svg{display:block;width:210mm;height:296.9mm;background:white;margin:0 auto 16px;break-inside:avoid}text{white-space:pre;font-kerning:none;font-variant-ligatures:none}@media print{svg{margin:0;break-after:page}svg:last-child{break-after:auto}}</style></head><body data-sage="1" data-saved="'+(plan.savedPages||0)+'" data-error="'+esc(plan.error)+'" data-words="'+plan.words+'">'+plan.pages.map((page,i)=>
      '<svg xmlns="http://www.w3.org/2000/svg" class="sheet '+(plan.isLetter?'letter-container':'resume')+'" viewBox="0 0 '+W+' '+H+'">'+(i?'':clip)+page.map(svg).join('')+'</svg>').join('')+'</body></html>';
  }
  root.Sage={layout,html};
})(globalThis);
