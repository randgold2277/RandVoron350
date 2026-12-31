// Start of photo-cards.js
//
function makeFullHideOverlay() {
  const wrap = h("div", { class: "hide-x-mark" });
  const svg = svgEl("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none" });
  svg.appendChild(svgEl("path", {
    d: "M 6 6 L 94 94 M 94 6 L 6 94",
    stroke: "#f87171",
    "stroke-width": 7,
    "stroke-opacity": "0.52",
    "stroke-linecap": "round"
  }));
  wrap.appendChild(svg);
  return wrap;
}

function populateLightboxCards(board, entries, cfg) {
  const inHideTool = cfg.getTool() === "hide";
  const cols = Math.max(2, Math.ceil(Math.sqrt(entries.length * 1.4)));
  const baseCardW = 320;
  const liveRecords = new Array();
  let topZ = 10;

  function expandBoardBounds() {
    let maxX = 1400;
    let maxY = 920;
    liveRecords.forEach(function (rec) {
      const w = rec.el.offsetWidth || Math.round(baseCardW * rec.st.scale);
      const hgt = rec.el.offsetHeight || 260;
      maxX = Math.max(maxX, rec.st.left + w + 120);
      maxY = Math.max(maxY, rec.st.top + hgt + 120);
    });
    board.style.width = maxX + "px";
    board.style.height = maxY + "px";
  }

  function resolveOverlaps(anchorRec) {
    resolveAttachedLayout(liveRecords, anchorRec, baseCardW);
    expandBoardBounds();
  }

  entries.forEach(function (entry, i) {
    const st = cfg.stateForCard(cfg.cardKey(entry, i));
    if (st.left === null) st.left = 24 + (i % cols) * (baseCardW + 18);
    if (st.top === null) st.top = 24 + Math.floor(i / cols) * 300;
    if (st.hidden && !inHideTool) return;

    const card = h("div", { class: "collage-card" + (st.hidden ? " is-hidden-preview" : "") });
    const rec = { el: card, st: st };
    liveRecords.push(rec);
    card.style.width = Math.round(baseCardW * st.scale) + "px";
    card.style.left = st.left + "px";
    card.style.top = st.top + "px";
    card.style.zIndex = String(i + 1);

    const img = h("img", { src: entry.src, alt: entry.label, draggable: "false" });
    img.onload = function () { resolveOverlaps(null); };
    card.appendChild(img);
    if (inHideTool && st.hidden) card.appendChild(makeFullHideOverlay());
    const scaleControls = h("div", { class: "collage-scale-controls" });
    function scaleCard(scale, finish) {
      st.scale = Math.min(6, Math.max(0.25, scale));
      card.style.width = Math.round(baseCardW * st.scale) + "px";
      if (finish) { resolveOverlaps(rec); persist(); }
    }
    scaleControls.appendChild(h("button", { type: "button", text: "−", "aria-label": "Zoom photo out", onclick: function (event) { event.stopPropagation(); scaleCard(st.scale - 0.14, true); } }));
    scaleControls.appendChild(h("button", { type: "button", text: "+", "aria-label": "Zoom photo in", onclick: function (event) { event.stopPropagation(); scaleCard(st.scale + 0.14, true); } }));
    if (cfg.editable) card.appendChild(scaleControls);
    let pinchScale = st.scale;
    if (cfg.editable) attachPinchGesture(card, {
      start: function () { pinchScale = st.scale; },
      change: function (value, distance) { if (distance) scaleCard(pinchScale * value.distance / distance, false); },
      end: function () { resolveOverlaps(rec); persist(); }
    });

    if (cfg.editable) card.addEventListener("wheel", function (e) {
      e.preventDefault();
      e.stopPropagation();
      scaleCard(st.scale + (e.deltaY < 0 ? 0.14 : -0.14), true);
    }, { passive: false });

    card.addEventListener("pointerdown", function (e) {
      if (!cfg.editable) return;
      if (e.button !== 0) return;
      if (e.target.closest(".collage-scale-controls")) return;
      if (e.pointerType === "touch" && !e.isPrimary) return;
      if (cfg.getTool() === "hide") {
        e.preventDefault();
        e.stopPropagation();
        st.hidden = !st.hidden;
        persist();
        cfg.renderBoard();
        return;
      }
      if (cfg.getTarget() !== "photos" || cfg.getTool() !== "move") return;
      e.preventDefault();
      e.stopPropagation();
      topZ += 1;
      card.style.zIndex = String(topZ);
      const sx = e.clientX;
      const sy = e.clientY;
      const ox = st.left;
      const oy = st.top;
      function onMove(ev) {
        if (card.dataset.pinching === "true") return;
        st.left = Math.max(8, Math.round(ox + ev.clientX - sx));
        st.top = Math.max(8, Math.round(oy + ev.clientY - sy));
        card.style.left = st.left + "px";
        card.style.top = st.top + "px";
        updateDropGhost(board, liveRecords, rec, baseCardW);
      }
      function onUp() {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        updateDropGhost(board, liveRecords, null, baseCardW);
        resolveOverlaps(rec);
        persist();
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });

    board.appendChild(card);
  });

  return { resolveOverlaps: resolveOverlaps };
}
// End of photo-cards.js
//----------------------
