"""Assemble the competition Docker delivery without copying local configuration."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]
NAME = "ujs-transfer-guide-docker-20261023"
SELECTION = [
    "Dockerfile", "compose.yaml", ".dockerignore", ".gitignore", ".env.example",
    "README.md", "主题赛要求.md", "docs/packaging-preparation.md", "docs/docker-delivery.md",
    "pyfa_json", "web/package.json", "web/server.mjs", "web/README.md",
    "web/.env.example", "web/.gitignore", "web/src", "web/internal", "web/scripts",
    "web/tests", "web/public", "scripts/package_docker.py",
]
FORBIDDEN_DIRS = {".git", ".openai", ".workbuddy", "node_modules", "dist", "test-results", "__pycache__"}
FORBIDDEN_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".jks", ".log", ".pyc"}


def allowed(relative):
    return not (
        any(part in FORBIDDEN_DIRS for part in relative.parts)
        or (relative.name.startswith(".env") and relative.name != ".env.example")
        or relative.suffix.lower() in FORBIDDEN_SUFFIXES
    )


def checked_files(directory):
    for file in sorted(directory.rglob("*")):
        if file.is_symlink():
            raise RuntimeError(f"Do not package symlinks: {file.relative_to(directory)}")
        if file.is_file():
            relative = file.relative_to(directory)
            if not allowed(relative):
                raise RuntimeError(f"Unexpected private/development file: {relative}")
            yield file


def digest(file):
    value = hashlib.sha256()
    with file.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(chunk)
    return value.hexdigest()


def stage(destination):
    destination = destination.resolve()
    if not destination.is_relative_to(ROOT / "tmp"):
        raise RuntimeError("Staging directory must stay within workspace tmp/")
    destination.mkdir(parents=True, exist_ok=False)
    count = 0
    for selection in SELECTION:
        origin = ROOT / selection
        if not origin.exists():
            raise RuntimeError(f"Missing required source: {selection}")
        files = list(checked_files(origin)) if origin.is_dir() else [origin]
        for file in files:
            if file.is_symlink() or not allowed(file.relative_to(ROOT)):
                raise RuntimeError(f"Unsafe source selection: {file.relative_to(ROOT)}")
            target = destination / file.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(file, target)
            count += 1
    (destination / "image").mkdir()
    (destination / "verification").mkdir()
    print(json.dumps({"stage": str(destination), "files": count}, ensure_ascii=False))


def archive(source):
    source = source.resolve()
    if not source.is_relative_to(ROOT / "tmp"):
        raise RuntimeError("Archive source must stay within workspace tmp/")
    image = source / "image/ujs-transfer-guide-20261023-linux-amd64.tar.gz"
    verification = source / "verification/docker-verification.json"
    if not image.is_file() or not verification.is_file():
        raise RuntimeError("Build/export the image and write verification results before archiving")
    report = json.loads(verification.read_text(encoding="utf-8"))
    if report.get("containerVerified") is not True:
        raise RuntimeError("Container verification must pass before final delivery")
    for extra in ["release-manifest.json", "SHA256SUMS"]:
        if (source / extra).exists():
            raise RuntimeError("Finalize a fresh staging directory only")
    files = list(checked_files(source))
    manifest = {
        "name": NAME, "date": "2026-10-23", "image": "ujs-transfer-guide:20261023",
        "platform": "linux/amd64", "files": [
            {"path": file.relative_to(source).as_posix(), "bytes": file.stat().st_size, "sha256": digest(file)}
            for file in files
        ],
    }
    (source / "release-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    checksummed = [image, verification, source / "release-manifest.json"]
    (source / "SHA256SUMS").write_text("".join(f"{digest(file)}  {file.relative_to(source).as_posix()}\n" for file in checksummed), encoding="utf-8")
    files = list(checked_files(source))
    output = ROOT / "outputs/docker"
    output.mkdir(parents=True, exist_ok=True)
    target = output / (NAME + ".zip")
    with zipfile.ZipFile(target, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as package:
        for file in files:
            package.write(file, "ujs-transfer-guide/" + file.relative_to(source).as_posix(),
                          compress_type=zipfile.ZIP_STORED if file.suffix == ".gz" else zipfile.ZIP_DEFLATED)
    with zipfile.ZipFile(target) as package:
        if package.testzip() is not None:
            raise RuntimeError("ZIP integrity check failed")
        if len(package.infolist()) != len(files):
            raise RuntimeError("ZIP manifest count mismatch")
        for entry in package.infolist():
            if not allowed(Path(entry.filename)):
                raise RuntimeError(f"Private file in ZIP: {entry.filename}")
    checksum = digest(target)
    (output / (target.name + ".sha256")).write_text(f"{checksum}  {target.name}\n", encoding="utf-8")
    print(json.dumps({"archive": str(target), "files": len(files), "bytes": target.stat().st_size, "sha256": checksum}, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["stage", "archive"])
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    (stage if args.mode == "stage" else archive)(args.directory)
