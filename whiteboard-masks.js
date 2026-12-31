// Start of whiteboard-masks.js
//
// Stores and builds SVG surface-area erase masks so sweep erasing cuts only touched pixels
function ensureDefs(layer) {
  let defs = layer.querySelector("defs");
  if (!defs) {
    defs = svgEl("defs", {});
    layer.insertBefore(defs, layer.firstChild);
  }
  return defs;
}

function buildEraseMask(defs, maskId, cuts, bounds) {
  const mask = svgEl("mask", {
    id: maskId,
    maskUnits: "userSpaceOnUse",
    x: bounds.x1 - 120,
    y: bounds.y1 - 120,
    width: (bounds.x2 - bounds.x1) + 240,
    height: (bounds.y2 - bounds.y1) + 240
  });
  mask.appendChild(svgEl("rect", {
    x: bounds.x1 - 120,
    y: bounds.y1 - 120,
    width: (bounds.x2 - bounds.x1) + 240,
    height: (bounds.y2 - bounds.y1) + 240,
    fill: "#ffffff"
  }));
  cuts.forEach(function (c) {
    mask.appendChild(svgEl("circle", {
      cx: c.x.toFixed(1),
      cy: c.y.toFixed(1),
      r: c.r,
      fill: "#000000"
    }));
  });
  defs.appendChild(mask);
  return "url(#" + maskId + ")";
}

function addSurfaceCut(shape, pt, radius) {
  if (!Array.isArray(shape.cuts)) shape.cuts = new Array();
  const prev = shape.cuts.at(-1);
  if (prev && Math.hypot(prev.x - pt.x, prev.y - pt.y) < Math.max(3, radius * 0.25)) {
    return false;
  }
  shape.cuts.push({ x: Math.round(pt.x), y: Math.round(pt.y), r: radius });
  return true;
}

function shiftSurfaceCuts(shape, dx, dy) {
  if (!Array.isArray(shape.cuts)) return;
  shape.cuts.forEach(function (c) {
    c.x += dx;
    c.y += dy;
  });
}
// End of whiteboard-masks.js
//---------------------------
