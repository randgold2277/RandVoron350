// Start of whiteboard-canvas.js
//
function attachWhiteboard(board, boardData, getTool, getTarget, getColor, getOpts, onSave, onSelectionChange) {
  ["shapes", "notes", "labels"].forEach(function (key) { if (!Array.isArray(boardData[key])) boardData[key] = new Array(); });
  let selection = new Array();
  const layer = svgEl("svg", { class: "wb-layer" });
  const ring = h("div", { class: "wb-eraser-ring" }); board.appendChild(layer); board.appendChild(ring);
  function listFor(kind) { return kind === "shape" ? boardData.shapes : (kind === "note" ? boardData.notes : boardData.labels); }
  function notifySel() { if (typeof onSelectionChange === "function") onSelectionChange(selection); }
  const ctx = {
    board: board,
    boardData: boardData,
    getTool: getTool,
    getOpts: getOpts,
    onSave: onSave,
    listFor: listFor,
    getSelection: function () { return selection; },
    setSelection: function (next) { selection = next; notifySel(); },
    editsActive: function () { return getTarget() === "edits" && getTool() !== "hide" && getTool() !== "laser"; },
    isSelected: function (kind, idx) {
      return selection.some(function (s) { return s.kind === kind && s.idx === idx; });
    },
    setSingle: function (kind, idx) {
      selection = Array.of({ kind: kind, idx: idx });
      notifySel();
      ctx.redrawAll();
    },
    toggleSelect: function (kind, idx) {
      if (ctx.isSelected(kind, idx)) {
        selection = selection.filter(function (s) { return !(s.kind === kind && s.idx === idx); });
      } else {
        selection.push({ kind: kind, idx: idx });
      }
      notifySel();
      ctx.redrawAll();
    },
    clearSelection: function () { selection = new Array(); notifySel(); },
    pushUndo: function () {},
    redrawShapes: function () {
      const defs = ensureDefs(layer);
      while (defs.firstChild) defs.removeChild(defs.firstChild);
      Array.from(layer.children).forEach(function (ch) {
        if (ch !== defs) layer.removeChild(ch);
      });
      boardData.shapes.forEach(function (sh, i) {
        layer.appendChild(buildWbShapeGroup(sh, i, ctx, defs));
      });
    },
    redrawAll: function () {
      ctx.redrawShapes();
      renderWbTextItems(ctx);
    },
    startSelectionDrag: function (e) {
      if (!selection.length) return;
      ctx.pushUndo();
      let lx = e.clientX, ly = e.clientY;
      function onMove(ev) {
        const dx = ev.clientX - lx, dy = ev.clientY - ly;
        lx = ev.clientX; ly = ev.clientY;
        selection.forEach(function (s) {
          const item = listFor(s.kind).at(s.idx);
          if (!item) return;
          if (s.kind === "shape") shiftShape(item, dx, dy);
          else { item.x = Math.max(8, item.x + dx); item.y = Math.max(8, item.y + dy); }
        });
        ctx.redrawAll();
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        onSave();
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    }
  };
  const ctrl = createWbController(ctx, boardData, layer, ring, getTool, onSave);
  ctx.pushUndo = ctrl.pushUndo;
  function boardPoint(ev) { const r = board.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
  board.addEventListener("pointermove", function (ev) {
    if (!ctx.editsActive() || getTool() !== "eraser") { ring.style.display = "none"; return; }
    const pt = boardPoint(ev);
    const d = getOpts().eraserSize * 2;
    ring.style.display = "block";
    ring.style.left = pt.x + "px";
    ring.style.top = pt.y + "px";
    ring.style.width = d + "px";
    ring.style.height = d + "px";
  });
  board.addEventListener("pointerleave", function () { ring.style.display = "none"; });
  function eraseStep(pt, opts) {
    let changed = false;
    if (opts.eraserMode === "surface") {
      boardData.shapes.forEach(function (sh) {
        if (shapeNearPoint(sh, pt, opts.eraserSize) && addSurfaceCut(sh, pt, opts.eraserSize)) changed = true;
      });
    } else {
      boardData.shapes = boardData.shapes.filter(function (sh) {
        if (shapeNearPoint(sh, pt, opts.eraserSize)) { changed = true; return false; }
        return true;
      });
    }
    boardData.labels = boardData.labels.filter(function (lb) {
      if (Math.hypot(lb.x + 40 - pt.x, lb.y + 12 - pt.y) <= opts.eraserSize + 30) { changed = true; return false; }
      return true;
    });
    if (changed) ctx.redrawAll();
  }
  layer.addEventListener("pointerdown", function (e) {
    if (!ctx.editsActive() || e.button !== 0) return;
    const tool = getTool();
    if (tool === "move") return;
    e.preventDefault(); e.stopPropagation();
    const opts = getOpts();
    const pt = boardPoint(e);
    if (tool === "select") {
      const mRect = svgEl("rect", {
        class: "wb-marquee", x: pt.x, y: pt.y, width: 0, height: 0,
        fill: "rgba(96, 165, 250, 0.12)", stroke: "#60a5fa",
        "stroke-width": 1.5, "stroke-dasharray": "6 4"
      });
      layer.appendChild(mRect);
      let cur = pt;
      function onDrag(ev) {
        cur = boardPoint(ev);
        mRect.setAttribute("x", String(Math.min(pt.x, cur.x)));
        mRect.setAttribute("y", String(Math.min(pt.y, cur.y)));
        mRect.setAttribute("width", String(Math.abs(cur.x - pt.x)));
        mRect.setAttribute("height", String(Math.abs(cur.y - pt.y)));
      }
      function onDone() {
        window.removeEventListener("pointermove", onDrag);
        window.removeEventListener("pointerup", onDone);
        window.removeEventListener("pointercancel", onDone);
        const box = { x1: Math.min(pt.x, cur.x), y1: Math.min(pt.y, cur.y), x2: Math.max(pt.x, cur.x), y2: Math.max(pt.y, cur.y) };
        const found = new Array();
        boardData.shapes.forEach(function (sh, i) { if (rectsOverlap(box, shapeBounds(sh))) found.push({ kind: "shape", idx: i }); });
        boardData.labels.forEach(function (lb, i) { if (rectsOverlap(box, { x1: lb.x, y1: lb.y, x2: lb.x + 110, y2: lb.y + 30 })) found.push({ kind: "label", idx: i }); });
        selection = found;
        notifySel();
        ctx.redrawAll();
      }
      window.addEventListener("pointermove", onDrag);
      window.addEventListener("pointerup", onDone);
      window.addEventListener("pointercancel", onDone);
      return;
    }
    if (tool === "eraser") {
      ctx.pushUndo();
      eraseStep(pt, opts);
      function onSweep(ev) { eraseStep(boardPoint(ev), opts); }
      function onEnd() {
        window.removeEventListener("pointermove", onSweep);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        onSave();
      }
      window.addEventListener("pointermove", onSweep);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      return;
    }
    if (tool === "text") {
      const txt = prompt("Add floating text label:");
      if (!txt || !txt.trim()) return;
      ctx.pushUndo();
      boardData.labels.push({
        x: Math.round(pt.x), y: Math.round(pt.y), text: txt.trim(),
        color: getColor(), fontSize: opts.fontSize, outline: opts.boxStyle === "outline"
      });
      selection = Array.of({ kind: "label", idx: boardData.labels.length - 1 });
      notifySel();
      onSave();
      ctx.redrawAll();
      return;
    }
    if (tool === "draw" && opts.drawKind === "stamp") {
      ctx.pushUndo();
      boardData.shapes.push({ type: "stamp", x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, stamp: opts.stamp, size: 22 + opts.strokeWidth * 3 });
      selection = Array.of({ kind: "shape", idx: boardData.shapes.length - 1 });
      notifySel();
      onSave();
      ctx.redrawShapes();
      return;
    }
    ctx.pushUndo();
    const isFree = tool === "pen" || tool === "highlighter";
    const active = {
      type: tool, color: getColor(), fillColor: opts.fillColor,
      width: opts.strokeWidth, lineStyle: opts.lineStyle,
      dashed: opts.lineStyle === "dashed" || opts.lineStyle === "double-dashed",
      filled: tool === "shape" && opts.filled,
      shapeKind: opts.shapeKind, drawKind: opts.drawKind,
      text: "", textColor: "#d8e1ee", fontSize: 0
    };
    if (isFree) active.pts = Array.of(pt, { x: pt.x + 0.5, y: pt.y + 0.5 });
    else { active.x1 = pt.x; active.y1 = pt.y; active.x2 = pt.x; active.y2 = pt.y; }
    boardData.shapes.push(active);
    selection = Array.of({ kind: "shape", idx: boardData.shapes.length - 1 });
    notifySel();
    ctx.redrawShapes();
    function onMove(ev) {
      const cur = boardPoint(ev);
      if (isFree) active.pts.push(cur);
      else { active.x2 = cur.x; active.y2 = cur.y; }
      ctx.redrawShapes();
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (tool === "shape" && opts.shapeWithText && Math.hypot(active.x2 - active.x1, active.y2 - active.y1) > 22) {
        const label = prompt("Text inside shape (auto-fits, leave blank for none):");
        if (label && label.trim()) active.text = label.trim();
        ctx.redrawShapes();
      }
      onSave();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
  ctx.redrawAll();
  return Object.assign(ctrl.api, {
    getSelectedItem: function () {
      if (!selection.length) return null;
      const s = selection.at(0);
      const item = listFor(s.kind).at(s.idx);
      return item ? { kind: s.kind, item: item } : null;
    },
    refresh: function () { onSave(); ctx.redrawAll(); }
  });
}
// End of whiteboard-canvas.js
//----------------------------

registerHelp({
  id: "photos", title: "Photos and whiteboard", order: 65,
  items: ["Keyboard shortcuts: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y redo, Ctrl/Cmd+D duplicate, and Delete/Backspace removes selected edits. Escape closes the lightbox unless Help is open."]
});
