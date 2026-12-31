// Start of whiteboard-items.js
//
function attachResizeHandle(grp, b, onDragDelta, onDone) {
  const hit = svgEl("rect", {
    class: "wb-resize-hit", x: b.x2 - 2, y: b.y2 - 2, width: 11, height: 11,
    fill: "transparent", stroke: "none"
  });
  const handle = svgEl("rect", {
    x: b.x2 - 2, y: b.y2 - 2, width: 11, height: 11, rx: 2,
    fill: "#60a5fa", stroke: "#0b0f17", "stroke-width": 1.5
  });
  handle.style.pointerEvents = "none";
  hit.style.pointerEvents = "all";
  hit.style.cursor = "nwse-resize";
  hit.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    let lx = e.clientX, ly = e.clientY;
    function onMove(ev) {
      const dx = ev.clientX - lx, dy = ev.clientY - ly;
      lx = ev.clientX; ly = ev.clientY;
      onDragDelta(dx, dy);
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      onDone();
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
  grp.appendChild(hit);
  grp.appendChild(handle);
}

function buildWbShapeGroup(shape, idx, ctx, defs) {
  const grp = svgEl("g", {});
  const isSel = ctx.isSelected("shape", idx);
  const sw = shape.width || 3;
  const isHi = shape.type === "highlighter";
  const ls = shape.lineStyle || (shape.dashed ? "dashed" : "solid");
  const isDashed = !isHi && (ls === "dashed" || ls === "double-dashed");
  const b = shapeBounds(shape);

  const strokeAttrs = {
    stroke: shape.color,
    "stroke-width": isHi ? sw * 4.5 : sw,
    "stroke-opacity": isHi ? "0.34" : "1",
    "stroke-linecap": isDashed ? "butt" : (isHi ? "square" : "round"),
    "stroke-linejoin": "round"
  };
  if (isDashed) strokeAttrs["stroke-dasharray"] = Math.round(sw * 2.6) + " " + Math.round(sw * 1.9);

  const fillVal = shape.filled ? (shape.fillColor || shape.color) : "none";
  const fillOp = shape.filled ? "0.28" : "1";
  const contentGrp = svgEl("g", {});
  let hitEl;

  if (shape.type === "stamp") {
    const txtEl = svgEl("text", {
      x: shape.x1, y: shape.y1, "font-size": shape.size || 28,
      "text-anchor": "middle", "dominant-baseline": "central"
    });
    txtEl.textContent = shape.stamp || "\u2705";
    contentGrp.appendChild(txtEl);
    hitEl = svgEl("rect", {
      x: b.x1, y: b.y1, width: Math.max(24, b.x2 - b.x1), height: Math.max(24, b.y2 - b.y1),
      fill: "rgba(0,0,0,0.001)", stroke: "none"
    });
  } else if (shape.type === "shape") {
    const sk = shape.shapeKind || "box";
    if (sk === "box" || sk === "roundbox") {
      const ba = { x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, rx: sk === "roundbox" ? 14 : 0 };
      contentGrp.appendChild(svgEl("rect", Object.assign({}, ba, strokeAttrs, { fill: fillVal, "fill-opacity": fillOp })));
      hitEl = svgEl("rect", Object.assign({}, ba, { fill: "rgba(0,0,0,0.001)", stroke: "rgba(0,0,0,0.001)", "stroke-width": 16 }));
    } else if (sk === "circle") {
      const ea = { cx: (b.x1 + b.x2) / 2, cy: (b.y1 + b.y2) / 2, rx: (b.x2 - b.x1) / 2, ry: (b.y2 - b.y1) / 2 };
      contentGrp.appendChild(svgEl("ellipse", Object.assign({}, ea, strokeAttrs, { fill: fillVal, "fill-opacity": fillOp })));
      hitEl = svgEl("ellipse", Object.assign({}, ea, { fill: "rgba(0,0,0,0.001)", stroke: "rgba(0,0,0,0.001)", "stroke-width": 16 }));
    } else {
      const pts = polygonPoints(shape);
      contentGrp.appendChild(svgEl("polygon", Object.assign({ points: pts }, strokeAttrs, { fill: fillVal, "fill-opacity": fillOp })));
      hitEl = svgEl("polygon", { points: pts, fill: "rgba(0,0,0,0.001)", stroke: "rgba(0,0,0,0.001)", "stroke-width": 16 });
    }
  } else {
    const d = shaftPathData(shape);
    contentGrp.appendChild(svgEl("path", Object.assign({ d: d, fill: "none" }, strokeAttrs)));
    const hd = headsPathData(shape);
    if (hd) {
      contentGrp.appendChild(svgEl("path", {
        d: hd, fill: "none", stroke: shape.color, "stroke-width": sw,
        "stroke-linecap": "round", "stroke-linejoin": "round"
      }));
    }
    hitEl = svgEl("path", {
      d: d + (hd ? " " + hd : ""), fill: "none", stroke: "rgba(0,0,0,0.001)",
      "stroke-width": isHi ? Math.max(20, sw * 4.5) : 16,
      "stroke-linecap": "round", "stroke-linejoin": "round"
    });
  }

  if (shape.type === "shape" && shape.text) {
    const w = Math.max(36, b.x2 - b.x1);
    const hgt = Math.max(24, b.y2 - b.y1);
    const autoSz = Math.max(10, Math.min(36, Math.floor(Math.min(hgt * 0.42, (w * 1.45) / Math.max(3, shape.text.length * 0.65)))));
    const fontSz = shape.fontSize || autoSz;
    const fo = svgEl("foreignObject", { x: b.x1 + 6, y: b.y1 + 4, width: Math.max(20, w - 12), height: Math.max(18, hgt - 8) });
    const inner = document.createElement("div");
    inner.textContent = shape.text;
    inner.style.cssText = "width:100%;height:100%;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.15;overflow-wrap:anywhere;pointer-events:none;font-weight:600;color:" + (shape.textColor || "#d8e1ee") + ";font-size:" + fontSz + "px;";
    fo.appendChild(inner);
    contentGrp.appendChild(fo);
  }

  if (Array.isArray(shape.cuts) && shape.cuts.length && defs) {
    contentGrp.setAttribute("mask", buildEraseMask(defs, "wb_m_" + idx, shape.cuts, b));
  }
  grp.appendChild(contentGrp);

  hitEl.style.pointerEvents = ctx.editsActive() ? (shape.type === "shape" || shape.type === "stamp" ? "all" : "stroke") : "none";
  hitEl.style.cursor = "grab";
  hitEl.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || !ctx.editsActive()) return;
    const tool = ctx.getTool();
    if (tool === "eraser" && ctx.getOpts().eraserMode === "instance") {
      e.preventDefault(); e.stopPropagation();
      ctx.pushUndo();
      ctx.boardData.shapes.splice(idx, 1);
      ctx.clearSelection();
      ctx.onSave();
      ctx.redrawAll();
      return;
    }
    if (tool !== "move" && tool !== "select") return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) ctx.toggleSelect("shape", idx);
    else if (!ctx.isSelected("shape", idx)) ctx.setSingle("shape", idx);
    ctx.startSelectionDrag(e);
  });
  hitEl.addEventListener("dblclick", function (e) {
    if (!ctx.editsActive() || shape.type !== "shape") return;
    e.stopPropagation();
    const next = prompt("Shape text (leave blank to clear):", shape.text || "");
    if (next === null) return;
    ctx.pushUndo();
    shape.text = next.trim();
    ctx.onSave();
    ctx.redrawAll();
  });
  grp.appendChild(hitEl);

  if (isSel) {
    grp.appendChild(svgEl("rect", {
      x: b.x1 - 4, y: b.y1 - 4, width: Math.max(8, b.x2 - b.x1 + 8), height: Math.max(8, b.y2 - b.y1 + 8),
      fill: "none", stroke: "#60a5fa", "stroke-width": 1.25, "stroke-dasharray": "5 4", "pointer-events": "none"
    }));
    if (ctx.editsActive() && shape.type !== "pen" && shape.type !== "highlighter") {
      attachResizeHandle(grp, b, function (dx, dy) {
        if (shape.type === "stamp") {
          shape.size = Math.min(140, Math.max(12, (shape.size || 28) + Math.round((dx + dy) * 0.7)));
        } else {
          shape.x2 += dx;
          shape.y2 += dy;
        }
        ctx.redrawAll();
      }, ctx.onSave);
    }
  }
  return grp;
}

function renderWbTextItems(ctx) {
  ctx.board.querySelectorAll(".wb-label").forEach(function (el) { el.remove(); });
  const interactive = ctx.editsActive();
  ctx.boardData.labels.forEach(function (lb, idx) {
    const el = h("div", { class: "wb-label", text: lb.text });
    if (ctx.isSelected("label", idx)) el.classList.add("wb-selected");
    el.style.color = lb.color || "#c7d6e6";
    el.style.fontSize = (lb.fontSize || 16) + "px";
    el.style.left = lb.x + "px";
    el.style.top = lb.y + "px";
    el.style.pointerEvents = interactive ? "auto" : "none";
    if (lb.outline) {
      el.style.border = "1.5px solid " + (lb.color || "#c7d6e6");
      el.style.borderRadius = "4px";
      el.style.padding = "3px 7px";
    }
    el.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || !ctx.editsActive()) return;
      if (ctx.getTool() === "eraser") {
        e.preventDefault(); e.stopPropagation();
        ctx.pushUndo();
        ctx.boardData.labels.splice(idx, 1);
        ctx.clearSelection();
        ctx.onSave();
        ctx.redrawAll();
        return;
      }
      if (ctx.getTool() !== "move" && ctx.getTool() !== "select") return;
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) ctx.toggleSelect("label", idx);
      else if (!ctx.isSelected("label", idx)) ctx.setSingle("label", idx);
      ctx.startSelectionDrag(e);
    });
    el.addEventListener("dblclick", function (e) {
      if (!ctx.editsActive()) return;
      e.stopPropagation();
      const next = prompt("Edit text label (leave blank to delete):", lb.text);
      if (next === null) return;
      ctx.pushUndo();
      if (!next.trim()) { ctx.boardData.labels.splice(idx, 1); ctx.clearSelection(); }
      else lb.text = next.trim();
      ctx.onSave();
      ctx.redrawAll();
    });
    ctx.board.appendChild(el);
  });
}
// End of whiteboard-items.js
//---------------------------
