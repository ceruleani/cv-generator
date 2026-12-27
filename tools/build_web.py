"""Build the public and offline editor from an explicit list of public resources."""
import base64
import hashlib
import json
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
PUBLIC = ROOT / "examples"
COLLECTION = ("atlas","folio","raster","dune","nord","horizont")
STYLES = ("midnight_cloud", "sage", *COLLECTION)
TEMPLATES = ["base.html", "lebenslauf.html", "anschreiben.html"] + [
    f"sections/{name}.html" for name in ("_macros","kontakt","skills","sprachen","tags","text","timeline")
]

def read(path):
    if path.is_symlink() or path.resolve() != path.absolute():
        raise ValueError(f"Nur reguläre Projektdateien erlaubt: {path.name}")
    return path.read_text(encoding="utf-8")

PUBLIC_HASHES = {'anschreiben/beispiel.yaml': '93828e486ff88a05a81f25df561d561238d9fa85db34bd02344e0cce5da06880', 'beispiel.yaml': '4a171ed53756a13fe67ac68865638cc5e82924b2e30992b08336679f8b1b1b1a', 'layout.yaml': '35d3b33533079eb9fe57e5a611a831e16b5075b38398cbdd4cb908a9b66f5491'}

FONT_FILES = {"L":"Inter_400Regular", "B":"Inter_700Bold", "S":"CormorantGaramond_400Regular", "I":"CormorantGaramond_400Regular_Italic"}

def fonts():
    from reportlab.pdfbase.ttfonts import TTFont
    result={}
    for id,name in FONT_FILES.items():
        path=ROOT/"fonts"/(name+".ttf")
        if path.resolve()!=path.absolute(): raise ValueError("Keine verlinkten Schriften")
        face=TTFont(id,str(path)).face
        result[id]={"widths":face.charWidths, "data":base64.b64encode(path.read_bytes()).decode()}
    return result

def public_data():
    for name,digest in PUBLIC_HASHES.items():
        if hashlib.sha256(read(PUBLIC/name).encode()).hexdigest()!=digest:
            raise ValueError("Öffentliche Beispieldatei verändert, Build abgebrochen: "+name)
    # The build never reads the CLI's private data directory or arbitrary YAMLs.
    return {
        "templates": {t: read(ROOT/"templates"/t) for t in TEMPLATES},
        "styles": {s: ("/* vector */" if s in COLLECTION else read(ROOT/"templates"/"css"/(s+".css"))) for s in STYLES},
        "fonts":fonts(),
        "paper": read(WEB/"paper.css"),
        "layout": yaml.safe_load(read(PUBLIC/"layout.yaml"))["sektionen"],
        "examples": {
            "cv":yaml.safe_load(read(PUBLIC/"beispiel.yaml")),
            "brief":yaml.safe_load(read(PUBLIC/"anschreiben"/"beispiel.yaml"))
        }
    }

def engine():
    data = json.dumps(public_data(),ensure_ascii=False).replace("<","\\u003c")
    return "window.CV_BUNDLE="+data+";\n"+read(WEB/"minijinja.js")+"\n;"+read(WEB/"sage.js")+"\n;"+read(WEB/"horizont.js")+"\n;"+read(WEB/"collection.js")+"\n;"+read(WEB/"engine.js")

def build():
    script = read(WEB/"gallery.js")+"\n;"+read(WEB/"vendor"/"js-yaml.min.js")+"\n;"+engine()+"\n;"+read(WEB/"pages.js")+"\n;"+read(WEB/"preview-edit.js")+"\n;"+read(WEB/"app.js")
    if "</script" in script.lower():
        raise ValueError("Script-Ende im Bundle")
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    policy = (f"default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; "
              "font-src data:; img-src data: blob:; frame-src 'self' about:; connect-src 'none'; "
              "form-action 'none'; base-uri 'none'; object-src 'none'")
    header = f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n<meta name="referrer" content="no-referrer">'
    css = "<style>"+read(WEB/"app.css")+"</style>"
    return (read(WEB/"editor.html").replace("</body>", "<!--"+read(WEB/"vendor"/"js-yaml.LICENSE")+"\n"+read(ROOT/"fonts"/"inter-OFL.txt")+"\n"+read(ROOT/"fonts"/"cormorant-garamond-OFL.txt")+"--></body>").replace('<link rel="stylesheet" href="app.css">',header+css)
            .replace('<!--APP-->','<script>'+script+'</script>'))

if __name__ == "__main__":
    path = ROOT/"docs"/"index.html"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(build().encode())
    print("Editor erstellt: docs/index.html")
