from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor, white
from pathlib import Path
from pypdf import PdfReader
p=Path('build/PDF sample – review.pdf')
c=Canvas(str(p),pagesize=(612,792),invariant=1)
c.setTitle('Visit confirmation')
dark=HexColor('#193e37')
c.setFillColor(dark);c.setFont('Helvetica',16);c.drawString(56,721,'Tuesday')
c.setFont('Helvetica-Bold',28);c.drawString(56,659,'Visit confirmation')
c.setFont('Helvetica',13);c.drawString(56,620,'Please add your name and confirm you have read the schedule.')
c.drawString(56,564,'Full name')
c.acroForm.textfield(name='visitor',x=56,y=510,width=300,height=36,fillColor=white,borderColor=dark,textColor=dark,fontSize=14)
c.acroForm.checkbox(name='confirmed',x=56,y=464,size=17,fillColor=white,borderColor=dark,buttonStyle='check')
c.drawString(83,467,'I have read the schedule.')
c.drawString(56,410,'Signature')
c.line(56,313,337,313);c.showPage()
c.setFont('Helvetica-Bold',23);c.drawString(56,690,'Schedule');c.setFont('Helvetica',14);c.drawString(56,640,'Arrival and welcome at 9 am.');c.save()
r=PdfReader(str(p));print(list(r.get_fields().keys()),[[str(ref.get_object().get('/T')) for ref in page.get('/Annots',[])] for page in r.pages])

# Keep the original fixture stable for existing desktop tests. This additional
# copy exercises document-level structures that simple page-only saves can lose.
from pypdf import PdfWriter
from pypdf.annotations import Link
from pypdf.generic import NameObject, DictionaryObject, ArrayObject, TextStringObject, DecodedStreamObject

writer = PdfWriter(clone_from=r)
parent = writer.add_outline_item(title='Visit',page_number=0)
writer.add_outline_item(title='Schedule',page_number=1,parent=parent)
writer.add_named_destination('Schedule',1)
writer.add_annotation(0,Link(rect=(55,25,210,50),target_page_index=1))
writer.add_attachment('agenda.txt',b'Arrival at 9 am')
layer=writer._add_object(DictionaryObject({
    NameObject('/Type'):NameObject('/OCG'), NameObject('/Name'):TextStringObject('Agenda notes')
}))
writer.root_object[NameObject('/OCProperties')]=DictionaryObject({
    NameObject('/OCGs'):ArrayObject([layer]),
    NameObject('/D'):DictionaryObject({NameObject('/Order'):ArrayObject([layer]),NameObject('/ON'):ArrayObject([layer])})
})
# Exercise reachable layer content and a link using a named destination. A
# combine operation can legitimately discard unreferenced catalog entries.
page=writer.pages[0]
page["/Resources"][NameObject("/Properties")]=DictionaryObject({NameObject("/Agenda"):layer})
stream=DecodedStreamObject()
stream.set_data(b"/OC /Agenda BDC\nq 0.1 0.3 0.8 rg 56 705 115 2 re f Q\nEMC\n")
page[NameObject("/Contents")]=ArrayObject([page.raw_get("/Contents"),writer._add_object(stream)])
for ref in page["/Annots"]:
    if ref.get_object().get("/Subtype")=="/Link":
        ref.get_object()[NameObject("/Dest")]=TextStringObject("Schedule")
writer.write('build/Layered sample.pdf')
