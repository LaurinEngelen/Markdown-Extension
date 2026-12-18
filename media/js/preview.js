/* Webview Preview Controller for Markdown Reader Preview */
(function (global) {
  "use strict";

  var vscode = acquireVsCodeApi();
  var dom = {};
  var toastTimer = null;
  var isSyncingScroll = false;
  var scrollSyncRaf = null;

  var ICON_SUN = '<svg class="ui-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.05" y2="7.05"></line><line x1="16.95" y1="16.95" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="5" y2="12"></line><line x1="19" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.05" y2="16.95"></line><line x1="16.95" y1="7.05" x2="19.07" y2="4.93"></line></svg>';
  var ICON_MOON = '<svg class="ui-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
  var ICON_LOCKED = '<svg class="ui-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
  var ICON_UNLOCKED = '<svg class="ui-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>';

  var state = {
    content: "",
    fileName: "Markdown",
    folderLabel: "",
    baseResourceUri: "",
    workspaceRootUri: "",
    themePref: "auto",
    theme: "light",
    fontSize: 14,
    wideMode: false,
    hideHeader: false,
    scrollSync: true,
    tocOpen: false,
    locked: false,
    isCustomEditor: false,
    headings: [],
    searchQuery: "",
    searchHits: [],
    searchIdx: -1,
    lastArticleHtml: ""
  };

  function cacheDom() {
    dom.appHeader = document.getElementById("appHeader");
    dom.toggleTocBtn = document.getElementById("toggleTocBtn");
    dom.docTitle = document.getElementById("docTitle");
    dom.docFolder = document.getElementById("docFolder");
    dom.lockBtn = document.getElementById("lockBtn");
    dom.searchToggleBtn = document.getElementById("searchToggleBtn");
    dom.moreMenuBtn = document.getElementById("moreMenuBtn");
    dom.moreMenu = document.getElementById("moreMenu");
    dom.exportHtmlBtn = document.getElementById("exportHtmlBtn");
    dom.printDocBtn = document.getElementById("printDocBtn");
    dom.openSourceBtn = document.getElementById("openSourceBtn");
    dom.editSourceTopBtn = document.getElementById("editSourceTopBtn");
    dom.themeToggleBtn = document.getElementById("themeToggleBtn");

    dom.searchBar = document.getElementById("searchBar");
    dom.docSearchInput = document.getElementById("docSearchInput");
    dom.searchMatchCount = document.getElementById("searchMatchCount");
    dom.searchPrevBtn = document.getElementById("searchPrevBtn");
    dom.searchNextBtn = document.getElementById("searchNextBtn");
    dom.searchCloseBtn = document.getElementById("searchCloseBtn");

    dom.tocSidebar = document.getElementById("tocSidebar");
    dom.tocResizer = document.getElementById("tocResizer");
    dom.tocList = document.getElementById("tocList");

    dom.previewScroll = document.getElementById("previewScroll");
    dom.viewerContent = document.getElementById("viewerContent");

    dom.statusCounts = document.getElementById("statusCounts");
    dom.wideModeCheck = document.getElementById("wideModeCheck");
    dom.hideHeaderCheck = document.getElementById("hideHeaderCheck");
    dom.scrollSyncCheck = document.getElementById("scrollSyncCheck");
    dom.fontDecBtn = document.getElementById("fontDecBtn");
    dom.fontIncBtn = document.getElementById("fontIncBtn");
    dom.fontSizeLabel = document.getElementById("fontSizeLabel");
    dom.toastEl = document.getElementById("toastEl");
  }

  function showToast(msg, isError) {
    if (!dom.toastEl) return;
    dom.toastEl.textContent = msg;
    dom.toastEl.classList.toggle("is-error", Boolean(isError));
    dom.toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toastEl.hidden = true;
    }, 2800);
  }

  function applyResolvedTheme(resolvedTheme, skipRender) {
    var next = resolvedTheme === "dark" ? "dark" : "light";
    var changed = state.theme !== next;
    state.theme = next;
    document.documentElement.setAttribute("data-theme", next);
    if (dom.themeToggleBtn) {
      dom.themeToggleBtn.innerHTML = next === "dark" ? ICON_SUN : ICON_MOON;
      dom.themeToggleBtn.title = next === "dark"
        ? "Zum hellen Design wechseln"
        : "Zum dunklen Design wechseln";
    }
    if (!skipRender && changed && dom.viewerContent && dom.viewerContent.querySelector(".mermaid-block")) {
      renderMarkdown();
    }
  }

  function applyFontSize(size) {
    var clamped = Math.max(10, Math.min(28, Number(size) || 14));
    state.fontSize = clamped;
    document.documentElement.style.setProperty("--preview-font-size", clamped + "px");
    if (dom.fontSizeLabel) {
      dom.fontSizeLabel.textContent = clamped + "px";
    }
  }

  function applyWideMode(wide) {
    state.wideMode = Boolean(wide);
    if (dom.wideModeCheck) dom.wideModeCheck.checked = state.wideMode;
    if (dom.previewScroll) dom.previewScroll.classList.toggle("is-wide", state.wideMode);
  }

  function applyHideHeader(hide) {
    state.hideHeader = Boolean(hide);
    if (dom.hideHeaderCheck) dom.hideHeaderCheck.checked = state.hideHeader;
    if (dom.appHeader) dom.appHeader.hidden = state.hideHeader;
  }

  function applyTocOpen(open) {
    state.tocOpen = Boolean(open);
    if (dom.tocSidebar) dom.tocSidebar.classList.toggle("is-collapsed", !state.tocOpen);
    if (dom.tocResizer) dom.tocResizer.hidden = !state.tocOpen;
    if (dom.toggleTocBtn) {
      dom.toggleTocBtn.classList.toggle("is-active", state.tocOpen);
      dom.toggleTocBtn.setAttribute("aria-expanded", String(state.tocOpen));
    }
  }

  function applyLockState(locked, isCustomEditor) {
    state.locked = Boolean(locked);
    state.isCustomEditor = Boolean(isCustomEditor);
    if (!dom.lockBtn) return;
    dom.lockBtn.hidden = state.isCustomEditor;
    dom.lockBtn.classList.toggle("is-active", state.locked);
    dom.lockBtn.innerHTML = state.locked ? ICON_LOCKED : ICON_UNLOCKED;
    dom.lockBtn.title = state.locked
      ? "Vorschau ist an dieses Dokument angeheftet (klicken zum Lösen)"
      : "Vorschau folgt dem aktiven Editor (klicken zum Anheften)";
  }

  function updateDocumentCounts(text) {
    if (!dom.statusCounts) return;
    var src = String(text || "");
    var chars = src.length;
    var words = src.trim() ? src.trim().split(/\s+/).length : 0;
    var readMins = words > 0 ? Math.max(1, Math.round(words / 200)) : 0;
    var readText = readMins > 0 ? " · ~" + readMins + " Min. Lesezeit" : "";
    dom.statusCounts.textContent = words + " Wörter · " + chars + " Zeichen" + readText;
  }

  function ensureTrailingSlash(uri) {
    if (!uri) return "";
    return uri.charAt(uri.length - 1) === "/" ? uri : uri + "/";
  }

  function resolveImageUrl(rawSrc) {
    var cleaned = String(rawSrc || "").trim();
    if (!cleaned) return "";
    if (cleaned.charAt(0) === "<" && cleaned.charAt(cleaned.length - 1) === ">") {
      cleaned = cleaned.slice(1, -1).trim();
    }
    if (/^(https?:\/\/|data:image\/|vscode-webview:|vscode-resource:)/i.test(cleaned)) {
      return cleaned;
    }
    var normalized = cleaned.replace(/\\/g, "/");
    if (normalized.charAt(0) === "/" && state.workspaceRootUri) {
      try {
        return new URL(normalized.slice(1), ensureTrailingSlash(state.workspaceRootUri)).toString();
      } catch (_e) {}
    }
    if (state.baseResourceUri) {
      try {
        return new URL(normalized, ensureTrailingSlash(state.baseResourceUri)).toString();
      } catch (_e2) {}
    }
    return normalized;
  }

  function renderToc(headings) {
    state.headings = headings || [];
    if (!dom.tocList) return;
    dom.tocList.textContent = "";
    if (!state.headings.length) {
      var empty = document.createElement("div");
      empty.className = "toc-empty";
      empty.textContent = "Keine Überschriften (#) im Dokument gefunden.";
      dom.tocList.appendChild(empty);
      return;
    }
    state.headings.forEach(function (h) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toc-item toc-level-" + h.level;
      btn.textContent = h.text;
      btn.title = h.text + " (Zeile " + (h.line + 1) + ")";
      btn.addEventListener("click", function () {
        var targetEl = dom.viewerContent.querySelector("#" + CSS.escape(h.id));
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        vscode.postMessage({ type: "revealLine", line: h.line });
      });
      dom.tocList.appendChild(btn);
    });
  }

  function updateActiveSearchHit(scrollIntoView) {
    var total = state.searchHits.length;
    if (total === 0) {
      dom.searchMatchCount.textContent = "0 / 0";
      return;
    }
    state.searchHits.forEach(function (el, idx) {
      el.classList.toggle("is-current", idx === state.searchIdx);
    });
    dom.searchMatchCount.textContent = (state.searchIdx + 1) + " / " + total;
    if (scrollIntoView && state.searchHits[state.searchIdx]) {
      state.searchHits[state.searchIdx].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function applySearchHighlights() {
    state.searchHits = [];
    state.searchIdx = -1;
    var q = state.searchQuery.trim();
    if (!q) {
      dom.searchMatchCount.textContent = "0 / 0";
      return;
    }
    var hits = global.MarkdownEngine.highlightViewerText(dom.viewerContent, q);
    state.searchHits = hits;
    if (hits.length > 0) {
      state.searchIdx = 0;
      updateActiveSearchHit(true);
    } else {
      dom.searchMatchCount.textContent = "0 / 0";
    }
  }

  function stepSearch(delta) {
    if (!state.searchHits.length) return;
    var len = state.searchHits.length;
    state.searchIdx = ((state.searchIdx + delta) % len + len) % len;
    updateActiveSearchHit(true);
  }

  function renderMarkdown() {
    if (!dom.viewerContent) return;
    dom.viewerContent.textContent = "";

    var ctx = {
      rawBlocks: [],
      mermaidBlocks: [],
      codeBlocks: [],
      headings: [],
      slugCounts: Object.create(null),
      resolveImageUrl: resolveImageUrl
    };

    var article = document.createElement("article");
    article.className = "markdown-body";
    var html = global.MarkdownEngine.renderMarkdownToHtml(state.content || "", ctx);
    state.lastArticleHtml = html;

    if (!html.trim()) {
      var empty = document.createElement("div");
      empty.className = "empty-card";
      empty.innerHTML =
        "<h2>Leeres Markdown-Dokument</h2>" +
        "<p>Schreibe Markdown im Editor, um hier die Live-Vorschau mit Mermaid, KaTeX, GitHub-Alerts und Checklisten zu sehen.</p>";
      dom.viewerContent.appendChild(empty);
      renderToc([]);
      updateDocumentCounts(state.content);
      return;
    }

    article.innerHTML = html;
    dom.viewerContent.appendChild(article);
    global.MarkdownEngine.hydrateMarkdownEnhancements(article, ctx);
    renderToc(ctx.headings);
    updateDocumentCounts(state.content);
    applySearchHighlights();
  }

  function scrollToSourceLine(targetLine) {
    if (!state.scrollSync || isSyncingScroll) return;
    var anchors = dom.viewerContent.querySelectorAll("[data-source-line]");
    if (!anchors.length) return;

    var chosen = anchors[0];
    for (var i = 0; i < anchors.length; i++) {
      var ln = Number(anchors[i].getAttribute("data-source-line"));
      if (ln <= targetLine) {
        chosen = anchors[i];
      } else {
        break;
      }
    }

    isSyncingScroll = true;
    var containerRect = dom.previewScroll.getBoundingClientRect();
    var elRect = chosen.getBoundingClientRect();
    dom.previewScroll.scrollTop += (elRect.top - containerRect.top - 12);
    setTimeout(function () {
      isSyncingScroll = false;
    }, 80);
  }

  function reportPreviewScroll() {
    if (!state.scrollSync || isSyncingScroll || state.isCustomEditor) return;
    var anchors = dom.viewerContent.querySelectorAll("[data-source-line]");
    if (!anchors.length) return;

    var containerTop = dom.previewScroll.getBoundingClientRect().top + 16;
    var bestLine = 0;
    for (var i = 0; i < anchors.length; i++) {
      var rect = anchors[i].getBoundingClientRect();
      if (rect.top <= containerTop) {
        bestLine = Number(anchors[i].getAttribute("data-source-line")) || 0;
      } else {
        break;
      }
    }
    vscode.postMessage({ type: "previewScrolled", line: bestLine });
  }

  function closeAllDropdowns() {
    if (dom.moreMenu) dom.moreMenu.hidden = true;
    if (dom.moreMenuBtn) dom.moreMenuBtn.setAttribute("aria-expanded", "false");
  }

  function openSearchBar() {
    dom.searchBar.hidden = false;
    dom.docSearchInput.focus();
    dom.docSearchInput.select();
  }

  function closeSearchBar() {
    dom.searchBar.hidden = true;
    state.searchQuery = "";
    dom.docSearchInput.value = "";
    renderMarkdown();
  }

  function setupTocResizer() {
    if (!dom.tocResizer || !dom.tocSidebar) return;
    dom.tocResizer.addEventListener("mousedown", function (e) {
      e.preventDefault();
      dom.tocResizer.classList.add("is-dragging");
      function onMove(ev) {
        var nextW = Math.max(170, Math.min(440, ev.clientX));
        dom.tocSidebar.style.width = nextW + "px";
      }
      function onUp() {
        dom.tocResizer.classList.remove("is-dragging");
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      }
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  }

  function bindEvents() {
    dom.toggleTocBtn.addEventListener("click", function () {
      var next = !state.tocOpen;
      applyTocOpen(next);
      vscode.postMessage({ type: "updateConfig", key: "showToc", value: next });
    });

    dom.lockBtn.addEventListener("click", function () {
      vscode.postMessage({ type: "toggleLock" });
    });

    dom.themeToggleBtn.addEventListener("click", function () {
      var next = state.theme === "dark" ? "light" : "dark";
      state.themePref = next;
      applyResolvedTheme(next);
      vscode.postMessage({ type: "updateConfig", key: "theme", value: next });
    });

    dom.searchToggleBtn.addEventListener("click", function () {
      if (dom.searchBar.hidden) openSearchBar();
      else closeSearchBar();
    });
    dom.searchCloseBtn.addEventListener("click", closeSearchBar);
    dom.searchNextBtn.addEventListener("click", function () { stepSearch(1); });
    dom.searchPrevBtn.addEventListener("click", function () { stepSearch(-1); });
    dom.docSearchInput.addEventListener("input", function () {
      state.searchQuery = dom.docSearchInput.value || "";
      renderMarkdown();
    });
    dom.docSearchInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        stepSearch(e.shiftKey ? -1 : 1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSearchBar();
      }
    });

    dom.moreMenuBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var willOpen = dom.moreMenu.hidden;
      closeAllDropdowns();
      dom.moreMenu.hidden = !willOpen;
      dom.moreMenuBtn.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", closeAllDropdowns);

    dom.exportHtmlBtn.addEventListener("click", function () {
      closeAllDropdowns();
      var articleEl = dom.viewerContent.querySelector(".markdown-body");
      var htmlBody = articleEl ? articleEl.innerHTML : state.lastArticleHtml;
      var fullHtml = global.MarkdownEngine.buildStandaloneHtmlExport(
        state.fileName,
        htmlBody,
        state.theme === "dark"
      );
      var suggestedName = (state.fileName || "Dokument").replace(/\.[^.]+$/, "") + ".html";
      vscode.postMessage({
        type: "exportHtml",
        suggestedName: suggestedName,
        html: fullHtml
      });
    });

    dom.printDocBtn.addEventListener("click", function () {
      closeAllDropdowns();
      setTimeout(function () {
        global.print();
      }, 60);
    });

    dom.openSourceBtn.addEventListener("click", function () {
      closeAllDropdowns();
      vscode.postMessage({ type: "openSource" });
    });

    if (dom.editSourceTopBtn) {
      dom.editSourceTopBtn.addEventListener("click", function () {
        closeAllDropdowns();
        vscode.postMessage({ type: "openSource" });
      });
    }

    dom.wideModeCheck.addEventListener("change", function () {
      var val = Boolean(dom.wideModeCheck.checked);
      applyWideMode(val);
      vscode.postMessage({ type: "updateConfig", key: "wideMode", value: val });
    });

    if (dom.hideHeaderCheck) {
      dom.hideHeaderCheck.addEventListener("change", function () {
        var val = Boolean(dom.hideHeaderCheck.checked);
        applyHideHeader(val);
        vscode.postMessage({ type: "updateConfig", key: "hideHeader", value: val });
      });
    }

    dom.scrollSyncCheck.addEventListener("change", function () {
      var val = Boolean(dom.scrollSyncCheck.checked);
      state.scrollSync = val;
      vscode.postMessage({ type: "updateConfig", key: "scrollSync", value: val });
    });

    dom.fontDecBtn.addEventListener("click", function () {
      var next = Math.max(10, state.fontSize - 1);
      applyFontSize(next);
      vscode.postMessage({ type: "updateConfig", key: "fontSize", value: next });
    });

    dom.fontIncBtn.addEventListener("click", function () {
      var next = Math.min(28, state.fontSize + 1);
      applyFontSize(next);
      vscode.postMessage({ type: "updateConfig", key: "fontSize", value: next });
    });

    dom.previewScroll.addEventListener("scroll", function () {
      if (scrollSyncRaf) return;
      scrollSyncRaf = global.requestAnimationFrame(function () {
        scrollSyncRaf = null;
        reportPreviewScroll();
      });
    });

    // Interactive Checkboxes inside Preview
    dom.viewerContent.addEventListener("change", function (e) {
      var cb = e.target;
      if (cb && cb.matches('input[type="checkbox"][data-task-line]')) {
        var lineIdx = Number(cb.getAttribute("data-task-line"));
        var li = cb.closest("li.task-item");
        if (li) li.classList.toggle("is-checked", cb.checked);
        vscode.postMessage({
          type: "toggleTask",
          line: lineIdx,
          checked: Boolean(cb.checked)
        });
      }
    });

    // Links inside Preview
    dom.viewerContent.addEventListener("click", function (e) {
      var link = e.target.closest("a");
      if (!link) return;

      var extHref = link.getAttribute("data-external-href");
      if (extHref) {
        e.preventDefault();
        vscode.postMessage({ type: "openExternal", href: extHref });
        return;
      }

      var anchorId = link.getAttribute("data-anchor-href");
      if (anchorId) {
        e.preventDefault();
        var target = dom.viewerContent.querySelector("#" + CSS.escape(anchorId));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      var localHref = link.getAttribute("data-local-href");
      if (localHref) {
        e.preventDefault();
        vscode.postMessage({ type: "openLocalLink", href: localHref });
      }
    });

    // Double-click any rendered block to jump to its line in the source editor
    dom.viewerContent.addEventListener("dblclick", function (e) {
      if (e.target.closest("a, button, input")) return;
      var block = e.target.closest("[data-source-line]");
      if (!block) return;
      var line = Number(block.getAttribute("data-source-line"));
      if (!Number.isNaN(line)) {
        vscode.postMessage({ type: "revealLine", line: line });
      }
    });

    // Webview keyboard shortcuts (Search + TOC toggle)
    document.addEventListener("keydown", function (e) {
      var ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        openSearchBar();
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        var next = !state.tocOpen;
        applyTocOpen(next);
        vscode.postMessage({ type: "updateConfig", key: "showToc", value: next });
        return;
      }
      if (e.key === "Escape" && !dom.searchBar.hidden) {
        closeSearchBar();
      }
    });

    setupTocResizer();
  }

  function handleMessage(event) {
    var msg = event.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "update") {
      state.content = msg.content || "";
      state.fileName = msg.fileName || "Markdown";
      state.folderLabel = msg.folderLabel || "";
      state.baseResourceUri = msg.baseResourceUri || "";
      state.workspaceRootUri = msg.workspaceRootUri || "";

      if (dom.docTitle) dom.docTitle.textContent = state.fileName;
      if (dom.docFolder) {
        dom.docFolder.textContent = state.folderLabel ? ("(" + state.folderLabel + ")") : "";
      }

      var cfg = msg.config || {};
      state.themePref = cfg.theme || "auto";
      state.scrollSync = cfg.scrollSync !== false;
      if (dom.scrollSyncCheck) dom.scrollSyncCheck.checked = state.scrollSync;

      applyFontSize(cfg.fontSize || 14);
      applyWideMode(Boolean(cfg.wideMode));
      applyHideHeader(Boolean(cfg.hideHeader));
      applyTocOpen(Boolean(cfg.showToc));
      applyLockState(Boolean(msg.locked), Boolean(msg.isCustomEditor));
      applyResolvedTheme(msg.theme || "light", true);
      renderMarkdown();
      return;
    }

    if (msg.type === "scrollToLine") {
      scrollToSourceLine(Number(msg.line) || 0);
      return;
    }

    if (msg.type === "themeChanged") {
      if (state.themePref === "auto") {
        applyResolvedTheme(msg.theme || "light");
      }
      return;
    }

    if (msg.type === "lockChanged") {
      applyLockState(Boolean(msg.locked), state.isCustomEditor);
      return;
    }

    if (msg.type === "toast") {
      showToast(msg.message || "", Boolean(msg.isError));
    }
  }

  function boot() {
    cacheDom();
    bindEvents();
    global.addEventListener("message", handleMessage);
    vscode.postMessage({ type: "ready" });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
