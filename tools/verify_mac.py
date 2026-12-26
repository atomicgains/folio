"""Offline integrity checks for the two single-architecture ZIPs.
Identity, notarization and Gatekeeper are separate macOS release checks.
Run without -O. Every assertion is a release gate."""
import hashlib
import json
from pathlib import Path
import plistlib
import stat
import struct
import sys
import zipfile


def u32(data, offset):
    return struct.unpack_from(">I", data, offset)[0]


def check_macho(data, cpu, resources=None, info=None):
    """Check the embedded ad hoc SHA-256 code directory against all pages."""
    magic, machine = struct.unpack_from("<II", data)
    assert magic == 0xfeedfacf and machine == cpu
    offset = 32
    sig = None
    for _ in range(struct.unpack_from("<I", data, 16)[0]):
        kind, size = struct.unpack_from("<II", data, offset)
        if kind == 0x1d:
            sig, _ = struct.unpack_from("<II", data, offset + 8)
        offset += size
    assert sig and u32(data, sig) == 0xfade0cc0
    directory = None
    for i in range(u32(data, sig+8)):
        slot, start = struct.unpack_from(">II", data, sig+12+8*i)
        if slot == 0:
            start += sig
            directory = data[start:start+u32(data, start+4)]
    assert directory and u32(directory, 0) == 0xfade0c02
    table, _, special, count, limit = struct.unpack_from(">5I", directory, 16)
    size, alg, _, exponent = struct.unpack_from("4B", directory, 36)
    assert size == 32 and alg == 2 and limit == sig
    block = 1 << exponent
    assert count == (limit+block-1)//block
    for idx in range(count):
        chunk = memoryview(data)[idx*block:min(limit,(idx+1)*block)]
        at = table+size*idx
        assert directory[at:at+size] == hashlib.sha256(chunk).digest()
    for slot, content in [(1, info), (3, resources)]:
        if content is not None:
            at = table-slot*size
            assert special >= slot and directory[at:at+size] == hashlib.sha256(content).digest()
    return hashlib.sha256(directory).digest()[:20]


def verify_archive(data, metadata):
    """Validate the ASAR header, entry contents and the packaged entry points."""
    length = struct.unpack_from("<I", data, 12)[0]
    base = 8 + struct.unpack_from("<I", data, 4)[0]
    header = data[16:16+length]
    assert hashlib.sha256(header).hexdigest() == metadata["Resources/app.asar"]["hash"]
    items = json.loads(header)["files"]
    assert set(items) == {"assets","main.cjs","preload.cjs","package.json"}
    assert {"index.html","main.js","pitch.pptx","slides.pptx","embedpdf.wasm","word.css","deck.css"} <= set(items["assets"]["files"])
    for f in [*items["assets"]["files"].values(), *[items[n] for n in items if n != "assets"]]:
        at = base + int(f["offset"])
        content = data[at:at+f["size"]]
        assert hashlib.sha256(content).hexdigest() == f["integrity"]["hash"]
        assert b"DECK REOPEN OK" not in content and b"PDFTEST Starting" not in content


def verify(file):
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    cpu = 0x0100000c if "apple silicon" in Path(file).name.lower().replace("-", " ") else 0x01000007
    with zipfile.ZipFile(file) as z:
        assert z.testzip() is None
        root = "Folio.app/Contents/"
        names = z.namelist()
        assert len(names) == len(set(names)) and all(n.startswith(root) for n in names)
        meta = plistlib.loads(z.read(root+"Info.plist"))
        assert meta["CFBundleExecutable"] == "Folio" and meta["CFBundleShortVersionString"] == "3.6.0"
        assert {t["CFBundleTypeExtensions"][0] for t in meta["CFBundleDocumentTypes"]} == {"pptx","pdf","docx"}
        verify_archive(z.read(root+"Resources/app.asar"), meta["ElectronAsarIntegrity"])
        symlinks = [f for f in z.infolist() if stat.S_ISLNK(f.external_attr >> 16)]
        assert len(symlinks) >= 14
        for link in symlinks:
            value = z.read(link).decode()
            assert value == "A" or value.startswith("Versions/Current/")
            dest = link.filename.rsplit("/",1)[0]+"/"+value.replace("Versions/Current/","Versions/A/")
            assert any(n == dest or n.startswith(dest+"/") for n in names)
        codes = {}
        seals = [n for n in names if n.endswith("/_CodeSignature/CodeResources")]
        assert len(seals) == 9
        for seal in sorted(seals, key=len, reverse=True):
            prefix = seal.removesuffix("_CodeSignature/CodeResources")
            fw = prefix.endswith("/Versions/A/")
            info = z.read(prefix+("Resources/" if fw else "")+"Info.plist")
            main = prefix+("" if fw else "MacOS/")+plistlib.loads(info)["CFBundleExecutable"]
            assert (z.getinfo(main).external_attr >> 16) & 0o111
            raw = z.read(seal)
            binary = z.read(main)
            codes[prefix.removesuffix("Versions/A/").removesuffix("Contents/").rstrip("/")] = check_macho(binary,cpu,raw,info)
            if main.endswith("/Electron Framework"):
                marker = b"dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX"
                start = binary.index(marker)+len(marker)
                flags = binary[start+2:start+11]
                assert all(flags[i]==48 for i in [0,2,3,7]) and flags[4:6]==b"11"
            del binary
            for rel, item in plistlib.loads(raw)["files2"].items():
                name = prefix+rel
                if "hash2" in item:
                    assert hashlib.sha256(z.read(name)).digest() == item["hash2"], name
                elif "cdhash" in item:
                    digest = codes.get(name)
                    if not digest:
                        digest = check_macho(z.read(name),cpu)
                    assert digest == item["cdhash"], name
        print("Verified",Path(file).name,"including",len(seals),"code bundles and",len(symlinks),"framework links")


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        verify(filename)
