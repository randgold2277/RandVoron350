// Start of photo-layout.js
//
// Nearest-edge flush landing math with 20px magnetic snap and left/down tie-breaking
function findFlushSpot(records, mover, baseCardW) {
  const edge = 4;
  const magnet = 20;
  const minPos = 12;

  function sizeOf(rec) {
    return {
      w: rec.el.offsetWidth || Math.round(baseCardW * rec.st.scale),
      h: rec.el.offsetHeight || 260
    };
  }

  function overlapsAny(target, left, top, w, h) {
    return records.some(function (other) {
      if (other === target) return false;
      const os = sizeOf(other);
      return left < other.st.left + os.w + edge &&
        left + w + edge > other.st.left &&
        top < other.st.top + os.h + edge &&
        top + h + edge > other.st.top;
    });
  }

  const sm = sizeOf(mover);
  const origL = mover.st.left;
  const origT = mover.st.top;
  const hitTarget = records.find(function (other) {
    if (other === mover) return false;
    const os = sizeOf(other);
    return other.st.left < origL + sm.w + magnet &&
      other.st.left + os.w + magnet > origL &&
      other.st.top < origT + sm.h + magnet &&
      other.st.top + os.h + magnet > origT;
  });
  if (!hitTarget) return null;

  const st = sizeOf(hitTarget);
  const candidates = Array.of(
    { left: hitTarget.st.left - sm.w - edge, top: origT, bias: 0 },
    { left: origL, top: hitTarget.st.top + st.h + edge, bias: 1 },
    { left: origL, top: hitTarget.st.top - sm.h - edge, bias: 2 },
    { left: hitTarget.st.left + st.w + edge, top: origT, bias: 3 }
  ).filter(function (c) {
    return c.left >= minPos && c.top >= minPos;
  }).map(function (c) {
    return {
      left: c.left,
      top: c.top,
      bias: c.bias,
      dist: Math.hypot(c.left - origL, c.top - origT)
    };
  }).sort(function (p, q) {
    if (Math.abs(p.dist - q.dist) > 1) return p.dist - q.dist;
    return p.bias - q.bias;
  });

  const chosen = candidates.find(function (c) {
    return !overlapsAny(mover, c.left, c.top, sm.w, sm.h);
  }) || candidates.at(0) || {
    left: Math.max(minPos, hitTarget.st.left - sm.w - edge),
    top: Math.max(minPos, hitTarget.st.top + st.h + edge)
  };

  return { left: Math.round(chosen.left), top: Math.round(chosen.top), w: sm.w, h: sm.h };
}

function updateDropGhost(board, records, mover, baseCardW) {
  let ghost = board.querySelector(".drop-ghost");
  const spot = mover ? findFlushSpot(records, mover, baseCardW) : null;
  if (!spot) {
    if (ghost) ghost.remove();
    return;
  }
  if (!ghost) {
    ghost = h("div", { class: "drop-ghost" });
    board.appendChild(ghost);
  }
  ghost.style.left = spot.left + "px";
  ghost.style.top = spot.top + "px";
  ghost.style.width = spot.w + "px";
  ghost.style.height = spot.h + "px";
}

function resolveAttachedLayout(records, anchorRec, baseCardW) {
  for (let pass = 0; pass < 18; pass += 1) {
    let moved = false;
    for (let i = 0; i < records.length; i += 1) {
      const mover = (pass === 0 && anchorRec) ? anchorRec : records.at(i);
      const spot = findFlushSpot(records, mover, baseCardW);
      if (spot) {
        mover.st.left = spot.left;
        mover.st.top = spot.top;
        mover.el.style.left = spot.left + "px";
        mover.el.style.top = spot.top + "px";
        moved = true;
        if (pass === 0 && anchorRec) break;
      }
    }
    if (!moved) break;
  }
}
// End of photo-layout.js
//-----------------------
