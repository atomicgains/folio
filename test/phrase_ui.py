"""Offline integration checks using only generated examples, no customer files."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
from docx import Document
from reportlab.pdfgen.canvas import Canvas


def fixture(ext):
    stream = BytesIO()
    if ext == 'docx':
        doc = Document()
        doc.add_heading("The power of a deep dive", level=1)
        doc.add_paragraph("Take a deep dive. Journey after journey. A digital landscape.")
        paragraph = doc.add_paragraph("In the ")
        paragraph.add_run("world").bold = True
        paragraph.add_run(" of design, it's not just a journey.")
        doc.add_paragraph("The power of imagination. In the face of change, take a deep dive.")
        doc.add_paragraph("It is worth noting that we can do this together.")
        doc.add_paragraph("Our flagship. Our flagship. A beacon. A deep dive. In the world of maps.")
        doc.add_paragraph("Remember that the power of language goes beyond expectations.")
        doc.save(stream)
    elif ext == 'pptx':
        with ZipFile("build/assets/pitch.pptx") as src, ZipFile(stream,"w") as out:
            for info in src.infolist():
                data = src.read(info)
                if info.filename == "ppt/slides/slide1.xml":
                    data = data.replace(b'Project name', b'Journey')
                if info.filename == "ppt/slides/slide3.xml":
                    data = data.replace(b'What needs a decision?', b'Journey after journey')
                out.writestr(info, data)
    else:
        pdf = Canvas(stream, invariant=1)
        for text in ["A journey.", "A JOURNEY after journey."]:
            pdf.drawString(40, 700, text)
            pdf.showPage()
        pdf.save()
    return dict(name="Phrases."+ext, mimeType="application/octet-stream",buffer=stream.getvalue())


def exercise(page, path, ext):
    def press(label):
        page.get_by_role("button",name=label,exact=True).click()
    page.locator('input[aria-label="Choose a file"]').set_input_files(fixture(ext))
    if ext == 'pptx':
        page.locator('.pptx-surface__stage').first.wait_for()
        press("Edit speaker notes")
        page.get_by_label("Text to apply").fill("A journey in the notes")
        press("Apply text")
        page.get_by_text("Unsaved changes",exact=True).first.wait_for()
    if ext == 'docx':
        page.locator('.docx-page').first.wait_for()
    press("AI phrases")
    report = page.get_by_role('dialog', name='AI phrases')
    report.locator('.phraseTotals,[role=alert]').wait_for()
    assert not report.get_by_role("alert").count(), report.inner_text()
    def count(phrase):
        return int(report.locator(".phraseRow").filter(has=page.get_by_text(phrase,exact=True)).locator('strong').text_content())
    assert count('journey') == (4 if ext == 'pptx' else 3), report.inner_text()
    assert report.evaluate("d=>d.scrollWidth<=d.clientWidth")
    if ext=='docx':
        assert count('deep dive')==4 and count('the power of')==3
        assert count('in the world of')==2 and count('take a deep dive')==2
        assert count('it is worth noting that')==1
        if report.locator('.phraseTabs').is_visible():
            press("4 words")
            assert report.get_by_text("take a deep dive",exact=True).is_visible()
            press("5+ words")
            assert report.get_by_text("it is worth noting that",exact=True).is_visible()
            press("1 word")
        else:
            assert len(set(report.locator('h3').evaluate_all('h=>h.slice(0,4).map(i=>i.getBoundingClientRect().left)')))==4
        report.get_by_label('Sort phrases').select_option('name')
        report.get_by_label('Filter phrases').fill('JOUR')
        assert report.locator('.phraseRow').count()==1
        report.get_by_label('Filter phrases').fill('')
        report.get_by_label('Sort phrases').select_option('uses')
    report.get_by_text("journey",exact=True).click()
    press("Next example")
    report.locator('.phrasePreview mark').filter(has_text="journey").wait_for()
    if ext=='pdf':
        assert "Page 2" in report.locator('.phrasePreview').inner_text()
    page.screenshot(path=path/("phrases-"+ext+".png"))
    if ext=='docx':
        press("Go to text")
        report.wait_for(state='detached')
        press("AI phrases")
        report.get_by_label('Analyze', exact=True).select_option('selection')
        report.get_by_text("1 match",exact=True).wait_for()
        assert count("journey")==1
    press("Close AI phrases")
    # The document reader, classifier and secondary analysis must all work
    # with the origin disabled and after the existing phrase report closes.
    press("AI Writing Checker")
    check = page.get_by_role("dialog", name="AI Writing Checker", exact=True)
    check.locator(".pcSummary,.pcAdvice").wait_for()
    assert not check.get_by_role("alert").count(), check.inner_text()
    assert check.evaluate("d=>d.scrollWidth<=d.clientWidth")
    source = check.get_by_label("Check text from")
    if ext == "docx":
        assert source.input_value() == "selection", check.inner_text()
        assert "No score" in check.inner_text()
        source.select_option("all")
        check.locator(".pcSummary,.pcAdvice").wait_for()
        assert not check.get_by_role("alert").count(), check.inner_text()
    source.select_option("paste")
    check.get_by_label("Text to check").fill(Path("test/pattern-sample.txt").read_text(encoding="utf8"))
    press("Check draft")
    check.locator(".pcResult > strong").filter(has_text="98").wait_for()
    press("Compare drafts")
    assert "Baseline 98" in check.inner_text()
    assert check.evaluate("d=>d.scrollWidth<=d.clientWidth")
    page.screenshot(path=path/("pattern-"+ext+".png"))
    press("Close AI Writing Checker")
    print("PASS offline Pattern Check",ext,flush=True)
    if ext=='pptx':
        # Dismiss only our deliberately unsaved synthetic notes.
        def leave(dialog):
            assert dialog.type == "confirm" and dialog.message.startswith("Leave without saving")
            dialog.accept()
        page.once("dialog", leave)
    press("Back to files")
    page.get_by_text("Offline ready", exact=True).wait_for()
    print("PASS offline phrase report", ext, flush=True)
