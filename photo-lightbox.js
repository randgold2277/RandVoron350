// Start of photo-lightbox.js
//
function openPhotoViewer(photos, startIdx, title, categoryNode) {
  const hostNode = categoryNode || byId(focusId) || state.nodes.at(0);
  const entries = photos.map(function (src) { return { src: src, label: title }; });
  const editable = isEditUnlocked() && mode === "edit";

  if (editable && (!hostNode.board || typeof hostNode.board !== "object")) {
    hostNode.board = { cards: {}, shapes: new Array(), notes: new Array(), labels: new Array() };
  }
  const boardData = editable
    ? hostNode.board
    : JSON.parse(JSON.stringify(hostNode.board || { cards: {}, shapes: [], notes: [], labels: [] }));
  if (!boardData.cards || typeof boardData.cards !== "object") boardData.cards = {};

  let target = "photos";
  let tool = "move";
  let drawColor = "#60a5fa";
  let wbApi = null;
  let laserApi = null;
  const opts = {
    strokeWidth: 4, lineStyle: "solid", filled: false, fillColor: "#f59e0b",
    shapeKind: "box", shapeWithText: false, drawKind: "arrow",
    stamp: "\ud83d\udc4d", stampTab: "emoji",
    fontSize: 16, boxStyle: "solid", eraserMode: "instance", eraserSize: 22,
    toolColors: {}, laserColor: "#ff4d4d", laserSize: 12
  };

  const stage = h("div", { class: "lightbox-stage size-collage" });
  const subBar = h("div", { class: "wb-subbar" });
  const targetBtn = h("button", { class: "mode-view", text: "Layer: Photos" });
  const colorIn = h("input", { class: "wb-color", type: "color", value: drawColor });

  function activeColorForTool() {
    return tool === "laser" ? opts.laserColor : (opts.toolColors[tool] || drawColor);
  }
  function syncMainColorVisual() {
    const overridden = tool === "laser" || Boolean(opts.toolColors[tool]);
    colorIn.style.opacity = overridden ? "0.4" : "1";
    colorIn.style.outline = overridden ? "none" : "2px solid #93c5fd";
  }

  colorIn.oninput = function () {
    drawColor = colorIn.value;
    if (tool !== "laser" && opts.toolColors[tool]) delete opts.toolColors[tool];
    syncTools();
  };
  colorIn.addEventListener("click", function () {
    if (tool !== "laser" && opts.toolColors[tool]) {
      delete opts.toolColors[tool];
      syncTools();
    }
  });
  targetBtn.onclick = function () {
    target = target === "photos" ? "edits" : "photos";
    syncTools();
  };

  const toolButtons = new Map();
  Array.of(
    Array.of("move", "Move"), Array.of("select", "Select"), Array.of("pen", "Pen"),
    Array.of("highlighter", "Highlighter"), Array.of("shape", "Shapes"), Array.of("draw", "Draw"),
    Array.of("text", "Text"), Array.of("eraser", "Eraser"), Array.of("laser", "Laser"),
    Array.of("hide", "Hide")
  ).forEach(function (pair) {
    const id = pair.at(0);
    toolButtons.set(id, h("button", {
      text: pair.at(1),
      onclick: function () {
        if (id === "hide" && tool === "hide") {
          tool = "move";
          target = "photos";
          renderBoard();
          return;
        }
        const wasHide = tool === "hide";
        tool = id;
        if (id !== "move" && id !== "hide") target = "edits";
        if (wasHide !== (id === "hide")) renderBoard();
        else syncTools();
      }
    }));
  });

  function cardKey(entry, i) { return entry.label + "::" + i + "::" + entry.src.slice(0, 48); }
  function stateForCard(key) {
    if (!editable && !boardData.cards[key]) return { scale: 1, hidden: false, left: null, top: null };
    if (!boardData.cards[key]) boardData.cards[key] = { scale: 1, hidden: false, left: null, top: null };
    return boardData.cards[key];
  }
  function refreshSubBar() {
    const selEntry = wbApi ? wbApi.getSelectedItem() : null;
    renderWbSubBar(
      subBar, tool, opts,
      function () { return drawColor; },
      syncMainColorVisual,
      selEntry,
      function () { if (wbApi) wbApi.refresh(); }
    );
  }
  function syncTools() {
    targetBtn.textContent = target === "photos" ? "Layer: Photos" : "Layer: Edits";
    targetBtn.className = target === "photos" ? "mode-view" : "mode-edit";
    toolButtons.forEach(function (btn, id) { btn.className = tool === id ? "primary" : ""; });
    syncMainColorVisual();
    refreshSubBar();
    if (wbApi) wbApi.syncTool();
  }

  function renderBoard() {
    if (laserApi) { laserApi.stop(); laserApi = null; }
    stage.innerHTML = "";
    const board = h("div", { class: "collage-board" });
    board.style.minWidth = "0";
    board.style.minHeight = "0";

    const cardsApi = populateLightboxCards(board, entries, {
      getTool: function () { return tool; },
      getTarget: function () { return target; },
      editable: editable,
      cardKey: cardKey,
      stateForCard: stateForCard,
      renderBoard: renderBoard
    });

    wbApi = attachWhiteboard(
      board, boardData,
      function () { return tool; },
      function () { return target; },
      activeColorForTool,
      function () { return opts; },
      persist,
      refreshSubBar
    );
    laserApi = attachLaserPointer(
      board,
      function () { return tool === "laser"; },
      function () { return opts.laserColor; },
      function () { return opts.laserSize; }
    );
    syncTools();
    stage.appendChild(board);
    cardsApi.resolveOverlaps(null);
  }

  const barItems = editable ? Array.of(targetBtn).concat(Array.from(toolButtons.values()), Array.of(
    colorIn,
    h("button", { text: "Duplicate", onclick: function () { if (wbApi) wbApi.duplicateSelected(); } }),
    h("button", { text: "Delete", onclick: function () { if (wbApi) wbApi.deleteSelected(); } }),
    h("button", { text: "Undo", onclick: function () { if (wbApi) wbApi.undo(); } }),
    h("button", { text: "Redo", onclick: function () { if (wbApi) wbApi.redo(); } }),
    h("button", { text: "Clear Ink", onclick: function () { if (wbApi) wbApi.clearAll(); } }),
    h("button", {
      text: "Reset Grid",
      onclick: function () {
        Object.keys(boardData.cards).forEach(function (k) {
          boardData.cards[k].scale = 1;
          boardData.cards[k].left = null;
          boardData.cards[k].top = null;
        });
        persist();
        renderBoard();
      }
    }),
    h("span", { class: "spacer" }),
    h("button", { class: "danger", text: "Close", onclick: close })
  )) : Array.of(h("button", { class: "danger", text: "Close", onclick: close }));

  const overlay = h("div", { class: "lightbox" }, Array.of(
    h("div", { class: "lightbox-bar" }, barItems),
    subBar,
    stage
  ));

  function onKey(e) {
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
    const typing = tag === "input" || tag === "textarea";
    const key = e.key.toLowerCase();
    if (e.key === "Escape") close();
    else if (!editable) return;
    else if ((e.ctrlKey || e.metaKey) && key === "z" && e.shiftKey) { e.preventDefault(); if (wbApi) wbApi.redo(); }
    else if ((e.ctrlKey || e.metaKey) && key === "y") { e.preventDefault(); if (wbApi) wbApi.redo(); }
    else if ((e.ctrlKey || e.metaKey) && key === "z") { e.preventDefault(); if (wbApi) wbApi.undo(); }
    else if ((e.ctrlKey || e.metaKey) && key === "d") { e.preventDefault(); if (wbApi) wbApi.duplicateSelected(); }
    else if (!typing && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); if (wbApi) wbApi.deleteSelected(); }
  }
  function close() {
    if (laserApi) { laserApi.stop(); laserApi = null; }
    window.removeEventListener("keydown", onKey);
    overlay.remove();
  }

  window.addEventListener("keydown", onKey);
  renderBoard();
  document.body.appendChild(overlay);
}
// End of photo-lightbox.js
//-------------------------

registerHelp({
  id: "photos", title: "Photos and whiteboard", order: 65,
  paragraphs: ["The Photos page manages shared Cloudinary photos. On a category, Add/View Photos opens that library, while clicking an assigned photo opens the lightbox and collage board."],
  items: ["Move drags photos; wheel or pinch zoom scales a photo. Touch devices also show + and − controls on each photo. Reset Grid restores photo scale and placement.", "Layer switches between Photos and Edits. Tools include Move, Select, Pen, Highlighter, Shapes, Draw, Text, Eraser, Laser, and Hide. The sub-toolbar changes with the selected tool.", "Draw supports arrows, lines, curves, and stamps; Shapes supports common geometry and optional text. Eraser has instance and surface modes. Undo, Redo, Duplicate, Delete, and Clear Ink apply to edits.", "The laser is a temporary pointer trail. Hide marks photos as hidden; use Hide again to toggle visibility. Close exits the lightbox; Escape also closes it.", "Help remains accessible above the lightbox. Opening Help preserves the lightbox so Back can return to it."],
  links: [{ id: "assets", label: "Links and file inputs" }, { id: "devices", label: "Devices and screen sizes" }]
});
