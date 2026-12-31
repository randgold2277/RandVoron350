// Start of whiteboard-tools.js
//
const SVG_NS = Array.of("http:", "", "www.w3.org", "2000", "svg").join("/");

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.keys(attrs || {}).forEach(function (k) {
    el.setAttribute(k, String(attrs[k]));
  });
  return el;
}

function arrowHeadPath(x1, y1, x2, y2, headLen) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const ax = x2 - headLen * Math.cos(ang - 0.45);
  const ay = y2 - headLen * Math.sin(ang - 0.45);
  const bx = x2 - headLen * Math.cos(ang + 0.45);
  const by = y2 - headLen * Math.sin(ang + 0.45);
  return "M " + ax.toFixed(1) + " " + ay.toFixed(1) +
    " L " + x2.toFixed(1) + " " + y2.toFixed(1) +
    " L " + bx.toFixed(1) + " " + by.toFixed(1);
}

function shaftPathData(shape) {
  if (shape.type === "pen" || shape.type === "highlighter") {
    return shape.pts.map(function (p, i) {
      return (i === 0 ? "M " : "L ") + p.x.toFixed(1) + " " + p.y.toFixed(1);
    }).join(" ");
  }
  const dk = shape.drawKind || "arrow";
  const ls = shape.lineStyle || (shape.dashed ? "dashed" : "solid");
  const isDouble = ls === "double" || ls === "double-dashed";
  if (dk === "curve") {
    const mx = (shape.x1 + shape.x2) / 2;
    const my = Math.min(shape.y1, shape.y2) - Math.max(24, Math.abs(shape.x2 - shape.x1) * 0.25);
    if (!isDouble) {
      return "M " + shape.x1.toFixed(1) + " " + shape.y1.toFixed(1) +
        " Q " + mx.toFixed(1) + " " + my.toFixed(1) + " " + shape.x2.toFixed(1) + " " + shape.y2.toFixed(1);
    }
    const off = Math.max(3.5, (shape.width || 3) * 0.9);
    return "M " + shape.x1.toFixed(1) + " " + (shape.y1 - off).toFixed(1) +
      " Q " + mx.toFixed(1) + " " + (my - off).toFixed(1) + " " + shape.x2.toFixed(1) + " " + (shape.y2 - off).toFixed(1) +
      " M " + shape.x1.toFixed(1) + " " + (shape.y1 + off).toFixed(1) +
      " Q " + mx.toFixed(1) + " " + (my + off).toFixed(1) + " " + shape.x2.toFixed(1) + " " + (shape.y2 + off).toFixed(1);
  }
  if (!isDouble) {
    return "M " + shape.x1.toFixed(1) + " " + shape.y1.toFixed(1) +
      " L " + shape.x2.toFixed(1) + " " + shape.y2.toFixed(1);
  }
  const len = Math.max(1, Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1));
  const off = Math.max(3.5, (shape.width || 3) * 0.9);
  const nx = (-(shape.y2 - shape.y1) / len) * off;
  const ny = ((shape.x2 - shape.x1) / len) * off;
  return "M " + (shape.x1 + nx).toFixed(1) + " " + (shape.y1 + ny).toFixed(1) +
    " L " + (shape.x2 + nx).toFixed(1) + " " + (shape.y2 + ny).toFixed(1) +
    " M " + (shape.x1 - nx).toFixed(1) + " " + (shape.y1 - ny).toFixed(1) +
    " L " + (shape.x2 - nx).toFixed(1) + " " + (shape.y2 - ny).toFixed(1);
}

function headsPathData(shape) {
  if (shape.type !== "draw") return "";
  const dk = shape.drawKind || "arrow";
  const headLen = 11 + (shape.width || 3) * 1.15;
  let d = "";
  if (dk === "arrow" || dk === "double") {
    d += arrowHeadPath(shape.x1, shape.y1, shape.x2, shape.y2, headLen);
  }
  if (dk === "double") {
    d += " " + arrowHeadPath(shape.x2, shape.y2, shape.x1, shape.y1, headLen);
  }
  return d.trim();
}

function polygonPoints(shape) {
  const x1 = Math.min(shape.x1, shape.x2), y1 = Math.min(shape.y1, shape.y2);
  const x2 = Math.max(shape.x1, shape.x2), y2 = Math.max(shape.y1, shape.y2);
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const rx = (x2 - x1) / 2, ry = (y2 - y1) / 2;
  const kind = shape.shapeKind || "box";
  if (kind === "triangle") return cx + "," + y1 + " " + x2 + "," + y2 + " " + x1 + "," + y2;
  if (kind === "diamond") return cx + "," + y1 + " " + x2 + "," + cy + " " + cx + "," + y2 + " " + x1 + "," + cy;
  if (kind === "pentagon" || kind === "hexagon" || kind === "star") {
    const count = kind === "pentagon" ? 5 : (kind === "hexagon" ? 6 : 10);
    const pts = new Array();
    for (let i = 0; i < count; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / count;
      const mult = (kind === "star" && i % 2 === 1) ? 0.45 : 1;
      pts.push((cx + Math.cos(a) * rx * mult).toFixed(1) + "," + (cy + Math.sin(a) * ry * mult).toFixed(1));
    }
    return pts.join(" ");
  }
  return "";
}

function shiftShape(shape, dx, dy) {
  if (shape.type === "pen" || shape.type === "highlighter") {
    shape.pts.forEach(function (p) { p.x += dx; p.y += dy; });
  } else {
    shape.x1 += dx; shape.y1 += dy; shape.x2 += dx; shape.y2 += dy;
  }
  shiftSurfaceCuts(shape, dx, dy);
}

function shapeBounds(shape) {
  if (shape.type === "pen" || shape.type === "highlighter") {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    shape.pts.forEach(function (p) {
      if (p.x < x1) x1 = p.x;
      if (p.y < y1) y1 = p.y;
      if (p.x > x2) x2 = p.x;
      if (p.y > y2) y2 = p.y;
    });
    return { x1: x1, y1: y1, x2: x2, y2: y2 };
  }
  if (shape.type === "stamp") {
    const r = (shape.size || 28) * 0.72;
    return { x1: shape.x1 - r, y1: shape.y1 - r, x2: shape.x1 + r, y2: shape.y1 + r };
  }
  return {
    x1: Math.min(shape.x1, shape.x2), y1: Math.min(shape.y1, shape.y2),
    x2: Math.max(shape.x1, shape.x2), y2: Math.max(shape.y1, shape.y2)
  };
}

function rectsOverlap(a, b) {
  return a.x1 <= b.x2 && a.x2 >= b.x1 && a.y1 <= b.y2 && a.y2 >= b.y1;
}

function shapeNearPoint(shape, pt, radius) {
  if (shape.type === "pen" || shape.type === "highlighter") {
    const pad = shape.type === "highlighter" ? (shape.width || 4) * 2.2 : (shape.width || 3);
    return shape.pts.some(function (p) {
      return Math.hypot(p.x - pt.x, p.y - pt.y) <= radius + pad;
    });
  }
  const b = shapeBounds(shape);
  return pt.x >= b.x1 - radius && pt.x <= b.x2 + radius && pt.y >= b.y1 - radius && pt.y <= b.y2 + radius;
}
// End of whiteboard-tools.js
//---------------------------
