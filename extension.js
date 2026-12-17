"use strict";

const vscode = require("vscode");
const { PreviewPanelManager } = require("./src/previewManager");
const { MarkdownCustomEditorProvider } = require("./src/customEditorProvider");

function activate(context) {
  const panelManager = new PreviewPanelManager(context);
  const customEditorProvider = new MarkdownCustomEditorProvider(context);

  context.subscriptions.push(
    panelManager,
    vscode.commands.registerCommand("markdownReaderPreview.openToSide", (uri) => {
      return panelManager.openUriOrActive(uri, vscode.ViewColumn.Beside);
    }),
    vscode.commands.registerCommand("markdownReaderPreview.open", (uri) => {
      return panelManager.openUriOrActive(uri, vscode.ViewColumn.Active);
    }),
    vscode.commands.registerCommand("markdownReaderPreview.openSource", (uri) => {
      return panelManager.openSourceUriOrActive(uri);
    }),
    vscode.commands.registerCommand("markdownReaderPreview.toggleLock", () => {
      panelManager.toggleLock();
    }),
    vscode.window.registerCustomEditorProvider(
      "markdownReaderPreview.viewer",
      customEditorProvider,
      {
        webviewOptions: {
          retainContextWhenHidden: true
        },
        supportsMultipleEditorsPerDocument: false
      }
    )
  );
}

function deactivate() {}

module.exports = {
  activate,
  deactivate
};
