let familyZoom = 1;

function familyHidden(node) {
  let current = node;
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    if (canonicalColorKey(current.style) === "none") return true;
    seen.add(current.id);
    current = current.parent ? outlineById(current.parent) : null;
  }
  return false;
}

function familyMapItem(node) {
  const hidden = familyHidden(node);
  const item = h("li", { class: "family-map-item" + (hidden ? " family-map-hidden" : "") });
  const bubble = h("div", { class: "family-map-node", "data-node-id": node.id, title: node.title });
  const pal = colorScheme(node.style);
  if (!hidden) {
    bubble.style.setProperty("--family-fill", pal.fill);
    bubble.style.setProperty("--family-stroke", pal.stroke);
  }
  bubble.appendChild(h("span", { class: "family-map-title", text: node.title }));
  if (hidden) bubble.appendChild(h("small", { text: "Hidden from Home" }));
  item.appendChild(bubble);
  const children = outlineChildren(node.id);
  if (children.length) {
    const list = h("ul", { class: "family-map-children" });
    children.forEach(function (child) { list.appendChild(familyMapItem(child)); });
    item.appendChild(list);
  }
  return item;
}

function drawFamilyLinks(content, svg) {
  if (!content.isConnected) return;
  const width = content.scrollWidth;
  const height = content.scrollHeight;
  svg.setAttribute("viewBox", "0 0 " + width + " " + height);
  svg.style.width = width + "px";
  svg.style.height = height + "px";
  svg.innerHTML = "";
  const base = content.getBoundingClientRect();
  const scale = base.width / content.offsetWidth || 1;
  const nodes = new Map();
  content.querySelectorAll("[data-node-id]").forEach(function (node) { nodes.set(node.dataset.nodeId, node); });
  outlineWorkingNodes().forEach(function (node) {
    if (!node.parent) return;
    const parent = nodes.get(node.parent);
    const child = nodes.get(node.id);
    if (!parent || !child) return;
    const p = parent.getBoundingClientRect();
    const c = child.getBoundingClientRect();
    const x1 = (p.right - base.left) / scale;
    const y1 = (p.top + p.height / 2 - base.top) / scale;
    const x2 = (c.left - base.left) / scale;
    const y2 = (c.top + c.height / 2 - base.top) / scale;
    const middle = x1 + (x2 - x1) / 2;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", "M " + x1 + " " + y1 + " C " + middle + " " + y1 + ", " + middle + " " + y2 + ", " + x2 + " " + y2);
    line.setAttribute("class", "family-tree-link" + (familyHidden(node) ? " family-link-hidden" : ""));
    svg.appendChild(line);
  });
}

function sizeFamilyMap(viewport) {
  const world = viewport.querySelector(".family-tree-world");
  const content = world && world.querySelector(".family-map-content");
  if (!content) return;
  content.style.setProperty("--family-zoom", String(familyZoom));
  const padX = viewport.clientWidth / 2;
  const padY = viewport.clientHeight / 2;
  content.style.left = padX + "px";
  content.style.top = padY + "px";
  world.style.width = Math.ceil(content.scrollWidth + padX * 2) + "px";
  world.style.height = Math.ceil(content.scrollHeight + padY * 2) + "px";
  const select = viewport.parentElement.querySelector(".family-zoom-value");
  if (select) {
    const value = String(Math.round(familyZoom * 100));
    const option = Array.from(select.options).find(function (item) { return item.value === value; });
    select.value = option ? value : "custom";
  }
  drawFamilyLinks(content, content.querySelector("svg"));
}

function setFamilyZoom(viewport, value) {
  if (value === "fit") { fitFamilyTree(viewport); return; }
  const old = familyZoom;
  const padX = viewport.clientWidth / 2;
  const padY = viewport.clientHeight / 2;
  const centerX = (viewport.scrollLeft + viewport.clientWidth / 2 - padX) / old;
  const centerY = (viewport.scrollTop + viewport.clientHeight / 2 - padY) / old;
  familyZoom = Math.min(2, Math.max(0.25, Number(value) / 100 || 1));
  sizeFamilyMap(viewport);
  viewport.scrollLeft = padX + centerX * familyZoom - viewport.clientWidth / 2;
  viewport.scrollTop = padY + centerY * familyZoom - viewport.clientHeight / 2;
}

function fitFamilyTree(viewport) {
  const content = viewport.querySelector(".family-map-content");
  if (!content) return;
  const baseWidth = content.scrollWidth / familyZoom;
  const baseHeight = content.scrollHeight / familyZoom;
  familyZoom = Math.min(1, Math.max(0.05, Math.min(viewport.clientWidth / baseWidth, viewport.clientHeight / baseHeight)));
  sizeFamilyMap(viewport);
  centerFamilyRoot(viewport);
}

function centerFamilyRoot(viewport) {
  const root = viewport.querySelector('[data-node-id="ROOT"]');
  if (!root) return;
  const rect = root.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  viewport.scrollLeft += rect.left + rect.width / 2 - (view.left + view.width / 2);
  viewport.scrollTop += rect.top + rect.height / 2 - (view.top + view.height / 2);
}

function attachFamilyPan(viewport) {
  let start = null;
  viewport.addEventListener("pointerdown", function (event) {
    if (event.button !== 0 || (event.pointerType === "touch" && !event.isPrimary)) return;
    start = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.classList.add("is-panning");
    if (viewport.setPointerCapture) viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", function (event) {
    if (!start) return;
    viewport.scrollLeft = start.left - (event.clientX - start.x);
    viewport.scrollTop = start.top - (event.clientY - start.y);
  });
  function end() { start = null; viewport.classList.remove("is-panning"); }
  viewport.addEventListener("pointerup", end);
  viewport.addEventListener("pointercancel", end);
}

function renderFamilyTree(rootNode) {
  familyZoom = 1;
  const wrap = h("div", { class: "family-tree-shell" });
  const toolbar = h("div", { class: "family-tree-toolbar" }, [
    h("span", { class: "family-map-caption", text: "Read-only map · drag to pan" }),
    h("span", { class: "family-map-legend" }, [h("span", { class: "family-hidden-key" }), "Hidden from Home"])
  ]);
  const controls = h("div", { class: "family-touch-controls" });
  const viewport = h("div", { class: "family-tree-viewport" });
  const zoom = h("select", { class: "family-zoom-value", "aria-label": "Map zoom" });
  [["25","25%"],["50","50%"],["75","75%"],["100","100%"],["125","125%"],["150","150%"],["200","200%"],["custom","Custom"]].forEach(function (entry) {
    const option = h("option", { value: entry[0], text: entry[1] });
    option.selected = entry[0] === "100";
    if (entry[0] === "custom") option.disabled = true;
    zoom.appendChild(option);
  });
  zoom.onchange = function () { setFamilyZoom(viewport, zoom.value); };
  controls.appendChild(zoom);
  controls.appendChild(h("button", { class: "family-reset-view", text: "Fit", onclick: function () { fitFamilyTree(viewport); } }));
  controls.appendChild(h("button", { text: "Center Root", onclick: function () { centerFamilyRoot(viewport); } }));
  toolbar.appendChild(controls);
  wrap.appendChild(toolbar);
  const world = h("div", { class: "family-tree-world" });
  const content = h("div", { class: "family-map-content" });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "family-tree-lines");
  svg.setAttribute("aria-hidden", "true");
  content.appendChild(svg);
  const tree = h("ul", { class: "family-map-tree" }, [familyMapItem(rootNode)]);
  content.appendChild(tree);
  world.appendChild(content);
  viewport.appendChild(world);
  wrap.appendChild(viewport);
  attachFamilyPan(viewport);
  requestAnimationFrame(function () { sizeFamilyMap(viewport); centerFamilyRoot(viewport); });
  return wrap;
}

window.addEventListener("resize", function () {
  const viewport = document.querySelector(".family-tree-viewport");
  if (viewport) sizeFamilyMap(viewport);
});

registerHelp({
  id: "family", title: "Family Canvas", order: 40,
  paragraphs: ["Family Canvas is a read-only mindmap of the entire hierarchy. It shows every parent and child, including categories hidden from Home."],
  items: ["Click and drag to pan on desktop or touch. Manual zoom presets are 25%, 50%, 75%, 100%, 125%, 150%, and 200%; Fit gives an overview.", "Center Root recenters the map on Root. Hidden categories and descendants are greyed out and labeled Hidden from Home.", "Nodes cannot be moved, locked, added, or edited here. Connectors stay aligned at browser and manual zoom levels."],
  links: [{ id: "outline", label: "Outline editing" }, { id: "devices", label: "Devices and screen sizes" }]
});
