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
