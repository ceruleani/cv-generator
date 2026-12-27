/* Paginate after fonts and images are ready. Both UI and CLI use this function. */
async function paginate(doc) {
  await Promise.all([...doc.images].map(img => img.decode()));
  await doc.fonts.ready;
  function pageLabel(pages,saved){
    return pages+" "+(pages===1?"Seite":"Seiten")+" · A4"+(saved?" · "+saved+" "+(saved===1?"Seite":"Seiten")+" eingespart":"");
  }
  if(doc.body.dataset.sage){
    const pages=doc.querySelectorAll("svg.sheet").length;
    return {pages,error:doc.body.dataset.error,label:doc.querySelector(".letter-container") ?
      "Anschreiben · "+doc.body.dataset.words+" Wörter" : pageLabel(pages,Number(doc.body.dataset.saved))};
  }
  const make = (tag, cls, text = "") => {
    const node = doc.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const rect = node => node.getBoundingClientRect();
  const over = node => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1;
  const letter = doc.querySelector(".letter-container");
  if (letter) {
    const excess = Math.ceil((rect(letter).height - 297 * 96 / 25.4 - 0.1) * 25.4 / 96);
    const words = letter.querySelector(".letter-body").innerText.trim().split(/\s+/).length;
    return {pages:1, label:"Anschreiben · " + words + " Wörter",
      error:excess>0 ? "Etwa "+excess+" mm zu lang für A4. Bitte kürzen." :
        over(letter) ? "Text überschreitet die Seitenbreite." : ""};
  }
  const resume = doc.querySelector(".resume");
  if (!resume) throw Error("Dokument fehlt");
  const name = resume.querySelector(".name").textContent;
  const column=resume.querySelector(".cv-main");
  const sections=column ? [...column.children] : [];
  const lists=sections.map(section=>section.querySelector(".timeline")).filter(Boolean);
  const items=lists.map(list=>[...list.children]);
  const settings=doc.defaultView.getComputedStyle(doc.documentElement);
  const enabled=settings.getPropertyValue("--cv-fit").trim()==="1";
  const spacing=Number(settings.getPropertyValue("--cv-gap"))||1;
  let previous=[],style;
  function compose(step){
    if(previous.length){
      // Reuse the original elements so preview edits still refer to the correct rows.
      previous[0].replaceWith(resume);
      previous.slice(1).forEach(sheet=>sheet.remove());
      lists.forEach((list,i)=>list.replaceChildren(...items[i]));
      column.replaceChildren(...sections);
    }
    if(step){
      if(!style){style=make("style");doc.head.append(style);}
      const k=Math.max(.6,spacing-.06*step);
      style.textContent=`
        .sheet .cv-main .timeline{gap:${2*k}mm}
        .sheet .cv-main .timeline-item{padding-top:${1.6*k}mm;padding-bottom:${1.6*k}mm}
        .sheet .cv-main .resume-section:not(:last-child){margin-bottom:${4*k}mm}
        .sheet .cv-main .section-title{margin-bottom:${2-.1*step}mm}
        .sheet .cv-main .description,.sheet .cv-main .description-list{line-height:${1.43-.015*step}}`;
    }else if(style)style.remove();
    const sheets = [make("article","sheet")];
    const first = sheets[0];
    let main = column;
    if (main) main.replaceChildren();
    resume.replaceWith(first);
    first.append(resume);
    let error = "";
    const fits = () => !over(main) && rect(main).bottom <= rect(sheets.at(-1)).bottom - 35 && (!main.lastElementChild || rect(main.lastElementChild).bottom <= rect(main).bottom - 1);
    function next() {
      const sheet = make("article","sheet next");
      main = make("main","cv-main");
      sheet.append(make("div","running",name + "  ·  Lebenslauf"),main);
      doc.body.append(sheet);
      sheets.push(sheet);
    }
    for (const section of sections) {
      const list = section.querySelector(".timeline");
      const items = list ? [...list.children] : [section];
      if (list) list.replaceChildren();
      let part, target;
      function start() {
        part = list ? section.cloneNode(true) : section;
        if (list && doc.getElementById(section.id)) {
          part.removeAttribute("id");
          part.querySelector(".section-title").append(" (Fortsetzung)");
        }
        main.append(part);
        target = part.querySelector(".timeline");
      }
      start();
      for (const item of items) {
        if (list) target.append(item);
        if (fits()) continue;
        if (list) item.remove();
        if (!list || !target.children.length) part.remove();
        if (main.children.length || sheets.length === 1) next();
        start();
        if (list) target.append(item);
        if (!fits()) error = "Ein einzelner Abschnitt ist zu groß. Bitte kürzen oder aufteilen.";
      }
    }
    const side = doc.getElementById("sidebar");
    if (side && over(side)) error = "Seitenleiste zu lang. Bitte Abschnitte in die Hauptspalte verschieben.";
    sheets.forEach((s,i) => {
      if (sheets.length>1) s.append(make("div","number",(i+1)+" / "+sheets.length));
      if (over(s) && !error) error = "Der Inhalt überschreitet den Seitenrand.";
    });
    previous=sheets;
    return {pages:sheets.length,label:pageLabel(sheets.length,0),error};
  }
  const original=compose(0);
  if(!enabled || original.error || original.pages<2)return original;
  const last=previous.at(-1),end=last.querySelector(".cv-main").lastElementChild;
  if(!end || rect(end).bottom-rect(last).top>rect(last).height*.31)return original;
  for(let step=1;step<=6;step++){
    const candidate=compose(step);
    if(!candidate.error && candidate.pages<original.pages){
      candidate.label=pageLabel(candidate.pages,original.pages-candidate.pages);
      return candidate;
    }
  }
  return compose(0);
}
