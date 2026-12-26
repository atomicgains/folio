"""Mobile browser integration with synthetic files only. Run after the mobile build."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from io import BytesIO
import sys
import threading
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from pypdf import PdfReader
from phrase_ui import exercise as check_phrases


class Server(SimpleHTTPRequestHandler):
    # Withhold every asset at the origin, including on WebKit ports whose
    # network emulation blocks service-worker navigation itself.
    offline = False

    def do_GET(self):
        if Server.offline:
            self.send_error(503)
            return
        super().do_GET()
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript",
                      ".wasm": "application/wasm", ".webmanifest": "application/manifest+json"}

    def log_message(self, *args):
        pass


def run(engine, url):
    browser = engine.launch()
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  is_mobile=True, has_touch=True, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)[:200]))
    page.on("response", lambda r: errors.append(str(r.status)+" "+r.url[:100]) if r.status >= 400 else None)
    path = Path("build") / ("check-" + engine.name)
    path.mkdir(exist_ok=True)

    def shot(name):
        page.screenshot(path=path / (name + ".png"))

    def press(label):
        page.get_by_role("button", name=label, exact=True).tap()

    def ready():
        page.get_by_text("Offline ready", exact=True).wait_for()
        assert page.locator(".phoneHome").evaluate("(el) => el.scrollWidth <= el.clientWidth")

    def save(ext):
        page.locator(".phoneSave").tap()
        page.get_by_text("Working copy saved on this device.", exact=True).wait_for()
        with page.expect_download() as capture:
            press("Download a copy")
        dest = path / ("edited." + ext)
        capture.value.save_as(dest)
        press("Back to files")
        ready()
        return dest

    def type_text(tool, text):
        press(tool)
        page.get_by_label("Text to apply").fill(text)
        press("Apply text")
        page.get_by_text("Unsaved changes", exact=True).first.wait_for()

    try:
        page.goto(url)
        ready()
        shot("home")
        # The full UI and all three lazy engines must load on a cold offline visit.
        page.wait_for_function("!!navigator.serviceWorker.controller")
        Server.offline = True
        if engine.name == "chromium":
            context.set_offline(True)
        page.reload()
        ready()
        press("AI Writing Checker")
        review = page.get_by_role("dialog", name="AI Writing Checker", exact=True)
        sample = Path("test/pattern-sample.txt").read_text(encoding="utf8")
        trial = "The new shoes, shown above. " + sample
        review.get_by_label("Import writing sample").set_input_files(
            dict(name="example.md", mimeType="text/markdown", buffer=trial.encode()))
        review.locator(".pcSummary").wait_for()
        assert review.evaluate("d=>d.scrollWidth<=d.clientWidth")
        review.locator(".pcOptions summary").tap()
        review.locator(".pcOption").first.tap()
        review.locator(".pcChange strong").wait_for()
        assert review.get_by_label("Replacement wording").input_value() == "The new shoes are shown above."
        shot("writing-preview")
        press("Apply to draft")
        review.locator(".pcSummary").wait_for()
        assert review.get_by_label("Text to check").input_value().startswith("The new shoes are shown above.")
        press("Undo")
        review.locator(".pcSummary").wait_for()
        assert review.get_by_label("Text to check").input_value() == trial
        press("Close AI Writing Checker")
        press("AI Writing Checker")
        assert review.get_by_label("Text to check").input_value() == ""
        press("Close AI Writing Checker")
        print(engine.name, "PASS standalone offline checker, local import, preview and undo", flush=True)
        press("Blank document")
        page.locator(".docx-page").first.wait_for()
        type_text("Type text", "Documment written on a phone")
        page.get_by_text("Spelling · 1",exact=True).wait_for()
        page.locator(".folioTypo").first.wait_for()
        shot("spelling")
        page.locator(".spellStat").tap()
        page.locator(".miss strong").filter(has_text="Documment").wait_for()
        page.get_by_label("Replace with",exact=True).fill("Document")
        press("Replace")
        page.get_by_text("Spelling ✓",exact=True).wait_for()
        press("Close spelling")
        assert not page.locator(".folioTypo").count()
        page.get_by_text("5 words", exact=True).first.wait_for()
        shot("word")
        page.locator(".wordStat").tap()
        report = page.get_by_role("dialog",name="Word count")
        report.wait_for()
        assert report.locator("tbody tr").first.locator("td").last.inner_text()=="5"
        assert report.locator("tbody tr").nth(1).locator("td").last.inner_text()=="27"
        shot("count")
        press("Close word count")
        print(engine.name,"PASS automatic spelling, corrections and word count",flush=True)
        with ZipFile(save("docx")) as z:
            assert b"Document written on a phone" in z.read("word/document.xml")
        page.locator(".mFiles li button").first.tap()
        page.get_by_text("5 words", exact=True).first.wait_for()
        # Keep an older session open. Saving it after the first tab changes
        # must produce a separate copy, even with the origin unavailable.
        other = context.new_page()
        other.goto(url)
        other.locator(".mFiles li button").first.tap()
        other.get_by_text("5 words", exact=True).first.wait_for()
        type_text("Type text", "First revision. ")
        page.get_by_text("Draft on device", exact=True).wait_for(timeout=42000)
        with ZipFile(save("revision.docx")) as z:
            assert b"First revision." in z.read("word/document.xml")
        # Downloading an unchanged file again must not rotate away its backup.
        page.locator(".mFiles li button").first.tap()
        page.locator(".docx-page").filter(has_text="First revision.").first.wait_for()
        with ZipFile(save("revision-again.docx")) as z:
            assert b"First revision." in z.read("word/document.xml")
        options = page.get_by_role("button", name="File options for Blank document.docx", exact=True)
        options.tap()
        page.get_by_text("Previous save", exact=True).wait_for()
        shot("versions")
        press("Download previous version")
        with page.expect_download() as capture:
            press("Download a copy")
        previous = path / "previous.docx"
        capture.value.save_as(previous)
        with ZipFile(previous) as z:
            xml = z.read("word/document.xml")
            assert b"Document written on a phone" in xml and b"First revision." not in xml
        options.tap()
        press("Open previous as a copy")
        page.get_by_text("5 words", exact=True).first.wait_for()
        page.locator(".mobileBar b").filter(has_text="(restored)").wait_for()
        press("Back to files")
        other.bring_to_front()
        other.get_by_role("button", name="Type text", exact=True).tap()
        other.get_by_label("Text to apply").fill("Independent edit. ")
        other.get_by_role("button", name="Apply text", exact=True).tap()
        other.get_by_text("Unsaved changes",exact=True).first.wait_for()
        other.locator(".phoneSave").tap()
        other.get_by_text("Another window changed this file.", exact=False).wait_for()
        other.get_by_role("button", name="Keep on this device").tap()
        other.get_by_role("button", name="Back to files").tap()
        other.locator(".mFiles b").filter(has_text="(conflict copy)").wait_for()
        assert other.locator(".mFiles li").count()==2
        other.close()
        page.bring_to_front()
        page.reload()
        ready()
        options.tap()
        press("Download current copy")
        with page.expect_download() as capture:
            press("Download a copy")
        latest = path / "latest.docx"
        capture.value.save_as(latest)
        with ZipFile(latest) as z:
            xml = z.read("word/document.xml")
            assert b"First revision." in xml and b"Independent edit." not in xml
        print(engine.name, "PASS autosave, prior version, restore, download and concurrent save", flush=True)
        print(engine.name, "PASS offline Word edit, download and reopen", flush=True)

        picker = page.locator('input[aria-label="Choose a file"]')
        picker.set_input_files("build/assets/pitch.pptx")
        page.locator(".slideHeader").get_by_title("New slide").wait_for()
        page.locator(".pptx-surface__stage").first.wait_for()
        type_text("Edit speaker notes", "A phone presentation note")
        shot("slides")
        # Wait for the editor's live slide tree before issuing another command.
        page.locator(".slideHeader").get_by_title("New slide").tap()
        page.locator(".slideName small").filter(has_text="of 4").wait_for(state="attached")
        with ZipFile(save("pptx")) as z:
            assert b"A phone presentation note" in z.read("ppt/notesSlides/notesSlide1.xml")
            assert "ppt/slides/slide4.xml" in z.namelist()
        print(engine.name, "PASS offline slide insertion, notes and export", flush=True)

        picker.set_input_files("build/Layered sample.pdf")
        page.locator('.pdfTop .sign:not([disabled])').wait_for()
        # WebKit can expose the form before (or without) a persistent canvas.
        # Wait for the actual field and never type into the zoom control.
        text = page.locator('.pdfWork input[aria-label="visitor"], .pdfWork textarea[aria-label="visitor"]').first
        text.wait_for()
        text.fill("Mobile visitor")
        text.blur()
        shot("pdf")
        # The advanced editor must receive the live form value, not an old disk copy.
        page.locator(".pdfTop .pdfAction[aria-label^='PDF tools']").tap()
        page.locator(".toolResults button").filter(has_text="Advanced PDF").first.tap()
        page.get_by_text("Working on a separate copy",exact=False).wait_for(timeout=60000)
        canvas=page.frame_locator('iframe[title="PdfCraft editor"]').locator("canvas")
        for _ in range(12):
            if page.get_by_role("button",name="Download PDF",exact=True).count():
                break
            page.wait_for_timeout(700)
            canvas.press("Control+s")
        with page.expect_download() as captured:
            press("Download PDF")
        advanced=path/"advanced.pdf"
        captured.value.save_as(advanced)
        checked=PdfReader(advanced)
        assert len(checked.pages)==2
        assert checked.get_fields()["visitor"]["/V"]=="Mobile visitor"
        assert checked.outline[0].title=="Visit" and checked.outline[1][0].title=="Schedule"
        assert checked.attachments["agenda.txt"]==[b"Arrival at 9 am"]
        assert checked.get_destination_page_number(checked.named_destinations["Schedule"])==1
        assert any(a.get_object().get("/Subtype")=="/Link" for a in checked.pages[0]["/Annots"])
        assert checked.root_object["/OCProperties"]["/OCGs"][0].get_object()["/Name"]=="Agenda notes"
        print(engine.name,"PASS nested outline, attachment, named destination, link and layer",flush=True)
        press("Keep on device")
        page.get_by_text("Copy saved",exact=True).wait_for()
        press("Back to Folio")
        press("Leave this copy")
        print(engine.name, "PASS offline advanced PDF handoff, edited field and export",flush=True)
        def tools(name):
            press("PDF tools (Ctrl+K)")
            page.locator(".toolResults button").filter(has_text=name).first.tap()

        def download_copy(name):
            with page.expect_download() as event:
                press("Download " + name)
            dest = path / name
            event.value.save_as(dest)
            return dest

        tools("Extract pages")
        page.get_by_label("Page numbers or ranges").fill("2")
        press("Extract pages")
        extract = PdfReader(download_copy("Folio-selection.pdf"))
        assert len(extract.pages) == 1 and "Schedule" in extract.pages[0].extract_text()
        press("Close PDF tools")
        tools("Split PDF")
        press("Split PDF")
        with ZipFile(download_copy("Folio-pages.zip")) as archive:
            assert archive.testzip() is None and len(archive.namelist()) == 2
        press("Close PDF tools")
        tools("Recognize text")
        page.get_by_label("Pages to recognize (1–2)").fill("2")
        press("Recognize text")
        page.get_by_label("Recognized text").wait_for(timeout=60000)
        assert "Schedule" in page.get_by_label("Recognized text").input_value()
        scan = PdfReader(download_copy("Folio-searchable-2.pdf"))
        assert "Schedule" in scan.pages[0].extract_text()
        def check_size(sheet):
            size = (round(sheet.mediabox.width), round(sheet.mediabox.height))
            assert size == (612, 792), size
        check_size(scan.pages[0])
        press("Close PDF tools")
        tools("Recognize text")
        press("All pages")
        press("Recognize text")
        page.get_by_label("Recognized text").wait_for(timeout=90000)
        full=PdfReader(download_copy("Folio-searchable-pages.pdf"))
        assert len(full.pages)==2 and "Schedule" in full.pages[1].extract_text()
        for sheet in full.pages:
            check_size(sheet)
        press("Close PDF tools")
        tools("Recognize text")
        page.get_by_label("Scan multiple PDFs").set_input_files([path/"Folio-selection.pdf",path/"Folio-searchable-2.pdf"])
        press("Recognize text")
        page.get_by_label("Recognized text").wait_for(timeout=90000)
        with ZipFile(download_copy("Folio-searchable-files.zip")) as batch:
            assert len(batch.namelist())==2
            for name in batch.namelist():
                sheet = PdfReader(BytesIO(batch.read(name))).pages[0]
                check_size(sheet)
                recognized = sheet.extract_text()
                if "Schedule" not in recognized:
                    # Synthetic inputs only. Distinguish an empty raster from
                    # a failed OCR pass or a missing PDF text layer.
                    words = page.get_by_label("Recognized text").input_value()
                    images = [(i.image.size, i.image.convert("L").getextrema()) for i in sheet.images]
                    raise AssertionError((name, recognized[:180], words[:360], images))
        press("Close PDF tools")
        print(engine.name, "PASS OCR on all pages and multiple files",flush=True)
        print(engine.name, "PASS extract, split and offline OCR with searchable text", flush=True)
        tools("Combine PDFs")
        page.get_by_label("PDFs to combine").set_input_files(str(path / "Folio-selection.pdf"))
        press("Combine PDFs")
        page.locator(".pdfTools").wait_for(state="detached")
        tools("Document properties")
        page.get_by_label("Title", exact=True).fill("Updated test title")
        press("Apply changes")
        page.locator(".pdfTools").wait_for(state="detached")
        reviewed = PdfReader(save("pdf"))
        assert reviewed.get_fields()["visitor"]["/V"] == "Mobile visitor"
        assert reviewed.metadata.title == "Updated test title"
        assert len(reviewed.pages) == 3
        print(engine.name, "PASS offline PDF form fill and export", flush=True)
        page.locator(".mFiles li").filter(has_text="-advanced.pdf").locator(".mIcon").tap()
        press("Download current copy")
        with page.expect_download() as capture:
            press("Download a copy")
        stored = path / "stored-advanced.pdf"
        capture.value.save_as(stored)
        assert stored.read_bytes() == advanced.read_bytes()
        print(engine.name, "PASS separate on-device advanced PDF is byte-identical", flush=True)

        for ext in ('docx','pdf','pptx'):
            check_phrases(page, path, ext)

        picker.set_input_files({"name": "bad.docx", "mimeType": "application/octet-stream", "buffer": b"bad file data"})
        page.locator(".toast").wait_for()
        assert page.locator(".phoneHome").is_visible()
        assert not errors, errors[:6]
        print(engine.name, "PASS invalid file rejection and no failed asset requests", flush=True)
    except Exception:
        shot("failure")
        if page.locator(".pdfTools").count():
            print(page.locator(".pdfTools").inner_text()[:500], flush=True)
        print(errors[:5], page.locator("body").inner_text()[:460], flush=True)
        print(page.locator(".pdfWork input,.pdfWork textarea").evaluate_all(
            "els=>els.slice(0,8).map(n=>[n.type,n.placeholder,n.getAttribute('aria-label')])"))
        raise
    finally:
        Server.offline = False
        browser.close()


if __name__ == "__main__":
    handler = functools.partial(Server, directory="build")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        for name in sys.argv[1:] or ["chromium", "webkit"]:
            run(getattr(pw, name), f"http://127.0.0.1:{server.server_port}/phone/")
        server.shutdown()
