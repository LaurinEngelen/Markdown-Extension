"use strict";

const vscode = require("vscode");
const { getWebviewHtml } = require("./webviewHtml");
const {
  CONFIG_SECTION,
  attachWebviewHandlers,
  buildUpdatePayload,
  getLocalResourceRoots,
  getPreviewConfig,
  resolveTheme
} = require("./previewManager");

class MarkdownCustomEditorProvider {
  constructor(context) {
    this.context = context;
  }

  async resolveCustomTextEditor(document, webviewPanel) {
    const webview = webviewPanel.webview;
    webview.options = {
      enableScripts: true,
      localResourceRoots: getLocalResourceRoots(this.context.extensionUri, document.uri)
    };

    let updateTimer = null;

    const context = this.context;

    function pushUpdate() {
      const payload = buildUpdatePayload(webview, document, {
        context,
        locked: false,
        isCustomEditor: true
      });
      webview.postMessage(payload);
    }

    const handlerControl = attachWebviewHandlers(webview, () => document, {
      context,
      isCustomEditor: true,
      onReady: pushUpdate,
      onOpenMarkdown: async (mdUri) => {
        await vscode.commands.executeCommand("vscode.openWith", mdUri, "markdownReaderPreview.viewer");
      }
    });

    const changeDocSub = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() !== document.uri.toString()) return;
      if (updateTimer) clearTimeout(updateTimer);
      updateTimer = setTimeout(() => {
        updateTimer = null;
        pushUpdate();
      }, 150);
    });

    const themeSub = vscode.window.onDidChangeActiveColorTheme(() => {
      if (getPreviewConfig(context).theme === "auto") {
        webview.postMessage({
          type: "themeChanged",
          theme: resolveTheme("auto")
        });
      }
    });

    const cfgSub = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(CONFIG_SECTION)) {
        pushUpdate();
      }
    });

    webviewPanel.onDidDispose(() => {
      if (updateTimer) clearTimeout(updateTimer);
      handlerControl.disposable.dispose();
      changeDocSub.dispose();
      themeSub.dispose();
      cfgSub.dispose();
    });

    const initialCfg = getPreviewConfig(context);
    const initialTheme = resolveTheme(initialCfg.theme);
    webview.html = getWebviewHtml(webview, this.context.extensionUri, initialTheme, initialCfg);
  }
}

module.exports = {
  MarkdownCustomEditorProvider
};
