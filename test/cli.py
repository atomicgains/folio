"""End-to-end command checks with the synthetic layered PDF and fresh paths."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
from sys import executable
from pypdf import PdfReader
import json


def invoke(*args, ok=True):
    result=run([executable,'tools/folio_pdf.py',*args],capture_output=True,text=True,timeout=30)
    assert (result.returncode==0)==ok,result.stderr[:900]
    return result.stdout


with TemporaryDirectory() as tmp:
    root=Path(tmp)
    source='build/Layered sample.pdf'
    assert json.loads(invoke('info',source))['layers']==['Agenda notes']
    one=root/'page.pdf'
    invoke('extract',source,'--pages','2','--out',one)
    assert len(PdfReader(one).pages)==1 and 'Schedule' in PdfReader(one).pages[0].extract_text()
    invoke('extract',source,'--pages','1','--out',one,ok=False)
    invoke('extract',source,'--pages','0','--out',root/'bad.pdf',ok=False)
    invoke('rotate',source,'--degrees','90','--pages','1','--out',root/'turned.pdf')
    assert [p.rotation for p in PdfReader(root/'turned.pdf').pages]==[90,0]
    invoke('combine',source,source,'--out',root/'joined.pdf')
    joined=PdfReader(root/'joined.pdf')
    assert len(joined.pages)==4 and len(joined.attachments)==2
    assert len([key for key in joined.get_fields() if key.endswith('.visitor')])==2
    invoke('split',source,'--before','2','--out',root/'parts')
    assert len(list((root/'parts').glob('*.pdf')))==2
    invoke('split',source,'--every','2','--out',root/'full')
    assert len(PdfReader(root/'full/pages-0001-0002.pdf').pages)==2
    print('PASS CLI, ranges, field and attachment preservation, overwrite refusal')
