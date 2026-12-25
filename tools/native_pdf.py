"""Optional offline native PDF tools. Download only on an explicit 'fetch'.

The command line is separate from the editor. A PDF or web page cannot start it.
Only a checked upstream archive supplies an executable. No PATH lookup, shell,
port, document upload or background service is needed.
"""
import argparse
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

VERSION = "0.23.2"
BASE = f"https://github.com/storytold/pdfcraft/releases/download/v{VERSION}/"
WIN = f"pdfcraft-{VERSION}-windows-x64-portable.zip"
MAC = f"pdfcraft-cli-{VERSION}-macos-universal.zip"
DMG = f"pdfcraft-{VERSION}-macos-universal.dmg"
DIGESTS = {
    WIN: "8ff837be2c27953da6e22eea943915e491352eb0c7e70440850d88712ab17f4d",
    MAC: "f071830bfe1db6511787296131abba08a6ba450a1871da2c10fe7b6377141bf4",
    DMG: "26aefff5acf556411ba715586a4e299290466a6e45c9950c98b2806b977ac564",
}


def verify(file, name):
    if hashlib.file_digest(file, "sha256").hexdigest() != DIGESTS[name]:
        raise ValueError(f"Integrity check failed for {name}. No program was started.")
    file.seek(0)


def fetch(folder, name):
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    out = folder / name
    if not out.exists():
        # Verify before publishing and never overwrite another download.
        with tempfile.TemporaryDirectory(dir=folder) as temp:
            stage = Path(temp) / "package"
            with urllib.request.urlopen(BASE + name, timeout=120) as response, stage.open("xb") as dest:
                while block := response.read(1024 * 1024):
                    if dest.tell() + len(block) > 225_000_000:
                        raise ValueError("Unexpected package size")
                    dest.write(block)
            with stage.open("rb") as file:
                verify(file, name)
            if sys.platform == "win32":
                stage.rename(out)
            else:
                out.hardlink_to(stage)
    with out.open("rb") as file:
        verify(file, name)
    print("Verified", out)


def execute(folder, name, program, args):
    # Extract a fresh copy from the same checked file handle on every invocation.
    # OCR models and notices remain alongside the original executable.
    with (folder / name).open("rb") as file, tempfile.TemporaryDirectory() as temp:
        verify(file, name)
        with zipfile.ZipFile(file) as archive:
            for entry in archive.infolist():
                path = (Path(temp) / entry.filename).resolve()
                if not path.is_relative_to(Path(temp).resolve()) or "\\" in entry.filename:
                    raise ValueError("Unexpected package path")
                if entry.is_dir():
                    continue
                path.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as src, path.open("xb") as dest:
                    shutil.copyfileobj(src, dest)
        exe = Path(temp) / name[:-4] / program
        if sys.platform != "win32":
            exe.chmod(0o700)
        return subprocess.run([str(exe), *args], shell=False).returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path.home() / ".folio-pdf-tools")
    actions = parser.add_subparsers(dest="action", required=True)
    get = actions.add_parser("fetch", help="Download and verify a native package without starting it")
    get.add_argument("--desktop", action="store_true", help="On Mac, get the separate desktop disk image")
    gui = actions.add_parser("open", help="Open saved local PDFs in the native companion")
    gui.add_argument("pdf", type=Path, nargs="+")
    gui.add_argument("--two-paged", action="store_true")
    cli = actions.add_parser("cli", add_help=False, help="Pass explicit arguments to the offline PdfCraft command line")
    cli.add_argument("args", nargs=argparse.REMAINDER)
    # Everything after 'cli' belongs to the companion, including --help.
    argv = sys.argv[1:]
    start = 2 if argv[:1] == ["--cache"] else int(bool(argv and argv[0].startswith("--cache=")))
    if argv[start:start + 1] == ["cli"]:
        argv.insert(start + 1, "--")
    opts = parser.parse_args(argv)
    if sys.platform not in ("win32", "darwin"):
        parser.error("This companion supports Windows x64 and Mac. See the guide for other platforms.")
    name = WIN if sys.platform == "win32" else MAC
    if opts.action == "fetch":
        fetch(opts.cache, DMG if name == MAC and opts.desktop else name)
        return 0
    if opts.action == "open":
        files = [f.resolve(strict=True) for f in opts.pdf]
        if not all(f.is_file() and f.suffix.lower() == ".pdf" for f in files):
            parser.error("Choose saved PDF files only")
        argv = (["--two-paged"] if opts.two_paged else []) + [str(f) for f in files]
        if name == MAC:
            # Let Launch Services and Gatekeeper handle the installed application.
            app = Path("/Applications/PdfCraft.app")
            if not app.is_dir():
                parser.error("Use fetch --desktop, then install PdfCraft.app in Applications.")
            return subprocess.run(["/usr/bin/open", "-n", "-a", str(app), "--args", *argv]).returncode
        return execute(opts.cache, name, "pdfcraft.exe", argv)
    return execute(opts.cache, name, "pdfcraft-cli.exe" if name == WIN else "pdfcraft-cli",
                   opts.args[1:] or ["--help"])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        sys.exit(f"Native PDF tools: {error}. Run fetch to prepare the verified package.")
