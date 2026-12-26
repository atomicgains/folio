"""Build a Finder-ready app from a verified Electron ZIP. Preserve Unix modes and
framework links even if the build machine cannot create macOS symbolic links.
Native builds use codesign. Cross builds use the open-source rcodesign tool."""
from pathlib import Path
import argparse, hashlib, os, plistlib, shutil, stat, subprocess, sys, tempfile, urllib.request, zipfile

VERSION = "45.8.2"
HASH = {
    "arm64": "4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e",
    "x64": "5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f",
}
ID = "org.foliowriter.desktop"
TYPES = [
    ("docx", "Word document", "org.openxmlformats.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ("pptx", "PowerPoint presentation", "org.openxmlformats.presentationml.presentation", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    ("pdf", "PDF document", "com.adobe.pdf", "application/pdf"),
]


def info(raw):
    p = plistlib.loads(raw)
    for key in list(p):
        if key.endswith("UsageDescription") or key in ("ElectronAsarIntegrity", "NSAppTransportSecurity"):
            del p[key]
    p.update(CFBundleDisplayName="Folio", CFBundleName="Folio", CFBundleExecutable="Folio",
             CFBundleIdentifier=ID, CFBundleIconFile="Folio.icns", CFBundleShortVersionString="3.6.0",
             CFBundleVersion="3.6.0", LSApplicationCategoryType="public.app-category.productivity",
             CFBundleDocumentTypes=[dict(CFBundleTypeName=name, CFBundleTypeRole="Editor", LSHandlerRank="Alternate",
              LSItemContentTypes=[uti], CFBundleTypeExtensions=[ext], CFBundleTypeMIMETypes=[mime])
              for ext, name, uti, mime in TYPES])
    return plistlib.dumps(p)


def stage(runtime, root):
    app = root / "Folio.app"
    resources = app / "Contents/Resources"
    resources.mkdir(parents=True)
    modes, links = {}, {}
    with zipfile.ZipFile(runtime) as z:
        for f in z.infolist():
            if f.is_dir():
                continue
            if f.filename in ("LICENSE", "LICENSES.chromium.html"):
                (resources / ("Electron-" + f.filename)).write_bytes(z.read(f))
                continue
            if not f.filename.startswith("Electron.app/"):
                continue
            rel = f.filename.split("/", 1)[1]
            if rel in ("Contents/Resources/default_app.asar", "Contents/Resources/electron.icns"):
                continue
            if rel == "Contents/MacOS/Electron":
                rel = "Contents/MacOS/Folio"
            rel = rel.replace("Electron Helper", "Folio Helper")
            dest = app / rel
            assert dest.resolve().is_relative_to(app.resolve())
            dest.parent.mkdir(exist_ok=True, parents=True)
            mode = f.external_attr >> 16
            if stat.S_ISLNK(mode):
                links[rel] = z.read(f)
                continue
            if rel == "Contents/Info.plist":
                dest.write_bytes(info(z.read(f)))
            elif rel.endswith(".app/Contents/Info.plist"):
                helper = plistlib.loads(z.read(f))
                name = dest.parents[1].stem
                helper.update(CFBundleName=name, CFBundleDisplayName=name, CFBundleExecutable=name,
                              CFBundleIdentifier=ID+".helper"+name.removeprefix("Folio Helper").strip(" ()").lower(),
                              CFBundleShortVersionString="3.6.0", CFBundleVersion="3.6.0")
                dest.write_bytes(plistlib.dumps(helper))
            else:
                with z.open(f) as src, dest.open("wb") as out:
                    shutil.copyfileobj(src, out, 1024*1024)
            modes[rel] = 0o755 if mode & 0o111 else 0o644
            dest.chmod(modes[rel])
    if {p.name for p in Path("build/MacApp").iterdir()} != {"package.json","preload.cjs","main.cjs","assets"}:
        raise ValueError("Unexpected MacApp files. Start with a clean build folder.")
    asar_hash = subprocess.check_output(["node","tools/seal.mjs", str(app)],text=True).strip()
    assert len(asar_hash) == 64
    info_path = app/"Contents/Info.plist"
    bundle = plistlib.loads(info_path.read_bytes())
    bundle["ElectronAsarIntegrity"] = {"Resources/app.asar": {"algorithm":"SHA256","hash":asar_hash}}
    info_path.write_bytes(plistlib.dumps(bundle))
    shutil.copyfile("build/Folio.icns", resources/"Folio.icns")
    return app, modes, links


def pack(arch, cache, signer, output):
    name = f"electron-v{VERSION}-darwin-{arch}.zip"
    runtime = cache / name
    if not runtime.exists():
        cache.mkdir(exist_ok=True, parents=True)
        urllib.request.urlretrieve(f"https://github.com/electron/electron/releases/download/v{VERSION}/{name}", runtime)
    with runtime.open("rb") as src:
        assert hashlib.file_digest(src, "sha256").hexdigest() == HASH[arch], "Unexpected runtime"
    with tempfile.TemporaryDirectory(dir="build") as tmp:
        app, modes, links = stage(runtime, Path(tmp))
        if sys.platform == "darwin":
            for rel, data in links.items():
                os.symlink(data.decode(), app / rel)
            subprocess.run(["codesign", "--force", "--deep", "--sign", "-", str(app)], check=True)
            subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
        else:
            if not signer:
                raise SystemExit("Cross builds require --signer pointing to rcodesign.")
            # rcodesign on Windows cannot follow the framework aliases. A versioned
            # framework seals paths relative to Versions/A. Temporarily present that
            # folder as the framework root and restore the original layout for ZIP.
            frameworks = list((app/"Contents/Frameworks").glob("*.framework"))
            for f in frameworks:
                for item in (f/"Versions/A").iterdir():
                    item.rename(f/item.name)
                (f/"Versions/A").rmdir()
                (f/"Versions").rmdir()
            subprocess.run([signer, "sign", str(app)], check=True)
            for f in frameworks:
                items = list(f.iterdir())
                (f/"Versions/A").mkdir(parents=True)
                for item in items:
                    item.rename(f/"Versions/A"/item.name)
            # An ad hoc build has no CMS certificate. Verify its CodeDirectory
            # and file hashes directly rather than expecting a Developer ID.
            assert (app/"Contents/_CodeSignature/CodeResources").is_file()

        output.mkdir(parents=True, exist_ok=True)
        kind = "Apple silicon" if arch == "arm64" else "Intel"
        target = output / ("Folio 3.6 - Mac "+kind+".zip")
        with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for file in sorted(app.rglob("*")):
                if file.is_symlink() or not file.is_file():
                    continue
                rel = file.relative_to(app).as_posix()
                meta = zipfile.ZipInfo("Folio.app/"+rel)
                meta.create_system = 3
                meta.external_attr = (stat.S_IFREG | modes.get(rel, 0o644)) << 16
                meta.compress_type = zipfile.ZIP_DEFLATED
                with file.open("rb") as src, z.open(meta, "w") as out:
                    shutil.copyfileobj(src, out, 1024*1024)
            for rel, data in links.items():
                meta = zipfile.ZipInfo("Folio.app/"+rel)
                meta.create_system = 3
                meta.external_attr = (stat.S_IFLNK | 0o777) << 16
                z.writestr(meta, data)
        from verify_mac import verify
        verify(target)
        print("Created", target, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--arch", choices=["arm64","x64","both"], default="both")
    parser.add_argument("--cache", type=Path, default=Path("build/runtime"))
    parser.add_argument("--output", type=Path, default=Path("build/release"))
    parser.add_argument("--signer")
    args = parser.parse_args()
    for cpu in HASH if args.arch == "both" else [args.arch]:
        pack(cpu, args.cache, args.signer, args.output)
