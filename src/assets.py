from pathlib import Path
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image, ImageDraw
from io import BytesIO
import zipfile
# Only generated documents and icons go into build/assets. QA fixtures live beside it.
out=Path('build/assets')
out.mkdir(exist_ok=True,parents=True)
def logo():
    img=Image.new('RGBA',(512,512))
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((12,12,499,499),118,fill='#205bd6')
    d.polygon([(124,88),(305,88),(392,176),(392,420),(124,420)],fill='#ffffff')
    d.polygon([(305,88),(392,176),(305,176)],fill='#9aceff')
    for i,w in enumerate([198,198,136]):
        d.rounded_rectangle((162,213+57*i,162+w,238+57*i),12,fill='#205bd6')
    img.save('build/Folio.icns',format='ICNS')
    # The phone build copies only these three launcher sizes into the web root.
    for n in (180, 192, 512):
        img.resize((n, n), Image.Resampling.LANCZOS).save(f'build/icon-{n}.png')
    img.save('build/Folio.ico',sizes=[(n,n) for n in [16,20,24,32,40,48,64,128,256]])
    img.resize((96,96),Image.Resampling.LANCZOS).save(out/'logo.png')
logo()
def doc(name,accent='184BB3'):
    a=Document()
    a.core_properties.author=''; a.core_properties.title=''; a.core_properties.comments=''
    sec=a.sections[0]
    sec.page_height=Inches(11); sec.page_width=Inches(8.5)
    for k in ['top','bottom','left','right']: setattr(sec,k+'_margin',Inches(1))
    for st in a.styles:
        if st.type not in (1,2): continue
        if st.name not in ('Normal','Title','Subtitle','Heading 1','Heading 2','Heading 3','List Bullet','List Number','Header','Footer','Quote'): continue
        st.font.name='Times New Roman' if name=='blank' else 'Calibri'
        fonts=st.element.find('.//'+qn('w:rFonts'))
        if fonts is not None:
            for key in list(fonts.attrib):
                if 'theme' in key.lower(): del fonts.attrib[key]
        pf=st.paragraph_format
        pf.space_after=Pt(6);pf.line_spacing=1.1
        if st.name in ('Title','Heading 1','Heading 2','Heading 3'):
            i=['Title','Heading 1','Heading 2','Heading 3'].index(st.name)
            st.font.size=Pt(([19,15,14,12] if name=='blank' else [30,16,14,12])[i])
            st.font.bold=True
            pf.keep_with_next=True
            pf.space_before=Pt(0 if not i else 14)
            st.font.color.rgb=RGBColor.from_string('000000' if name=='blank' else accent)
            for border in st.element.xpath('./w:pPr/w:pBdr'): border.getparent().remove(border)
        elif st.name=='Normal':
            st.font.size=Pt(12)
            st.font.color.rgb=RGBColor.from_string('000000' if name=='blank' else '253654')
    return a
def label(d,s,c):
    p=d.add_paragraph()
    r=p.add_run(s);r.font.size=Pt(10);r.font.bold=True;r.font.color.rgb=RGBColor.from_string(c)
    p.paragraph_format.space_after=Pt(8)
def grid(d,rows,widths,accent):
    t=d.add_table(rows=len(rows),cols=len(widths));t.autofit=False
    t.style='Table Grid'
    for j,w in enumerate(widths):t.columns[j].width=Inches(w)
    for i,r in enumerate(rows):
        for j,v in enumerate(r):
            c=t.cell(i,j);c.width=Inches(widths[j])
            fill=OxmlElement('w:shd'); fill.set(qn('w:fill'),accent if i==0 else ('EEF4FF' if i%2 else 'FFFFFF'));c._tc.get_or_add_tcPr().append(fill)
            p=c.paragraphs[0];p.paragraph_format.space_before=Pt(5); p.paragraph_format.space_after=Pt(5)
            run=p.add_run(v);run.bold=i==0;run.font.size=Pt(11)
            if not i: run.font.color.rgb=RGBColor.from_string('FFFFFF')
    repeat=OxmlElement('w:tblHeader');t.rows[0]._tr.get_or_add_trPr().append(repeat)
def save(d,k):
    d.save(out/(k+'.docx'))
d=doc('blank'); d.add_paragraph(); save(d,'blank')
d=doc('letter','295087');d.add_heading('[Your name]',0);d.add_paragraph('[Email]   /   [Phone]')
d.add_paragraph('');d.add_paragraph('[Date]');d.add_paragraph('[Recipient name]\n[Organisation]\n[Address]');d.add_paragraph('')
d.add_paragraph('Dear [Name],');d.add_paragraph('[Explain why you are writing.]');d.add_paragraph('[Add the details your reader needs.]');d.add_paragraph('[Say what you would like to happen next.]');d.add_paragraph('Kind regards,');d.add_paragraph('');d.add_paragraph('[Your name]');save(d,'letter')
d=doc('meeting');label(d,'MEETING NOTES','184BB3');d.add_heading('[Meeting name]',0)
d.add_paragraph('[Date]   /   [Location]');d.add_heading('Attendees',1);d.add_paragraph('[Names]')
d.add_heading('Discussion',1);d.add_paragraph('[What did the group discuss?]','List Bullet');d.add_heading('Decisions',1);d.add_paragraph('[Record the decision and why it was made.]','List Bullet')
d.add_heading('Next steps',1);grid(d,[['Action','Owner','Due date'],['[Task]','[Name]','[Date]'],['','',''],['','','']],[3.5,1.6,1.4],'184BB3');d.add_heading('Next meeting',1);d.add_paragraph('[Date, time and location]');save(d,'meeting')
d=doc('brief','954C32');label(d,'PROJECT BRIEF','954C32');d.add_heading('[Project name]',0);d.add_paragraph('[Lead]   /   [Date]')
for title,body in [('Objective','[What will change for the people using this project?]'),('Scope','[List the work you will deliver and any exclusions.]'),('Success measures','[How will you know the project has worked?]')]:
    d.add_heading(title,1); d.add_paragraph(body)
d.add_heading('Milestones',1);grid(d,[['Deliverable','Owner','Target date'],['[First milestone]','[Name]','[Date]'],['','',''],['','','']],[3.3,1.7,1.5],'954C32')
d.add_heading('Open questions',1);d.add_paragraph('[What needs a decision before work can begin?]');save(d,'brief')
d=doc('resume','473D72');d.add_heading('[Your name]',0);label(d,'[JOB TITLE]','473D72');d.add_paragraph('[Location]   /   [Phone]   /   [Email]')
d.add_heading('Profile',1);d.add_paragraph('[Summarise your experience and the kind of work you do.]')
d.add_heading('Experience',1)
for i in range(2):
    d.add_heading('[Role] at [Organisation]',2);d.add_paragraph('[Start date] to [End date]')
    d.add_paragraph('[Describe a result you achieved and how you achieved it.]','List Bullet')
    d.add_paragraph('[Add a second accomplishment.]','List Bullet')
d.add_heading('Education',1);d.add_paragraph('[Qualification], [Institution], [Year]');d.add_heading('Skills',1);d.add_paragraph('[Relevant tools and skills]');save(d,'resume')
# Rich input for integration tests, kept out of the distributed program.
d=doc('fixture');d.add_heading('Field journal',0);p=d.add_paragraph('A quiet morning in ');p.add_run('Auckland').bold=True
p.add_run(' before the rain.').italic=True; d.add_heading('Bird sightings',1)
grid(d,[['Species','Count'],['Tūī','3'],['Kākā','2']],[4.5,2],'184BB3')
d.add_paragraph('Bring binoculars.','List Bullet');d.add_picture(str(out/'logo.png'),width=Inches(.75))
d.sections[0].header.paragraphs[0].text='Field notes';d.sections[0].footer.paragraphs[0].text='Private field research'
d.add_page_break();d.add_heading('Second day',1);d.add_paragraph('Café notes — 早上好.');d.save('build/Field notes – test.docx')
