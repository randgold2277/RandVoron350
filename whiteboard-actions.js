// Start of whiteboard-actions.js
//
function createWbController(ctx, boardData, layer, ring, getTool, onSave) {
  const undoStack = new Array();
  const redoStack = new Array();

  function cloneSnapshot() {
    return JSON.stringify({
      shapes: boardData.shapes,
      notes: boardData.notes,
      labels: boardData.labels
    });
  }

  function applySnapshot(raw) {
    const snap = JSON.parse(raw);
    boardData.shapes = snap.shapes;
    boardData.notes = snap.notes;
    boardData.labels = snap.labels;
    ctx.clearSelection();
    onSave();
    ctx.redrawAll();
  }

  function pushUndo() {
    undoStack.push(cloneSnapshot());
    if (undoStack.length > 40) undoStack.shift();
    redoStack.length = 0;
  }

  const api = {
    syncTool: function () {
      const t = getTool();
      const onEdits = ctx.editsActive();
      const cls = !onEdits ? "wb-layer photo-pass" : (t === "move" ? "wb-layer" : "wb-layer drawing");
      layer.setAttribute("class", cls);
      layer.style.cursor = (t === "laser" || (onEdits && t === "eraser"))
        ? "none"
        : (!onEdits || t === "move" ? "default" : "crosshair");
      if (!onEdits || t !== "eraser") ring.style.display = "none";
      ctx.redrawAll();
    },
    undo: function () {
      if (!undoStack.length) return;
      redoStack.push(cloneSnapshot());
      applySnapshot(undoStack.pop());
    },
    redo: function () {
      if (!redoStack.length) return;
      undoStack.push(cloneSnapshot());
      applySnapshot(redoStack.pop());
    },
    deleteSelected: function () {
      const sel = ctx.getSelection();
      if (!sel.length) return;
      pushUndo();
      Array.of("shape", "note", "label").forEach(function (kind) {
        const drop = sel
          .filter(function (s) { return s.kind === kind; })
          .map(function (s) { return s.idx; })
          .sort(function (a, b) { return b - a; });
        const list = ctx.listFor(kind);
        drop.forEach(function (idx) { list.splice(idx, 1); });
      });
      ctx.clearSelection();
      onSave();
      ctx.redrawAll();
    },
    duplicateSelected: function () {
      const sel = ctx.getSelection();
      if (!sel.length) return;
      pushUndo();
      const nextSel = new Array();
      sel.forEach(function (s) {
        const list = ctx.listFor(s.kind);
        const orig = list.at(s.idx);
        if (!orig) return;
        const copy = JSON.parse(JSON.stringify(orig));
        if (s.kind === "shape") shiftShape(copy, 24, 24);
        else { copy.x += 24; copy.y += 24; }
        list.push(copy);
        nextSel.push({ kind: s.kind, idx: list.length - 1 });
      });
      ctx.setSelection(nextSel);
      onSave();
      ctx.redrawAll();
    },
    clearAll: function () {
      pushUndo();
      boardData.shapes = new Array();
      boardData.notes = new Array();
      boardData.labels = new Array();
      ctx.clearSelection();
      onSave();
      ctx.redrawAll();
    }
  };

  return { pushUndo: pushUndo, api: api };
}
// End of whiteboard-actions.js
//-----------------------------
