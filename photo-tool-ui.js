// Start of photo-tool-ui.js
//
function renderWbSubBar(subBar, tool, opts, getMainColor, onColorChange, selectedEntry, onRefresh) {
  subBar.innerHTML = "";
  const showSelInspector = Boolean(selectedEntry) && (tool === "move" || tool === "select");
  if (!showSelInspector && (tool === "move" || tool === "select" || tool === "hide")) {
    subBar.style.display = "none";
    return;
  }
  subBar.style.display = "flex";

  function rerun() {
    renderWbSubBar(subBar, tool, opts, getMainColor, onColorChange, selectedEntry, onRefresh);
  }
  function choiceBtn(label, isActive, onClick) {
    return h("button", {
      class: isActive ? "primary" : "", text: label,
      onclick: function () { onClick(); rerun(); }
    });
  }

  if (showSelInspector) {
    const it = selectedEntry.item;
    subBar.appendChild(h("span", { class: "muted", text: "Selected:" }));
    if (selectedEntry.kind === "label" || it.type === "shape") {
      const txtIn = h("input", { value: it.text || "", placeholder: "Shape/label text" });
      txtIn.oninput = function () { it.text = txtIn.value; onRefresh(); };
      subBar.appendChild(txtIn);
      subBar.appendChild(choiceBtn("A-", false, function () {
        it.fontSize = Math.max(8, (it.fontSize || 16) - 2);
        onRefresh();
      }));
      subBar.appendChild(choiceBtn("A+", false, function () {
        it.fontSize = Math.min(72, (it.fontSize || 16) + 2);
        onRefresh();
      }));
      if (it.type === "shape") {
        subBar.appendChild(choiceBtn("Auto Fit", !it.fontSize, function () {
          it.fontSize = 0;
          onRefresh();
        }));
      }
    }
    if (it.type === "stamp") {
      subBar.appendChild(choiceBtn("Size-", false, function () { it.size = Math.max(12, (it.size || 28) - 6); onRefresh(); }));
      subBar.appendChild(choiceBtn("Size+", false, function () { it.size = Math.min(140, (it.size || 28) + 6); onRefresh(); }));
    }
    const cIn = h("input", { class: "wb-color", type: "color", value: it.color || "#60a5fa" });
    cIn.oninput = function () { it.color = cIn.value; onRefresh(); };
    subBar.appendChild(cIn);
    if (it.type === "shape") {
      const fIn = h("input", { class: "wb-color", type: "color", value: it.fillColor || "#f59e0b" });
      fIn.oninput = function () { it.filled = true; it.fillColor = fIn.value; onRefresh(); };
      subBar.appendChild(h("span", { class: "muted", text: "Fill:" }));
      subBar.appendChild(fIn);
    }
    return;
  }

  if (tool === "laser") {
    const laserIn = h("input", { class: "wb-color", type: "color", value: opts.laserColor || "#ff4d4d" });
    laserIn.oninput = function () { opts.laserColor = laserIn.value; if (onColorChange) onColorChange(); };
    subBar.appendChild(h("span", { class: "muted", text: "Laser:" }));
    subBar.appendChild(laserIn);
    Array.of(Array.of("S", 8), Array.of("M", 12), Array.of("L", 20)).forEach(function (p) {
      subBar.appendChild(choiceBtn(p.at(0), opts.laserSize === p.at(1), function () { opts.laserSize = p.at(1); }));
    });
    return;
  }

  if (Array.of("pen", "highlighter", "shape", "draw", "text").includes(tool)) {
    const custom = opts.toolColors[tool];
    const picker = h("input", { class: "wb-color", type: "color", value: custom || getMainColor() });
    if (custom) picker.style.outline = "2px solid #93c5fd";
    picker.oninput = function () {
      opts.toolColors[tool] = picker.value;
      picker.style.outline = "2px solid #93c5fd";
      if (onColorChange) onColorChange();
    };
    subBar.appendChild(h("span", { class: "muted", text: "Color:" }));
    subBar.appendChild(picker);
  }

  if (tool === "pen" || tool === "highlighter") {
    Array.of(2, 4, 8).forEach(function (w) {
      subBar.appendChild(choiceBtn(w + "px", opts.strokeWidth === w, function () { opts.strokeWidth = w; }));
    });
    if (tool === "pen") {
      subBar.appendChild(choiceBtn("Solid", opts.lineStyle === "solid", function () { opts.lineStyle = "solid"; }));
      subBar.appendChild(choiceBtn("Dashed", opts.lineStyle === "dashed", function () { opts.lineStyle = "dashed"; }));
    }
  } else if (tool === "shape") {
    Array.of(
      Array.of("box", "Box"), Array.of("roundbox", "Rounded"), Array.of("circle", "Circle"),
      Array.of("triangle", "Triangle"), Array.of("diamond", "Diamond"),
      Array.of("pentagon", "Pentagon"), Array.of("hexagon", "Hexagon"), Array.of("star", "Star")
    ).forEach(function (p) {
      subBar.appendChild(choiceBtn(p.at(1), opts.shapeKind === p.at(0), function () { opts.shapeKind = p.at(0); }));
    });
    Array.of(2, 4, 8).forEach(function (w) {
      subBar.appendChild(choiceBtn(w + "px", opts.strokeWidth === w, function () { opts.strokeWidth = w; }));
    });
    subBar.appendChild(choiceBtn("Dashed", opts.lineStyle === "dashed", function () {
      opts.lineStyle = opts.lineStyle === "dashed" ? "solid" : "dashed";
    }));
    subBar.appendChild(choiceBtn("Fill Tint", opts.filled, function () { opts.filled = !opts.filled; }));
    if (opts.filled) {
      const fillIn = h("input", { class: "wb-color", type: "color", value: opts.fillColor });
      fillIn.oninput = function () { opts.fillColor = fillIn.value; };
      subBar.appendChild(fillIn);
    }
    subBar.appendChild(choiceBtn("Auto Text", opts.shapeWithText, function () { opts.shapeWithText = !opts.shapeWithText; }));
  } else if (tool === "draw") {
    Array.of(
      Array.of("arrow", "Arrow"), Array.of("double", "2-Way"), Array.of("line", "Line"),
      Array.of("curve", "Curve"), Array.of("stamp", "Stamp")
    ).forEach(function (p) {
      subBar.appendChild(choiceBtn(p.at(1), opts.drawKind === p.at(0), function () { opts.drawKind = p.at(0); }));
    });
    if (opts.drawKind === "stamp") {
      const tab = opts.stampTab || "emoji";
      subBar.appendChild(choiceBtn("Emojis", tab === "emoji", function () { opts.stampTab = "emoji"; }));
      subBar.appendChild(choiceBtn("Symbols", tab === "symbols", function () { opts.stampTab = "symbols"; }));
      const pack = tab === "symbols" ? (window.WB_STAMP_SYMBOLS || new Array()) : (window.WB_STAMP_EMOJIS || new Array());
      const strip = h("div", { class: "row" });
      strip.style.cssText = "max-height:74px;overflow-y:auto;width:100%;gap:3px;";
      pack.forEach(function (sym) {
        strip.appendChild(choiceBtn(sym, opts.stamp === sym, function () { opts.stamp = sym; }));
      });
      subBar.appendChild(strip);
    } else {
      Array.of(
        Array.of("solid", "Solid"), Array.of("dashed", "Dashed"),
        Array.of("double", "Double"), Array.of("double-dashed", "2x Dash")
      ).forEach(function (ls) {
        subBar.appendChild(choiceBtn(ls.at(1), opts.lineStyle === ls.at(0), function () { opts.lineStyle = ls.at(0); }));
      });
    }
    Array.of(2, 4, 8).forEach(function (w) {
      subBar.appendChild(choiceBtn(w + "px", opts.strokeWidth === w, function () { opts.strokeWidth = w; }));
    });
  } else if (tool === "text") {
    Array.of(13, 16, 22).forEach(function (sz) {
      subBar.appendChild(choiceBtn(sz + "px", opts.fontSize === sz, function () { opts.fontSize = sz; }));
    });
    subBar.appendChild(choiceBtn("Solid", opts.boxStyle === "solid", function () { opts.boxStyle = "solid"; }));
    subBar.appendChild(choiceBtn("Outline", opts.boxStyle === "outline", function () { opts.boxStyle = "outline"; }));
  } else if (tool === "eraser") {
    subBar.appendChild(choiceBtn("Instance", opts.eraserMode === "instance", function () { opts.eraserMode = "instance"; }));
    subBar.appendChild(choiceBtn("Surface", opts.eraserMode === "surface", function () { opts.eraserMode = "surface"; }));
    Array.of(10, 22, 40, 64).forEach(function (rad) {
      subBar.appendChild(choiceBtn(rad + "px", opts.eraserSize === rad, function () { opts.eraserSize = rad; }));
    });
  }
}
// End of photo-tool-ui.js
//------------------------
