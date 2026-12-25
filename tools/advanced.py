"""Package the official PdfCraft web app as a local, separately licensed component.

No upstream programs are run here. Read only named members after checking the
whole release digest. The large WebAssembly module is compressed for storage.
The module, JS, worker and OCR model bytes remain identical at runtime.
"""
import hashlib
from pathlib import Path
import sys
import urllib.request
import zipfile
import zlib

VERSION = '0.23.2'
SHA256 = 'b5e754838b000e4ad1633cfe9f73b268a3a1dc905ffcfbfdbadd530c9358dedb'
NAME = f'pdfcraft-web-{VERSION}'
ARCHIVE = Path('build') / (NAME + '.zip')
URL = f'https://github.com/storytold/pdfcraft/releases/download/v{VERSION}/{ARCHIVE.name}'
MAIN = 'pdfcraft-web-4f567adfec4b02d7'
OCR = 'pdfcraft-ocr-worker-d9a7ea5f70977e3a'
ASSETS = {
    MAIN + '.js': 'craft.js',
    MAIN + '_bg.wasm': 'craft.deflate',
    'snippets/eframe-d31a8450ea12dfc1/inline0.js': 'craft-inline.js',
    'models/text-detection.onnx': 'text-detection.onnx',
    'models/text-recognition.onnx': 'text-recognition.onnx',
    **{OCR + suffix: OCR + suffix for suffix in ['.js', '_loader.js', '_bg.wasm']},
}

def package():
    ARCHIVE.parent.mkdir(exist_ok=True)
    if not ARCHIVE.exists():
        print('Fetching the pinned PdfCraft web package', file=sys.stderr)
        with urllib.request.urlopen(URL, timeout=120) as response:
            content = response.read(50_000_000)
        if hashlib.sha256(content).hexdigest() != SHA256:
            raise ValueError('Unexpected PDF component digest')
        ARCHIVE.write_bytes(content)
    with ARCHIVE.open('rb') as handle:
        if hashlib.file_digest(handle, 'sha256').hexdigest() != SHA256:
            raise ValueError('Untrusted PDF component. Check the cached archive.')
    target = Path('build/assets')
    target.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(ARCHIVE) as archive:
        for member, asset in ASSETS.items():
            data = archive.read(NAME + '/' + member)
            if asset == 'craft.deflate':
                data = zlib.compress(data, 6)
            (target / asset).write_bytes(data)
        credits = ['PdfCraft ' + VERSION + ' · ' + URL]
        for key in sorted(archive.namelist()):
            rel = key.removeprefix(NAME + '/')
            if (rel in ['NOTICE','LICENSE-APACHE','LICENSE-MIT','ATTRIBUTION.md'] or
                rel.startswith(('licenses/','models/'))) and not rel.endswith(('/','.onnx')):
                credits.extend([rel,archive.read(key).decode('utf-8',errors='replace')])
        (target/'craft-notices.txt').write_text('\n\n'.join(credits),encoding='utf8')
    print('\n'.join(ASSETS.values()))

if __name__ == '__main__':
    package()
