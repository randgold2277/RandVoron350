// Start of laser-pointer.js
//
// PowerPoint-style translucent laser dot with +30% tail and hidden cursor across photos
function attachLaserPointer(board, isActive, getLaserColor, getLaserSize) {
  const laserSvg = svgEl("svg", { class: "wb-layer" });
  laserSvg.style.zIndex = "495";
  const trailPath = svgEl("path", {
    d: "",
    fill: "none",
    stroke: "#ff2a2a",
    "stroke-width": 3,
    "stroke-opacity": "0.38",
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  });
  laserSvg.appendChild(trailPath);

  const dot = h("div", { class: "wb-laser-dot" });
  dot.style.opacity = "0.78";
  board.appendChild(laserSvg);
  board.appendChild(dot);

  const maxPts = 6;
  const pts = new Array();
  let inside = false;
  let targetX = 0;
  let targetY = 0;
  let rafId = null;

  function tick() {
    if (!document.body.contains(board)) {
      rafId = null;
      return;
    }
    const active = Boolean(isActive());
    board.classList.toggle("laser-on", active);
    board.style.cursor = active ? "none" : "";

    const c = (typeof getLaserColor === "function" && getLaserColor()) || "#ff2a2a";
    const sz = (typeof getLaserSize === "function" && getLaserSize()) || 12;
    const outer = Math.round(sz * 1.35);
    trailPath.setAttribute("stroke", c);
    trailPath.setAttribute("stroke-width", String(Math.max(2, Math.round(sz * 0.28))));
    dot.style.width = outer + "px";
    dot.style.height = outer + "px";
    dot.style.background =
      "radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(255,244,244,0.72) 24%, " + c + " 50%, transparent 74%)";
    dot.style.boxShadow =
      "0 0 " + Math.round(sz * 0.45) + "px rgba(255,255,255,0.75), " +
      "0 0 " + Math.round(sz * 1.1) + "px " + c + ", " +
      "0 0 " + Math.round(sz * 2.1) + "px " + c;

    if (active && inside) {
      if (!pts.length) {
        pts.push({ x: targetX, y: targetY });
      } else {
        const head = pts.at(-1);
        pts.push({
          x: head.x + (targetX - head.x) * 0.72,
          y: head.y + (targetY - head.y) * 0.72
        });
        if (pts.length > maxPts) pts.shift();
      }
      dot.style.display = "block";
      dot.style.left = targetX + "px";
      dot.style.top = targetY + "px";
    } else {
      dot.style.display = "none";
      if (pts.length) pts.shift();
    }

    if (pts.length > 1) {
      trailPath.setAttribute("d", pts.map(function (p, i) {
        return (i === 0 ? "M " : "L ") + p.x.toFixed(1) + " " + p.y.toFixed(1);
      }).join(" "));
    } else {
      trailPath.setAttribute("d", "");
    }
    rafId = requestAnimationFrame(tick);
  }

  board.addEventListener("pointermove", function (ev) {
    if (!isActive()) { inside = false; return; }
    const r = board.getBoundingClientRect();
    targetX = ev.clientX - r.left;
    targetY = ev.clientY - r.top;
    inside = true;
  });
  board.addEventListener("pointerleave", function () { inside = false; });

  rafId = requestAnimationFrame(tick);
  return {
    stop: function () {
      if (rafId !== null) cancelAnimationFrame(rafId);
      inside = false;
      board.classList.remove("laser-on");
      board.style.cursor = "";
      dot.style.display = "none";
      trailPath.setAttribute("d", "");
    }
  };
}
// End of laser-pointer.js
//------------------------
