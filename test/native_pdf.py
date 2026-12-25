"""Exercise the optional launcher without touching installed apps or personal files."""
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

tool = [sys.executable, "tools/native_pdf.py", "--cache"]
with TemporaryDirectory() as folder:
    cache = os.environ.get("FOLIO_TEST_NATIVE_CACHE", folder)
    subprocess.run([*tool, cache, "fetch"], check=True, timeout=240)
    args = ["cli", "text", "build/Layered sample.pdf", "--page", "2"]
    result = subprocess.run([*tool, cache, *args], check=True, capture_output=True, timeout=60)
    assert b"Schedule" in result.stdout and b"Welcome to" not in result.stdout
    with TemporaryDirectory() as bad:
        name, = Path(cache).glob("pdfcraft*0.23.2*windows-x64-portable.zip" if sys.platform == "win32"
                                 else "pdfcraft-cli*0.23.2*macos-universal.zip")
        (Path(bad) / name.name).write_bytes(b"corrupt test archive")
        failed = subprocess.run([*tool, bad, *args], capture_output=True, timeout=15)
        assert failed.returncode != 0 and b"Integrity check failed" in failed.stderr
print("PASS native page extraction and altered package refusal")
