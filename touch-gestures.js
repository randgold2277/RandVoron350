function attachPinchGesture(element, callbacks) {
  const pointers = new Map();
  let startDistance = 0;
  let pinching = false;

  function gesture() {
    const points = Array.from(pointers.values()).slice(0, 2);
    if (points.length < 2) return null;
    return {
      distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y),
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2
    };
  }

  function down(event) {
    if (event.pointerType !== "touch") return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    }
    if (pointers.size !== 2) return;
    const value = gesture();
    if (!value || !value.distance) return;
    pinching = true;
    startDistance = value.distance;
    element.dataset.pinching = "true";
    if (callbacks.start) callbacks.start(value);
    window.addEventListener("pointermove", move, { passive: false });
    if (event.cancelable) event.preventDefault();
  }

  function move(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!pinching) return;
    const value = gesture();
    if (!value) return;
    if (callbacks.change) callbacks.change(value, startDistance);
    if (event.cancelable) event.preventDefault();
  }

  function up(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (pinching && pointers.size < 2) {
      pinching = false;
      delete element.dataset.pinching;
      window.removeEventListener("pointermove", move);
      if (callbacks.end) callbacks.end();
    }
    if (!pointers.size) {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    }
  }

  element.addEventListener("pointerdown", down, { capture: true, passive: false });
}

registerHelp({
  id: "touch", title: "Touch and desktop controls", order: 80,
  paragraphs: ["Touch layouts use larger targets, 16px inputs to avoid mobile zoom, safe-area spacing, and scrollable toolbars. Desktop layouts retain compact controls."],
  items: ["Outline: use Move up/down buttons on touch devices; desktop drag handles remain available.", "Family Canvas: drag to pan, use manual zoom presets, and use Center Root to recenter. Fit gives an overview.", "Photos: pinch a photo to scale it, or use its +/− buttons. The lightbox toolbar scrolls when needed."],
  links: [{ id: "devices", label: "Devices and screen sizes" }, { id: "photos", label: "Photos and whiteboard" }]
});
