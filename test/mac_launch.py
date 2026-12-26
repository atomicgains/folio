"""Mac-only smoke test of the exact packaged release on the runner's native CPU."""
from pathlib import Path
import platform
import subprocess
import tempfile
import time

if platform.system() != "Darwin":
    raise SystemExit("Requires macOS")
kind = "Apple silicon" if platform.machine() == "arm64" else "Intel"
archive = Path("build/release") / f"Folio 3.6 - Mac {kind}.zip"
with tempfile.TemporaryDirectory() as directory:
    subprocess.run(["ditto","-x","-k",archive,directory],check=True)
    bundle = Path(directory)/"Folio.app"
    subprocess.run(["codesign","--verify","--deep","--strict",bundle],check=True)
    # Isolate this particular process and its test profile from normal app data.
    command = [bundle/"Contents/MacOS/Folio", "--user-data-dir="+str(Path(directory)/"profile")]
    process = subprocess.Popen(command)
    try:
        time.sleep(10)
        if process.poll() is not None:
            raise RuntimeError(f"Folio exited early with status {process.returncode}")
        print(f"PASS {kind} ({platform.machine()}) native Folio launch for 10 seconds")
    finally:
        if process.poll() is None:
            process.terminate()
            process.wait(timeout=12)
