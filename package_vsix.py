"""Zero-dependency VSIX packager for Markdown Reader Preview."""

from __future__ import annotations

import json
import os
import xml.sax.saxutils as xml_escape
import zipfile
from pathlib import Path

EXCLUDE_DIRS = {".git", "__pycache__", "node_modules", ".vscode"}
EXCLUDE_FILES = {"package_vsix.py", "sync_from_app.py", "Beispiel.md", ".gitignore", ".vscodeignore"}

MIME_TYPES = {
    ".json": "application/json",
    ".js": "application/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".md": "text/markdown",
    ".txt": "text/plain",
    ".vsixmanifest": "text/xml",
}


def collect_extension_files(root: Path) -> list[Path]:
    files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDE_DIRS)
        for name in sorted(filenames):
            if name in EXCLUDE_FILES or name.endswith(".vsix"):
                continue
            files.append(Path(dirpath) / name)
    return files


def build_content_types_xml(files: list[Path]) -> str:
    exts = {".vsixmanifest"}
    for f in files:
        if f.suffix:
            exts.add(f.suffix.lower())
    defaults = []
    for ext in sorted(exts):
        mime = MIME_TYPES.get(ext, "application/octet-stream")
        defaults.append(
            f'  <Default Extension="{xml_escape.escape(ext.lstrip("."))}" ContentType="{mime}" />'
        )
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
        + "\n".join(defaults)
        + "\n</Types>\n"
    )


def build_vsix_manifest(pkg: dict) -> str:
    name = xml_escape.escape(pkg["name"])
    publisher = xml_escape.escape(pkg.get("publisher", "local"))
    version = xml_escape.escape(pkg["version"])
    display_name = xml_escape.escape(pkg.get("displayName", pkg["name"]))
    description = xml_escape.escape(pkg.get("description", ""))
    icon = xml_escape.escape(pkg.get("icon", ""))
    categories = xml_escape.escape(",".join(pkg.get("categories", [])))
    tags = xml_escape.escape(",".join(pkg.get("keywords", [])))
    engine = xml_escape.escape(pkg.get("engines", {}).get("vscode", "^1.85.0"))

    icon_prop = f'\n      <Property Id="Microsoft.VisualStudio.Services.Icons.Default" Value="extension/{icon}" />' if icon else ""
    icon_asset = f'\n    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/{icon}" Addressable="true" />' if icon else ""

    return f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="{name}" Version="{version}" Publisher="{publisher}" />
    <DisplayName>{display_name}</DisplayName>
    <Description xml:space="preserve">{description}</Description>
    <Tags>{tags}</Tags>
    <Categories>{categories}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{engine}" />{icon_prop}
    </Properties>
    <Icon>extension/{icon}</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />{icon_asset}
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
  </Assets>
</PackageManifest>
"""


def main() -> None:
    root = Path(__file__).resolve().parent
    pkg = json.loads((root / "package.json").read_text(encoding="utf-8"))
    out_name = f"{pkg['name']}-{pkg['version']}.vsix"
    out_path = root / out_name

    files = collect_extension_files(root)
    content_types = build_content_types_xml(files)
    manifest = build_vsix_manifest(pkg)

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types.encode("utf-8"))
        zf.writestr("extension.vsixmanifest", manifest.encode("utf-8"))
        for file_path in files:
            rel = file_path.relative_to(root).as_posix()
            zf.write(file_path, f"extension/{rel}")

    print(f"Created {out_path.name} ({out_path.stat().st_size:,} bytes, {len(files)} extension files)")


if __name__ == "__main__":
    main()
