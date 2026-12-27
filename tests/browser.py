"""Optional end-to-end smoke test against the local editor and CLI. Synthetic data only."""
import os
from pathlib import Path
import tempfile
import subprocess
import sys
import json
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    requests,errors=[],[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def observe(route):
        if route.request.url.startswith(("http:","https:")):
            requests.append(route.request.url)
            route.abort()
        else:
            route.continue_()
    page.route("**/*",observe)
    page.goto((root/"docs"/"index.html").as_uri())
    page.set_default_timeout(7000)
    page.wait_for_function("() => !document.querySelector('#print').disabled")
    assert page.locator("#style").input_value()=="horizont"
    page.locator("#style").select_option("sage")
    page.wait_for_function("() => !document.querySelector('#print').disabled")
    assert "eingespart" in page.locator("#status").inner_text()
    page.locator('[data-mode=design]').click()
    page.locator("#autoFit").uncheck()
    page.wait_for_function("() => document.querySelector('#status').textContent.startsWith('2 Seiten')")
    page.locator("#undo").click()
    page.wait_for_function("() => document.querySelector('#status').textContent.includes('eingespart')")
    assert page.locator("#autoFit").is_checked()
    page.locator('[data-mode=form]').click()
    frame=page.frame_locator("#frame")
    for theme,selector in [("sage","svg text"),("midnight_cloud",".role")]:
        page.locator("#style").select_option(theme)
        page.wait_for_function("() => !document.querySelector('#print').disabled")
        role=frame.locator(selector).filter(has_text="Senior Projektmanager").first
        role.click()
        page.locator("#quick").get_by_label("Position",exact=True).fill("Testposition")
        page.locator("#cancel-edit").click()
        role.click()
        assert page.locator("#quick").get_by_label("Position",exact=True).input_value()=="Senior Projektmanager"
        page.locator("#quick").get_by_label("Position",exact=True).fill("Testposition")
        page.locator("#quick button[type=submit]").click()
        frame.get_by_text("Testposition",exact=True).first.wait_for()
        page.locator("#undo").click()
        role.wait_for()
    page.locator('[data-tab=brief]').click()
    page.locator("#duplicate").click()
    assert page.locator("#letters option").count()==2
    assert page.get_by_label("Firma *").input_value()==""
    assert page.locator("#form textarea").input_value()
    page.locator("#undo").click()
    assert page.locator("#letters option").count()==1
    page.locator("#redo").click()
    assert page.locator("#letters option").count()==2
    page.locator("#undo").click()
    page.locator('[data-tab=cv]').click()
    page.get_by_role("button",name="Persönliche Daten").click()
    assert not page.get_by_label("Name *",exact=True).is_visible()
    page.locator('[data-mode=yaml]').click()
    for theme in ("sage","atlas","folio","dune","raster","nord","horizont","midnight_cloud"):
        page.locator("#style").select_option(theme)
        page.evaluate("""() => {
          const cv=CVEngine.examples().cv;
          cv.berufserfahrung=Array(6).fill(cv.berufserfahrung).flat();
          const t=document.querySelector('#yaml');
          t.value=jsyaml.dump(cv,{noRefs:true});t.dispatchEvent(new Event('input'));
        }""")
        page.wait_for_function("() => !document.querySelector('#print').disabled")
        frame=page.frame_locator("#frame")
        assert frame.locator(".sheet").count()>1
        if theme!="midnight_cloud":
            assert frame.locator("svg text").filter(has_text="Senior Projektmanager").count()==6
        else:
            assert frame.locator(".timeline-item").count()>=18
        assert frame.locator(".next #sidebar").count()==0
    page.locator('[data-tab=brief]').click()
    page.wait_for_function("() => !document.querySelector('#print').disabled")
    with page.expect_download() as save:
        page.locator('#backup').click()
    file=Path(tmp)/"test.json"
    save.value.save_as(file)
    assert len(json.loads(file.read_text(encoding="utf-8"))["letters"])==1
    page.locator("#yaml").fill(page.locator("#yaml").input_value()+"\n  "+("lange Zeile "*500))
    page.wait_for_function("() => document.querySelector('#status').textContent.includes('zu lang')")
    assert page.locator("#print").is_disabled()
    assert not errors and not requests,(errors,requests)
    browser.close()
    subprocess.run([sys.executable,"generate.py","--project",str(file),"--all"],cwd=root,
                   env={**os.environ,"CV_HOME":tmp},check=True)
    assert len(list(Path(tmp).rglob("*.pdf")))==2
    print("Editor, Offlinebetrieb, Überlauf, Projektdatei und PDF erfolgreich")
