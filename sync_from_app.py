"""Synchronisiert die gemeinsame Markdown-Engine und Offline-Assets aus der Desktop-App.

Verwendung:
    python sync_from_app.py            # Synchronisiert Assets & Engine
    python sync_from_app.py --install  # Synchronisiert, baut .vsix neu und aktualisiert Antigravity
"""

from __future__ import annotations

import argparse
import shutil
import zipfile
from pathlib import Path

import package_vsix

DEFAULT_APP_DIR = Path(r"C:\Users\lauri\Documents\Projekte\Markdown")
EXT_INSTALL_DIR = Path.home() / ".antigravity-ide" / "extensions" / "local.markdown-reader-preview-1.0.0"


def sync_assets(app_dir: Path, ext_dir: Path) -> list[str]:
    if not app_dir.is_dir():
        raise FileNotFoundError(f"Quell-Ordner nicht gefunden: {app_dir}")

    mappings = [
        (app_dir / "web" / "js" / "markdown-renderer.js", ext_dir / "media" / "js" / "markdown-renderer.js"),
        (app_dir / "web" / "vendor" / "mermaid.min.js", ext_dir / "media" / "vendor" / "mermaid.min.js"),
        (app_dir / "web" / "assets" / "app-icon.png", ext_dir / "media" / "assets" / "app-icon.png"),
        (app_dir / "Beispiel.md", ext_dir / "Beispiel.md"),
    ]

    updated: list[str] = []
    for src, dst in mappings:
        if not src.is_file():
            raise FileNotFoundError(f"Fehlende Quelldatei: {src}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        updated.append(dst.relative_to(ext_dir).as_posix())

    katex_src = app_dir / "web" / "vendor" / "katex"
    katex_dst = ext_dir / "media" / "vendor" / "katex"
    if not katex_src.is_dir():
        raise FileNotFoundError(f"Fehlender KaTeX-Ordner: {katex_src}")
    if katex_dst.exists():
        shutil.rmtree(katex_dst)
    shutil.copytree(katex_src, katex_dst)
    updated.append("media/vendor/katex/**")

    return updated


def install_vsix(vsix_path: Path, install_dir: Path) -> int:
    install_dir.mkdir(parents=True, exist_ok=True)
    count = 0
    with zipfile.ZipFile(vsix_path, "r") as zf:
        for info in zf.infolist():
            if not info.filename.startswith("extension/") or info.is_dir():
                continue
            rel = info.filename[len("extension/"):]
            dest = install_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(zf.read(info.filename))
            count += 1
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync shared Markdown engine & assets from desktop app.")
    parser.add_argument("--app-dir", type=Path, default=DEFAULT_APP_DIR, help="Pfad zur Markdown Desktop-App")
    parser.add_argument("--install", action="store_true", help="VSIX neu bauen und lokal in Antigravity installieren")
    args = parser.parse_args()

    ext_dir = Path(__file__).resolve().parent
    updated = sync_assets(args.app_dir, ext_dir)
    print("Synchronisiert:", ", ".join(updated))

    if args.install:
        package_vsix.main()
        vsix_files = sorted(ext_dir.glob("*.vsix"))
        if vsix_files:
            count = install_vsix(vsix_files[-1], EXT_INSTALL_DIR)
            print(f"Lokal installiert ({count} Dateien) nach: {EXT_INSTALL_DIR}")


if __name__ == "__main__":
    main()
