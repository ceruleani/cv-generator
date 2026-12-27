"""Use the browser's Sage page plan for local PDF and HTML exports."""
import base64
import io
import json
import shutil
import subprocess
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from tools.build_web import ROOT, FONT_FILES, engine

def plan_for(payload, html=False):
    node=shutil.which("node")
    if not node:
        from playwright._impl._driver import compute_driver_executable
        node=compute_driver_executable()[0]
    # Avoid passing personal data as command-line options or temporary files.
    code="""const vm=require('node:vm'),fs=require('node:fs');
    const {source,x,html}=JSON.parse(fs.readFileSync(0,'utf8'));
    const ctx=vm.createContext({});
    vm.runInContext('self=window=globalThis;'+source,ctx);
    const E=ctx.CVEngine;
    const v=x.kind==='anschreiben'?E.validateBrief(x.letter):E.validateCV(x.cv);
    if(v.errors.length) throw Error(v.errors.join(' / '));
    const plan=E.render(x.kind,x.cv,x.letter,x.photo,x.style||'sage',true,x.design);
    process.stdout.write(JSON.stringify({plan,html:html?ctx.Sage.html(plan):null}));"""
    proc=subprocess.run([node,"-e",code],input=json.dumps(dict(x=payload,source=engine(),html=html)).encode(),
                        capture_output=True,timeout=60)
    if proc.returncode:
        raise ValueError(proc.stderr.decode(errors='replace')[:600])
    result=json.loads(proc.stdout)
    if result["plan"]["error"]:
        raise ValueError(result["plan"]["error"])
    return result

def pdf(plan):
    for id,font in FONT_FILES.items():
        pdfmetrics.registerFont(TTFont(id,str(ROOT/"fonts"/(font+".ttf"))))
    out=io.BytesIO()
    c=Canvas(out,pagesize=A4)
    c.setTitle(("Anschreiben" if plan["isLetter"] else "Lebenslauf")+" | "+plan["name"])
    c.setAuthor(plan["name"])
    for page in plan["pages"]:
        for o in page:
            x,y=o["x"],A4[1]-o["y"]
            kind=o["type"]
            if kind=="poly":
                path=c.beginPath()
                path.moveTo(x,y)
                for px,py in o["points"][1:]:
                    path.lineTo(px,A4[1]-py)
                path.close()
                c.setFillColor(HexColor(o["color"]))
                c.drawPath(path,stroke=0,fill=1)
            elif kind=="rect":
                c.setFillColor(HexColor(o["color"]))
                c.roundRect(x,y-o["h"],o["w"],o["h"],o.get("r",0),fill=1,stroke=0)
            elif kind=="text":
                c.setFont(o["f"],o["s"])
                c.setFillColor(HexColor(o["color"]))
                c.drawString(x,y,o["value"])
            elif kind=="line":
                c.setStrokeColor(HexColor(o["color"]))
                c.setLineWidth(.5)
                c.line(x,y,o["r"],y)
            elif kind=="box":
                c.setStrokeColor(HexColor(o["color"]))
                c.setLineWidth(.55)
                c.roundRect(x,y-23,o["w"],23,2.1,stroke=1,fill=0)
            elif kind=="photo":
                img=ImageReader(io.BytesIO(base64.b64decode(o["src"].split(",",1)[1],validate=True)))
                w,h=img.getSize()
                radius=o["size"]/2
                scale=2*radius/min(w,h)
                c.saveState()
                path=c.beginPath()
                if "radius" in o:
                    path.roundRect(x,y-radius*2,radius*2,radius*2,o["radius"])
                else:
                    path.circle(x+radius,y-radius,radius)
                c.clipPath(path,stroke=0)
                c.drawImage(img,x+radius-w*scale/2,y-radius-h*scale/2,w*scale,h*scale,mask='auto')
                c.restoreState()
        c.showPage()
    c.save()
    return out.getvalue()

def export(payload,dest,fmt):
    result=plan_for(payload,fmt!="pdf")
    dest.parent.mkdir(parents=True,exist_ok=True)
    if fmt!="html":
        dest.with_suffix(".pdf").write_bytes(pdf(result["plan"]))
    if fmt!="pdf":
        dest.with_suffix(".html").write_text(result["html"],encoding="utf-8")
    print(dest.name,len(result["plan"]["pages"]),"Seite(n)")
