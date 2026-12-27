import base64
import hashlib
import json
import re
import shutil
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path
from unittest.mock import patch
from tools import build_web as build
import generate

class Tests(unittest.TestCase):
    def test_artifact(self):
        html=build.build()
        self.assertEqual(html,(build.ROOT/"docs/index.html").read_text(encoding="utf-8"))
        self.assertEqual({p.name for p in (build.ROOT/"docs").iterdir()},{"index.html",".nojekyll"})
        script=html.split("<script>")[1].split("</script>")[0]
        self.assertIn("sha256-"+base64.b64encode(hashlib.sha256(script.encode()).digest()).decode(),html)
        self.assertIn("connect-src 'none'",html)
        self.assertNotRegex(html,r"fonts\.googleapis|localStorage\.setItem|<script src=|<link rel=")
        self.assertNotRegex(script,r"\bfetch\(|\bXMLHttpRequest\b|\bsendBeacon\(")

    def test_private_isolation(self):
        before=build.build()
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            data=root/"data"
            data.mkdir()
            private=data/"test.yaml"
            private.write_text("persönliche_daten:\n  name: PRIVATE_TEST_481\n",encoding="utf-8")
            with patch.object(generate,"DATEN_ORDNER",data):
                self.assertIn(private,generate.personen_yamls())
                self.assertEqual(before,build.build())
            shutil.copytree(build.PUBLIC,root,dirs_exist_ok=True)
            private.replace(root/"beispiel.yaml")
            with patch.object(build,"PUBLIC",root),self.assertRaises(ValueError):
                build.build()

    def test_project(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"test.json"
            e=build.public_data()["examples"]
            p.write_text(json.dumps(dict(version=2,cv=e["cv"],letters=[e["brief"]]*4,style="sage")),encoding="utf-8")
            cv,letters,photo,style=generate.inputs(Namespace(project=p,style=None,all=True))
            self.assertEqual(len(letters),4)
            self.assertEqual(photo,"")
            self.assertEqual(style,"sage")
            self.assertEqual(cv,e["cv"])

if __name__=="__main__":
    unittest.main()
