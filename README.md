# Markdown Reader Preview (Antigravity / VS Code Extension)

Eine **100 % offline-fähige Preview-Viewer-Extension** für Antigravity und VS Code – portiert aus dem Desktop-Reader [markdown-renderer.js](media/js/markdown-renderer.js), fokussiert rein auf die Vorschau (ohne eigenen Texteditor oder Datei-Explorer).

## Funktionen

- **100 % offline**: Gebündelte Assets für **Mermaid v11** ([mermaid.min.js](media/vendor/mermaid.min.js)) und **KaTeX v0.16.11** ([katex.min.js](media/vendor/katex/katex.min.js), [katex.min.css](media/vendor/katex/katex.min.css) + 20 `.woff2`-Schriftarten).
- **Vollständige Markdown-Engine**:
  - Überschriften `h1`–`h6` mit Slug-Ankern und ein-/ausblendbarer **Gliederungs-Sidebar (TOC)** (`Alt+S`)
  - Fenced Codeblöcke (3+ Backticks) mit Sprach-Badge und **Kopieren**-Button
  - **Mermaid-Diagramme** mit automatischem Light/Dark-Theme-Wechsel & Render-Cache
  - **KaTeX-Mathematik**: Display (`$$...$$`, `\[...\]`) und Inline (`$...$`, `\(...\)`)
  - Alle 5 **GitHub-Alerts** (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`) sowie rekursive Blockquotes
  - GFM-Tabellen mit Spaltenausrichtung, verschachtelte Listen und **interaktive Checklisten** (`- [ ]` ↔ `- [x]` schreibt direkt ins Markdown-Dokument zurück)
  - Inline-Formatierungen: `***fett & kursiv***`, `**fett**`, `__fett__`, `*kursiv*`, `~~durchgestrichen~~`, `==hervorgehoben==`, `\$`
  - Lokale & relative Bildpfade sowie verknüpfte lokale `.md`-Dokumente
- **Produktiv-Features im Preview**:
  - **Volltextsuche** in der Vorschau (`Strg+F`, `Enter` / `Umschalt+Enter`, `Esc`)
  - **Bidirektionaler Scroll-Sync** zwischen Editor und Vorschau (abschaltbar)
  - **Doppelklick** auf einen Absatz oder Klick in der Gliederung springt zur passenden Zeile im Quelltext
  - **Wide-Mode**, **Schriftgröße** (`A-` / `A+`), **Hell/Dunkel-Theme** (`auto`, `light`, `dark`)
  - **Dokument anheften** (`📌`), damit die Vorschau beim Tab-Wechsel optional fixiert bleibt
  - **HTML-Export** (eigenständige HTML-Datei) und **Drucken / Als PDF**
  - **Standard-Viewer** für `.md`-Dateien (öffnet als Tab im aktuellen Fenster-Bereich; Quelltext jederzeit über *Export ▾ → Quelltext im Editor öffnen*)

## Befehle & Tastenkürzel

| Aktion | Befehl | Kürzel |
| :--- | :--- | :--- |
| Vorschau im aktiven Tab öffnen | `Markdown Reader: Vorschau öffnen` | `Strg+K V` / `Strg+Umschalt+V` |
| Vorschau zur Seite öffnen | `Markdown Reader: Vorschau zur Seite öffnen` | – |
| Vorschau anheften / lösen | `Markdown Reader: Vorschau an Dokument anheften / lösen` | – |
| In der Vorschau suchen | – | `Strg+F` (im Preview) |
| Gliederung ein-/ausblenden | – | `Alt+S` (im Preview) |

## Einstellungen

- `markdownReaderPreview.theme`: `auto` | `light` | `dark` (Standard: `auto`)
- `markdownReaderPreview.fontSize`: `10`–`28` px (Standard: `14`)
- `markdownReaderPreview.wideMode`: `true` | `false` (Standard: `true`)
- `markdownReaderPreview.scrollSync`: `true` | `false` (Standard: `true`)
- `markdownReaderPreview.showToc`: `true` | `false` (Standard: `false`)

## VSIX bauen & installieren

### `.vsix`-Paket erzeugen (ohne Node/npm)

```powershell
python package_vsix.py
```

Dadurch entsteht `markdown-reader-preview-1.0.0.vsix` im Projektverzeichnis.

### In Antigravity / VS Code installieren

1. Öffne in Antigravity die Extensions-Ansicht (`Strg+Umschalt+X`).
2. Klicke oben rechts auf das **…**-Menü → **Aus VSIX installieren…** (*Install from VSIX…*).
3. Wähle die erzeugte Datei `markdown-reader-preview-1.0.0.vsix` aus.
4. Öffne eine `.md`-Datei (z. B. [Beispiel.md](Beispiel.md)) und klicke oben rechts auf das Vorschau-Icon oder drücke `Strg+K V`.
