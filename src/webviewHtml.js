"use strict";

const crypto = require("crypto");
const vscode = require("vscode");

function getNonce() {
  return crypto.randomBytes(16).toString("base64");
}

function getWebviewHtml(webview, extensionUri, initialTheme, initialConfig) {
  const nonce = getNonce();
  const cfg = initialConfig || {};
  const isWide = cfg.wideMode !== undefined ? Boolean(cfg.wideMode) : true;
  const isHeaderHidden = Boolean(cfg.hideHeader);
  const isTocOpen = Boolean(cfg.showToc);
  const isScrollSync = cfg.scrollSync !== false;
  const fontSize = Math.max(10, Math.min(28, Number(cfg.fontSize) || 14));

  const iconUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "assets", "app-icon.png")
  );
  const katexCssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "vendor", "katex", "katex.min.css")
  );
  const previewCssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "css", "preview.css")
  );
  const katexJsUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "vendor", "katex", "katex.min.js")
  );
  const mermaidJsUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "vendor", "mermaid.min.js")
  );
  const rendererJsUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "js", "markdown-renderer.js")
  );
  const previewJsUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, "media", "js", "preview.js")
  );

  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} https: http: data: blob:`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `font-src ${webview.cspSource} data:`,
    `script-src ${webview.cspSource} 'nonce-${nonce}'`
  ].join("; ");

  const safeTheme = initialTheme === "dark" ? "dark" : "light";

  return `<!DOCTYPE html>
<html lang="de" data-theme="${safeTheme}">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Markdown Reader Preview</title>
  <link rel="stylesheet" href="${katexCssUri}">
  <link rel="stylesheet" href="${previewCssUri}">
</head>
<body style="--preview-font-size: ${fontSize}px;">
  <div class="app-shell">
    <header id="appHeader" class="app-header"${isHeaderHidden ? " hidden" : ""}>
      <div class="header-left">
        <button id="toggleTocBtn" class="icon-btn" type="button" title="Gliederung ein-/ausblenden (Alt+S)" aria-label="Gliederung umschalten" aria-expanded="false">☰</button>
        <div class="brand">
          <img class="brand-icon" src="${iconUri}" alt="" width="20" height="20">
          <span class="brand-name">Markdown Reader</span>
        </div>
      </div>

      <div class="header-center" title="Aktuelles Dokument">
        <span class="doc-badge-icon">📑</span>
        <span id="docTitle" class="doc-title-text">Markdown</span>
        <span id="docFolder" class="doc-folder-text"></span>
      </div>

      <div class="header-right">
        <button id="editSourceTopBtn" class="btn btn-sm" type="button" title="Datei im Texteditor öffnen">✏️ Editor</button>
        <button id="lockBtn" class="icon-btn" type="button" title="Vorschau an Dokument anheften / lösen" aria-label="Vorschau anheften">🔓</button>
        <button id="searchToggleBtn" class="icon-btn" type="button" title="Im Dokument suchen (Strg+F)" aria-label="Im Dokument suchen">🔍</button>

        <div class="dropdown-wrap">
          <button id="moreMenuBtn" class="btn btn-sm" type="button" aria-haspopup="true" aria-expanded="false">Export ▾</button>
          <div id="moreMenu" class="dropdown-menu" hidden>
            <button id="exportHtmlBtn" class="dropdown-item" type="button">HTML exportieren…</button>
            <button id="printDocBtn" class="dropdown-item" type="button">Drucken / Als PDF…</button>
            <div class="dropdown-sep"></div>
            <button id="openSourceBtn" class="dropdown-item" type="button">Quelltext im Editor öffnen</button>
          </div>
        </div>

        <button id="themeToggleBtn" class="icon-btn" type="button" title="Farbschema wechseln (Hell / Dunkel)" aria-label="Farbschema wechseln">🌙</button>
      </div>
    </header>

    <div id="searchBar" class="search-bar" hidden>
      <div class="search-bar-inner">
        <span class="search-label">Suche:</span>
        <input id="docSearchInput" class="search-bar-input" type="search" placeholder="Suchbegriff eingeben…" autocomplete="off">
        <span id="searchMatchCount" class="search-count">0 / 0</span>
        <button id="searchPrevBtn" class="btn btn-sm" type="button" title="Vorheriger Treffer (Umschalt+Enter)">↑</button>
        <button id="searchNextBtn" class="btn btn-sm" type="button" title="Nächster Treffer (Enter)">↓</button>
        <button id="searchCloseBtn" class="icon-btn" type="button" title="Schließen (Esc)" aria-label="Suche schließen">✕</button>
      </div>
    </div>

    <div class="workspace">
      <aside id="tocSidebar" class="sidebar${isTocOpen ? "" : " is-collapsed"}" aria-label="Gliederung">
        <div class="sidebar-header">
          <span>Gliederung</span>
        </div>
        <div id="tocList" class="toc-list"></div>
      </aside>

      <div id="tocResizer" class="resizer-v" title="Gliederung skalieren"${isTocOpen ? "" : " hidden"}></div>

      <main class="preview-pane" aria-label="Markdown-Vorschau">
        <div id="previewScroll" class="preview-scroll${isWide ? " is-wide" : ""}">
          <div id="viewerContent" class="viewer-content"></div>
        </div>
      </main>
    </div>

    <footer class="status-bar">
      <div class="status-left">
        <span class="status-pill">Vorschau</span>
        <span id="statusCounts" class="status-item">0 Wörter · 0 Zeichen</span>
      </div>
      <div class="status-right">
        <label class="status-toggle" title="Dokumentenränder auf volle Breite erweitern (ideal für breite Tabellen)">
          <input id="wideModeCheck" type="checkbox"${isWide ? " checked" : ""}>
          <span>Wide-Mode</span>
        </label>
        <label class="status-toggle" title="Obere Header-Menüleiste ein- oder ausblenden">
          <input id="hideHeaderCheck" type="checkbox"${isHeaderHidden ? " checked" : ""}>
          <span>Hide-Header</span>
        </label>
        <label class="status-toggle" title="Scrollposition zwischen Editor und Vorschau synchronisieren">
          <input id="scrollSyncCheck" type="checkbox"${isScrollSync ? " checked" : ""}>
          <span>Scroll-Sync</span>
        </label>
        <div class="font-control" title="Schriftgröße anpassen">
          <button id="fontDecBtn" class="btn-mini" type="button" aria-label="Schrift verkleinern">A-</button>
          <span id="fontSizeLabel" class="font-size-label">${fontSize}px</span>
          <button id="fontIncBtn" class="btn-mini" type="button" aria-label="Schrift vergrößern">A+</button>
        </div>
      </div>
    </footer>
  </div>

  <div id="toastEl" class="app-toast" hidden></div>

  <script nonce="${nonce}" src="${katexJsUri}"></script>
  <script nonce="${nonce}" src="${mermaidJsUri}"></script>
  <script nonce="${nonce}" src="${rendererJsUri}"></script>
  <script nonce="${nonce}" src="${previewJsUri}"></script>
</body>
</html>`;
}

module.exports = {
  getWebviewHtml
};
