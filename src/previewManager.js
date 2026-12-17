"use strict";

const path = require("path");
const vscode = require("vscode");
const { getWebviewHtml } = require("./webviewHtml");

const CONFIG_SECTION = "markdownReaderPreview";
const MARKDOWN_EXTS = new Set([".md", ".markdown", ".mdown", ".mkd"]);

function isMarkdownDocument(doc) {
  if (!doc) return false;
  if (doc.languageId === "markdown") return true;
  const fsPath = doc.uri && (doc.uri.fsPath || doc.uri.path || "");
  return MARKDOWN_EXTS.has(path.extname(fsPath).toLowerCase());
}

const PREFS_KEY = "markdownReaderPreview.prefs";

function getPreviewConfig(context) {
  const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
  const stored = context && context.globalState ? context.globalState.get(PREFS_KEY, {}) : {};
  return {
    theme: stored.theme !== undefined ? stored.theme : cfg.get("theme", "auto"),
    fontSize: stored.fontSize !== undefined ? stored.fontSize : cfg.get("fontSize", 14),
    wideMode: stored.wideMode !== undefined ? stored.wideMode : cfg.get("wideMode", true),
    hideHeader: stored.hideHeader !== undefined ? stored.hideHeader : cfg.get("hideHeader", false),
    scrollSync: stored.scrollSync !== undefined ? stored.scrollSync : cfg.get("scrollSync", true),
    showToc: stored.showToc !== undefined ? stored.showToc : cfg.get("showToc", false)
  };
}

async function savePreviewPref(context, key, value) {
  if (context && context.globalState) {
    const current = context.globalState.get(PREFS_KEY, {});
    const next = Object.assign({}, current, { [key]: value });
    await context.globalState.update(PREFS_KEY, next);
  }
  try {
    const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
    await cfg.update(key, value, vscode.ConfigurationTarget.Global);
  } catch (_e) {}
}

function resolveTheme(configTheme) {
  if (configTheme === "light" || configTheme === "dark") {
    return configTheme;
  }
  const kind = vscode.window.activeColorTheme.kind;
  return (kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast)
    ? "dark"
    : "light";
}

function getLocalResourceRoots(extensionUri, documentUri) {
  const roots = [extensionUri];
  const seen = new Set([extensionUri.toString()]);

  function addUri(uri) {
    if (!uri) return;
    const key = uri.toString();
    if (!seen.has(key)) {
      seen.add(key);
      roots.push(uri);
    }
  }

  if (documentUri && documentUri.scheme !== "untitled") {
    const dirUri = vscode.Uri.joinPath(documentUri, "..");
    addUri(dirUri);
    const parentUri = vscode.Uri.joinPath(dirUri, "..");
    if (parentUri.toString() !== dirUri.toString()) {
      addUri(parentUri);
    }
  }

  for (const folder of vscode.workspace.workspaceFolders || []) {
    addUri(folder.uri);
  }

  return roots;
}

function buildUpdatePayload(webview, document, options) {
  const opts = options || {};
  const config = getPreviewConfig(opts.context);
  const theme = resolveTheme(config.theme);

  let fileName = "Unbenannt.md";
  let folderLabel = "";
  let baseResourceUri = "";
  let workspaceRootUri = "";

  if (document && document.uri) {
    const rawPath = document.uri.path || document.uri.fsPath || "";
    fileName = path.posix.basename(rawPath) || "Unbenannt.md";

    if (document.uri.scheme === "untitled") {
      folderLabel = "Entwurf";
    } else {
      const dirUri = vscode.Uri.joinPath(document.uri, "..");
      folderLabel = document.uri.scheme === "file"
        ? path.dirname(document.uri.fsPath)
        : dirUri.path;
      baseResourceUri = webview.asWebviewUri(dirUri).toString();
    }

    const wsFolder = vscode.workspace.getWorkspaceFolder(document.uri);
    if (wsFolder) {
      workspaceRootUri = webview.asWebviewUri(wsFolder.uri).toString();
    } else if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      workspaceRootUri = webview.asWebviewUri(vscode.workspace.workspaceFolders[0].uri).toString();
    }
  }

  return {
    type: "update",
    content: document ? document.getText() : "",
    fileName,
    folderLabel,
    baseResourceUri,
    workspaceRootUri,
    theme,
    config,
    locked: Boolean(opts.locked),
    isCustomEditor: Boolean(opts.isCustomEditor)
  };
}

function findVisibleEditorForDocument(document) {
  if (!document) return undefined;
  const targetStr = document.uri.toString();
  return vscode.window.visibleTextEditors.find(
    (ed) => ed.document.uri.toString() === targetStr
  );
}

async function applyTaskToggle(document, lineIdx, checked) {
  if (!document || lineIdx < 0 || lineIdx >= document.lineCount) return false;
  const line = document.lineAt(lineIdx);
  const match = line.text.match(/^(\s*(?:[-*+]|\d+\.)\s+\[)( |x|X)(\].*)$/);
  if (!match) return false;

  const nextMark = typeof checked === "boolean"
    ? (checked ? "x" : " ")
    : (match[2] === " " ? "x" : " ");

  if (match[2] === nextMark) return true;

  const newText = match[1] + nextMark + match[3];
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, line.range, newText);
  return vscode.workspace.applyEdit(edit);
}

async function resolveAndOpenLocalLink(document, rawHref, webview, onOpenMarkdown) {
  if (!rawHref) return;
  const hashIdx = rawHref.indexOf("#");
  const filePart = (hashIdx >= 0 ? rawHref.slice(0, hashIdx) : rawHref).trim();
  let decodedFilePart = filePart;
  try {
    decodedFilePart = decodeURIComponent(filePart);
  } catch (_e) {}

  if (!decodedFilePart) return;

  let targetUri = null;
  const normalized = decodedFilePart.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);

  if (normalized.startsWith("/")) {
    const wsFolder = document ? vscode.workspace.getWorkspaceFolder(document.uri) : undefined;
    const fallbackWs = wsFolder || (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0]);
    if (fallbackWs) {
      targetUri = vscode.Uri.joinPath(fallbackWs.uri, ...segments);
    }
  } else if (document && document.uri.scheme !== "untitled") {
    const baseDirUri = vscode.Uri.joinPath(document.uri, "..");
    targetUri = vscode.Uri.joinPath(baseDirUri, ...segments);
  } else if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    targetUri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, ...segments);
  }

  if (!targetUri) {
    webview.postMessage({
      type: "toast",
      message: "Verknüpfte Datei konnte nicht aufgelöst werden: " + rawHref,
      isError: true
    });
    return;
  }

  try {
    await vscode.workspace.fs.stat(targetUri);
  } catch (_err) {
    webview.postMessage({
      type: "toast",
      message: "Verknüpfte Datei nicht gefunden: " + decodedFilePart,
      isError: true
    });
    return;
  }

  const ext = path.posix.extname(targetUri.path).toLowerCase();
  if (MARKDOWN_EXTS.has(ext) && typeof onOpenMarkdown === "function") {
    await onOpenMarkdown(targetUri);
    return;
  }

  await vscode.commands.executeCommand("vscode.open", targetUri);
}

async function openDocumentInTextEditor(uri, fallbackDoc) {
  const targetUri = uri || (fallbackDoc && fallbackDoc.uri);
  if (!targetUri) return;
  if (targetUri.scheme !== "untitled") {
    await vscode.commands.executeCommand(
      "vscode.openWith",
      targetUri,
      "default",
      vscode.ViewColumn.Active
    );
    return;
  }
  const doc = fallbackDoc || (await vscode.workspace.openTextDocument(targetUri));
  await vscode.window.showTextDocument(doc, {
    viewColumn: vscode.ViewColumn.Active,
    preserveFocus: false
  });
}

function attachWebviewHandlers(webview, getDocument, options) {
  const opts = options || {};
  let suppressEditorSyncUntil = 0;

  const disposable = webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") return;
    const document = getDocument();

    switch (msg.type) {
      case "ready": {
        if (typeof opts.onReady === "function") {
          opts.onReady();
        } else if (document) {
          webview.postMessage(buildUpdatePayload(webview, document, opts));
        }
        break;
      }

      case "toggleTask": {
        if (document) {
          await applyTaskToggle(document, Number(msg.line), msg.checked);
        }
        break;
      }

      case "openExternal": {
        if (msg.href) {
          try {
            await vscode.env.openExternal(vscode.Uri.parse(String(msg.href)));
          } catch (_e) {
            webview.postMessage({
              type: "toast",
              message: "Externer Link konnte nicht geöffnet werden.",
              isError: true
            });
          }
        }
        break;
      }

      case "openLocalLink": {
        await resolveAndOpenLocalLink(document, String(msg.href || ""), webview, opts.onOpenMarkdown);
        break;
      }

      case "revealLine": {
        if (!document) break;
        const lineNum = Math.max(0, Math.min(document.lineCount - 1, Number(msg.line) || 0));
        let editor = findVisibleEditorForDocument(document);
        if (!editor) {
          await openDocumentInTextEditor(document.uri, document);
          editor = findVisibleEditorForDocument(document);
        }
        if (editor) {
          const pos = new vscode.Position(lineNum, 0);
          suppressEditorSyncUntil = Date.now() + 250;
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
        }
        break;
      }

      case "previewScrolled": {
        if (!document || !getPreviewConfig(opts.context).scrollSync) break;
        const editor = findVisibleEditorForDocument(document);
        if (!editor) break;
        const lineNum = Math.max(0, Math.min(document.lineCount - 1, Number(msg.line) || 0));
        const pos = new vscode.Position(lineNum, 0);
        suppressEditorSyncUntil = Date.now() + 180;
        editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.AtTop);
        break;
      }

      case "exportHtml": {
        const suggested = String(msg.suggestedName || "Dokument.html");
        const fallbackWs = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
        const baseDirUri = document && document.uri.scheme !== "untitled"
          ? vscode.Uri.joinPath(document.uri, "..")
          : (fallbackWs ? fallbackWs.uri : undefined);
        const defaultUri = baseDirUri
          ? vscode.Uri.joinPath(baseDirUri, suggested)
          : vscode.Uri.file(suggested);

        const targetUri = await vscode.window.showSaveDialog({
          defaultUri,
          filters: { "HTML-Datei": ["html", "htm"] }
        });
        if (!targetUri) break;

        try {
          const bytes = Buffer.from(String(msg.html || ""), "utf8");
          await vscode.workspace.fs.writeFile(targetUri, bytes);
          webview.postMessage({
            type: "toast",
            message: "HTML exportiert: " + path.posix.basename(targetUri.path)
          });
        } catch (err) {
          webview.postMessage({
            type: "toast",
            message: "Export fehlgeschlagen: " + (err && err.message ? err.message : String(err)),
            isError: true
          });
        }
        break;
      }

      case "openSource": {
        if (!document) break;
        await openDocumentInTextEditor(document.uri, document);
        break;
      }

      case "toggleLock": {
        if (typeof opts.onToggleLock === "function") {
          opts.onToggleLock();
        }
        break;
      }

      case "updateConfig": {
        const allowedKeys = new Set(["theme", "fontSize", "wideMode", "hideHeader", "scrollSync", "showToc"]);
        if (allowedKeys.has(msg.key)) {
          await savePreviewPref(opts.context, msg.key, msg.value);
        }
        break;
      }
    }
  });

  return {
    disposable,
    shouldSuppressEditorSync: () => Date.now() < suppressEditorSyncUntil
  };
}

class PreviewPanelManager {
  constructor(context) {
    this.context = context;
    this.panel = null;
    this.document = null;
    this.locked = false;
    this.updateTimer = null;
    this.handlerControl = null;
    this.panelDisposables = [];

    this.globalDisposables = [
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (!this.panel || !this.document) return;
        if (e.document.uri.toString() === this.document.uri.toString()) {
          this.scheduleUpdate();
        }
      }),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (!this.panel || this.locked || !editor) return;
        if (isMarkdownDocument(editor.document)) {
          this.showDocument(editor.document, { preservePanelColumn: true });
        }
      }),
      vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
        if (!this.panel || !this.document) return;
        if (e.textEditor.document.uri.toString() !== this.document.uri.toString()) return;
        if (this.handlerControl && this.handlerControl.shouldSuppressEditorSync()) return;
        if (!getPreviewConfig(this.context).scrollSync) return;
        const topLine = e.visibleRanges && e.visibleRanges[0] ? e.visibleRanges[0].start.line : 0;
        this.panel.webview.postMessage({ type: "scrollToLine", line: topLine });
      }),
      vscode.window.onDidChangeActiveColorTheme(() => {
        if (!this.panel) return;
        const cfg = getPreviewConfig(this.context);
        if (cfg.theme === "auto") {
          this.panel.webview.postMessage({
            type: "themeChanged",
            theme: resolveTheme("auto")
          });
        }
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (this.panel && e.affectsConfiguration(CONFIG_SECTION)) {
          this.pushUpdate();
        }
      })
    ];
  }

  async openUriOrActive(targetUri, viewColumn) {
    let doc = null;
    if (targetUri instanceof vscode.Uri) {
      doc = await vscode.workspace.openTextDocument(targetUri);
    } else {
      const active = vscode.window.activeTextEditor;
      if (active && isMarkdownDocument(active.document)) {
        doc = active.document;
      } else {
        const activeTab = vscode.window.tabGroups &&
          vscode.window.tabGroups.activeTabGroup &&
          vscode.window.tabGroups.activeTabGroup.activeTab;
        const tabUri = activeTab && activeTab.input && activeTab.input.uri;
        if (tabUri instanceof vscode.Uri) {
          const candidate = await vscode.workspace.openTextDocument(tabUri);
          if (isMarkdownDocument(candidate)) {
            doc = candidate;
          }
        }
      }
    }

    if (!doc) {
      vscode.window.showInformationMessage("Bitte zuerst eine Markdown-Datei (.md) öffnen.");
      return;
    }

    this.showDocument(doc, { viewColumn });
  }

  async openSourceUriOrActive(targetUri) {
    let uri = targetUri instanceof vscode.Uri ? targetUri : null;
    if (!uri) {
      const activeTab = vscode.window.tabGroups &&
        vscode.window.tabGroups.activeTabGroup &&
        vscode.window.tabGroups.activeTabGroup.activeTab;
      const tabUri = activeTab && activeTab.input && activeTab.input.uri;
      if (tabUri instanceof vscode.Uri) {
        uri = tabUri;
      } else if (this.document) {
        uri = this.document.uri;
      }
    }
    if (!uri) return;
    await openDocumentInTextEditor(uri, this.document);
  }

  showDocument(document, options) {
    const opts = options || {};
    const prevDocUri = this.document ? this.document.uri.toString() : "";
    this.document = document;

    const targetColumn = opts.viewColumn || (this.panel ? this.panel.viewColumn : vscode.ViewColumn.Active);
    const preserveFocus = targetColumn === vscode.ViewColumn.Beside;
    const roots = getLocalResourceRoots(this.context.extensionUri, document.uri);

    if (this.panel) {
      this.panel.webview.options = {
        enableScripts: true,
        localResourceRoots: roots
      };
      this.updatePanelTitle();
      if (!opts.preservePanelColumn && opts.viewColumn) {
        this.panel.reveal(opts.viewColumn, opts.viewColumn === vscode.ViewColumn.Beside);
      }
      if (prevDocUri !== document.uri.toString() || !this.panel.webview.html) {
        this.pushUpdate();
      }
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "markdownReaderPreview.panel",
      this.buildPanelTitle(document),
      { viewColumn: targetColumn, preserveFocus },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: roots
      }
    );

    panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, "media", "assets", "app-icon.png");
    this.panel = panel;

    const self = this;
    this.handlerControl = attachWebviewHandlers(
      panel.webview,
      () => this.document,
      {
        context: this.context,
        isCustomEditor: false,
        get locked() {
          return self.locked;
        },
        onReady: () => this.pushUpdate(),
        onToggleLock: () => this.toggleLock(),
        onOpenMarkdown: async (mdUri) => {
          const nextDoc = await vscode.workspace.openTextDocument(mdUri);
          this.showDocument(nextDoc, { preservePanelColumn: true });
        }
      }
    );

    this.panelDisposables.push(
      this.handlerControl.disposable,
      panel.onDidDispose(() => {
        this.disposePanelResources();
      })
    );

    const initialCfg = getPreviewConfig(this.context);
    const initialTheme = resolveTheme(initialCfg.theme);
    panel.webview.html = getWebviewHtml(panel.webview, this.context.extensionUri, initialTheme, initialCfg);
  }

  buildPanelTitle(doc) {
    const name = doc ? path.basename(doc.uri.fsPath || doc.uri.path || "Unbenannt.md") : "Markdown";
    const lockPrefix = this.locked ? "📌 " : "";
    return `${lockPrefix}Vorschau: ${name}`;
  }

  updatePanelTitle() {
    if (this.panel && this.document) {
      this.panel.title = this.buildPanelTitle(this.document);
    }
  }

  toggleLock() {
    if (!this.panel) return;
    this.locked = !this.locked;
    this.updatePanelTitle();
    this.panel.webview.postMessage({
      type: "lockChanged",
      locked: this.locked
    });
  }

  scheduleUpdate() {
    if (this.updateTimer) clearTimeout(this.updateTimer);
    this.updateTimer = setTimeout(() => {
      this.updateTimer = null;
      this.pushUpdate();
    }, 150);
  }

  pushUpdate() {
    if (!this.panel || !this.document) return;
    this.updatePanelTitle();
    const payload = buildUpdatePayload(this.panel.webview, this.document, {
      context: this.context,
      locked: this.locked,
      isCustomEditor: false
    });
    this.panel.webview.postMessage(payload);
  }

  disposePanelResources() {
    if (this.updateTimer) {
      clearTimeout(this.updateTimer);
      this.updateTimer = null;
    }
    while (this.panelDisposables.length) {
      const d = this.panelDisposables.pop();
      try { d.dispose(); } catch (_e) {}
    }
    this.handlerControl = null;
    this.panel = null;
  }

  dispose() {
    this.disposePanelResources();
    while (this.globalDisposables.length) {
      const d = this.globalDisposables.pop();
      try { d.dispose(); } catch (_e) {}
    }
  }
}

module.exports = {
  CONFIG_SECTION,
  PreviewPanelManager,
  attachWebviewHandlers,
  buildUpdatePayload,
  getLocalResourceRoots,
  getPreviewConfig,
  isMarkdownDocument,
  resolveTheme
};
