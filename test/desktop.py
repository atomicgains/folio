"""Integration suite for the QA-only desktop hosts. It uses synthetic data in build/.
Run from the repository root after building QA. Never accepts document paths.
"""
import argparse
import shutil
from pathlib import Path
import subprocess
from zipfile import ZipFile
from xml.etree import ElementTree
from docx import Document
from PIL import Image
from pypdf import PdfReader

ROOT = Path("build").resolve()
WORD = "Field notes – test.docx"
FORM = "PDF sample – review.pdf"

def run(command, log, expected):
    position = log.stat().st_size if log.exists() else 0
    subprocess.run(command, check=True, timeout=95,
                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    with log.open("rb") as f:
        f.seek(position)
        text = f.read().decode("utf-8")
    assert expected in text and "DONE" in text, text[-800:]
    for line in text.splitlines():
        # Chromium emits this advisory while its slide find box changes the canvas width.
        if line.startswith("ERR ResizeObserver loop completed"):
            continue
        assert not line.startswith(("FAILED", "ERR ", "REJ ", "TIMEOUT", "ERROR ", "PDFTEST ERROR")), line
    print("PASS", expected, flush=True)

def inspect(out):
    with ZipFile(out / "Edited slides.pptx") as deck:
        assert deck.testzip() is None
        assert b"Coastal survey" in deck.read("ppt/slides/slide1.xml")
        assert b"Synthetic speaker notes" in deck.read("ppt/notesSlides/notesSlide1.xml")
        assert b"<a:tbl>" in deck.read("ppt/slides/slide4.xml")
        ElementTree.fromstring(deck.read("ppt/presentation.xml"))
    with ZipFile(out / "Chart.pptx") as deck:
        assert any(p.startswith("ppt/charts/chart") for p in deck.namelist())
        assert b"transition" in deck.read("ppt/slides/slide2.xml")
    with Image.open(out / "Slide.png") as image:
        assert image.width >= 1280
        image.verify()
    pages = PdfReader(out / "deck.pdf").pages
    assert len(pages) == 4
    assert all(abs(float(p.mediabox.width) / float(p.mediabox.height) - 16/9) < 0.02 for p in pages)
    doc = Document(out / WORD)
    assert any(r.text == "Wellington" and r.bold for p in doc.paragraphs for r in p.runs)
    assert len(doc.tables) == 1 and len(doc.inline_shapes) == 1
    assert len(PdfReader(out / "proof.pdf").pages) == 2
    reviewed = PdfReader(out / "Edited sample.pdf")
    assert reviewed.get_fields()["visitor"]["/V"] == "QA Visitor"
    assert reviewed.get_fields()["confirmed"]["/V"] != "/Off"
    assert "Friday" in reviewed.pages[0].extract_text()
    marks = list((out/"SignatureLibrary").glob("*.mark"))
    assert marks and all(b"%PDF-" not in f.read_bytes() for f in marks)
    originals = list((out/"Versions").glob("*.docx"))
    assert any(f.read_bytes() == (ROOT / WORD).read_bytes() for f in originals)
    print("PASS independent DOCX, PPTX, PNG, PDF, encrypted mark and version checks", flush=True)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--electron", type=Path, help="Matching Electron binary to exercise the Mac host")
    args = parser.parse_args()
    if not __debug__:
        raise RuntimeError("Do not disable assertions")
    if args.electron:
        out = ROOT / "MacTest"
        for case, marker in [("blank","BLANK AND CHART OK"),("slides","PRESENT OK"),
                             ("reopen","DECK REOPEN OK"),("advanced","ADVANCED PDF READY AND EXPORTED"),("pdf","PDFTEST saved {"),
                             ("signed","PDFTEST REOPEN OK"),("word","PDF done")]:
            run([args.electron.resolve(), ROOT / "MacQA", case],out/"test.log",marker)
    else:
        out = ROOT / "QA"
        out.mkdir(exist_ok=True)
        # Keep the common input immutable, even when both hosts share the checkout.
        shutil.copyfile(ROOT / WORD, out / WORD)
        shutil.copyfile(ROOT / FORM, out / "Interaction test.pdf")
        for args, marker in [(["--new=slides"],"BLANK AND CHART OK"),(["--new=pitch"],"PRESENT OK"),
            ([out / "Edited slides.pptx"],"DECK REOPEN OK"),([ROOT / FORM],"PDFTEST saved {"),
            ([out / "Edited sample.pdf"],"PDFTEST REOPEN OK"),([out / "Interaction test.pdf"],"INTERACTION TEST COMPLETE"),
            ([out / WORD],"PDF done"),([],"NEW SAVED A shiny new document.")]:
            run([ROOT / "FolioQA.exe",*args],out/"qa.log",marker)
    inspect(out)

if __name__ == "__main__":
    main()
