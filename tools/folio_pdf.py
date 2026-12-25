"""Offline PDF batch commands. Run with Python and the pinned pypdf dependency.

Writes only new files. Keep the source PDFs. These page-based operations
cannot preserve every document-level or cryptographic feature of a source.
"""
import argparse
import json
from pathlib import Path
import re
import tempfile
from pypdf import PdfReader, PdfWriter


def selection(value, total):
    pages = []
    for item in value.split(','):
        match = re.fullmatch(r'(\d+)(?:-(\d+))?', item.strip())
        if not match:
            raise ValueError("Use one-based page ranges such as 1,3-5")
        a = int(match[1])
        b = int(match[2] or a)
        if not 1 <= a <= b <= total or len(pages) + b - a >= 10000:
            raise ValueError("Invalid page range or too many pages")
        pages.extend(range(a-1, b))
    return pages


def export(writer, dest):
    # Both Windows rename and POSIX link fail if someone already claimed
    # the destination. Plain POSIX rename could silently replace a file.
    import os
    with tempfile.TemporaryDirectory(dir=dest.parent) as temp:
        staged = Path(temp)/'output.pdf'
        writer.write(staged)
        with staged.open('rb') as src:
            if len(PdfReader(src).pages) != len(writer.pages):
                raise ValueError("Saved page count mismatch")
        if os.name == 'nt':
            os.rename(staged,dest)
        else:
            os.link(staged,dest)


def load(path):
    if path.suffix.lower() != '.pdf' or not path.is_file() or path.stat().st_size > 64*1024*1024:
        raise ValueError("Use local PDF files of up to 64 MiB each")
    pdf = PdfReader(path)
    if pdf.is_encrypted:
        raise ValueError("Use Advanced PDF for protected documents")
    return pdf


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(dest='action',required=True)
    for name in ['info','combine','split','extract','rotate']:
        cmd = subs.add_parser(name)
        cmd.add_argument('files',type=Path,nargs='+' if name=='combine' else 1)
        if name!='info':
            cmd.add_argument('--out',type=Path,required=True,help='New PDF, or a new folder for split')
        if name in ['extract','rotate']:
            cmd.add_argument('--pages',required=name=='extract',help='Example 1,3-5')
        if name=='rotate':
            cmd.add_argument('--degrees',type=int,choices=[90,180,270],required=True)
        if name=='split':
            how = cmd.add_mutually_exclusive_group(required=True)
            how.add_argument('--every',type=int)
            how.add_argument('--before',help='Page numbers to start new files')
    args = parser.parse_args()
    if len(args.files)>30 or sum(p.stat().st_size for p in args.files)>128*1024*1024:
        parser.error('Use no more than 30 PDFs or 128 MiB per batch.')
    docs = [load(p) for p in args.files]
    source=docs[0]
    total=len(source.pages)
    if args.action=='info':
        print(json.dumps({'pages':total,'title':(source.metadata or {}).get('/Title'),
            'fields':list((source.get_fields() or {}).keys()),'attachments':list(source.attachments),
            'destinations':list(source.named_destinations),
            'layers':[str(layer.get_object().get('/Name','')) for layer in source.root_object.get('/OCProperties',{}).get('/OCGs',[])]},default=str))
        return
    if args.out.exists() or args.out.is_symlink():
        parser.error('Output already exists. Choose a new path.')
    if args.action=='split':
        if args.every is not None:
            if args.every<1:
                parser.error('Use a positive page interval.')
            points=list(range(0,total,args.every))
        else:
            points=sorted({0,*selection(args.before,total)})
        if not 1<=len(points)<=1000:
            parser.error('Choose between 1 and 1000 outputs.')
        args.out.mkdir()
        for idx,start in enumerate(points):
            end=points[idx+1] if idx+1<len(points) else total
            writer=PdfWriter()
            writer.append(source,pages=(start,end))
            export(writer,args.out/f'pages-{start+1:04}-{end:04}.pdf')
        return
    if args.out.suffix.lower()!='.pdf':
        parser.error('Output must end in .pdf')
    writer=PdfWriter()
    if args.action=='rotate':
        writer.clone_document_from_reader(source)
        for i in set(selection(args.pages,total) if args.pages else range(total)):
            writer.pages[i].rotate(args.degrees)
    elif args.action=='extract':
        writer.append(source,pages=selection(args.pages,total))
    else:
        for number,(doc,path) in enumerate(zip(docs,args.files),1):
            if doc.get_fields():
                doc.add_form_topname(f'document{number}')
            writer.append(doc,outline_item=path.stem,import_outline=True)
            for name,values in doc.attachments.items():
                for index,value in enumerate(values,1):
                    safe=re.sub(r'[^A-Za-z0-9_. -]', '_',str(name))[:128]
                    writer.add_attachment(f'{number}-{index}-{safe}',value)
    export(writer,args.out)


if __name__=='__main__':
    main()
