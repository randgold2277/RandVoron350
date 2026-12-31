//
// Start of outline-level-editor.js
//
let outlineLevelId = "ROOT";

function outlineBreadcrumb() {
  const ids = [];
  let node = outlineById(outlineLevelId) || outlineById("ROOT");
  const seen = new Set();
  while (node && !seen.has(node.id)) {
    seen.add(node.id);
    ids.unshift(node);
    node = node.parent ? outlineById(node.parent) : null;
  }
  return ids;
}

function renderOutlineBreadcrumb() {
  const nav = h("div", { class: "outline-level-breadcrumb" });
  const chain = outlineBreadcrumb();
  appendBreadcrumbTrail(nav, chain.length > 1 ? chain.slice(0, -1) : chain, {
    pinFirst: true,
    button: function (node) {
      const button = h("button", {
        class: "outline-breadcrumb-bubble",
        title: node.title,
        onclick: function () { outlineLevelId = node.id; render(); }
      }, [h("span", { text: node.title })]);
      const pal = colorScheme(node.style);
      button.style.setProperty("--crumb-fill", pal.fill);
      button.style.setProperty("--crumb-stroke", pal.stroke);
      return button;
    }
  });
  return nav;
}


function renderOutlineColorSelect(node, enabled) {
  const select = h("select", { class: "outline-scheme-select" });
  const isRoot = node.id === "ROOT";
  const currentKey = canonicalColorKey(node.style);
  const used = new Set();
  const rootBranches = outlineChildren("ROOT");
  const candidates = [outlineById("ROOT")].concat(rootBranches).filter(Boolean);
  candidates.forEach(function (branch) {
    if (branch.id !== node.id) used.add(canonicalColorKey(branch.style));
  });
  if (!isRoot) {
    const none = h("option", { value: "none", text: "No Color" });
    none.selected = node.style === "none";
    select.appendChild(none);
  }
  SCHEME_OPTIONS.forEach(function (option, i) {
    const key = "scheme" + (i + 1);
    if (used.has(canonicalColorKey(key)) && canonicalColorKey(node.style) !== canonicalColorKey(key)) return;
    const choice = h("option", { value: key, text: option[0] });
    choice.selected = currentKey === key;
    select.appendChild(choice);
  });
  if (node.style && !Array.from(select.options).some(function (option) { return option.value === currentKey; })) {
    const current = h("option", { value: node.style, text: colorName(node.style) });
    current.selected = true;
    select.appendChild(current);
  }
  select.disabled = !enabled;
  select.onchange = function () {
    if (!outlineEditing) {
      select.value = node.style;
      return;
    }
    node.style = select.value;
    if (!isRoot) outlineDescendants(node.id).forEach(function (child) { child.style = select.value; });
    updatePickerColor();
  };
  const wrap = h("div", { class: "outline-color-picker" });
  const menu = h("div", { class: "outline-color-menu" });
  menu.hidden = true;
  select.onpointerdown = function (event) {
    event.preventDefault();
    if (!outlineEditing) return;
    menu.hidden = !menu.hidden;
  };
  select.onkeydown = function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!outlineEditing) return;
      menu.hidden = !menu.hidden;
    }
  };
  Array.from(select.options).forEach(function (option) {
    const key = option.value;
    const pal = key === "none" ? null : colorScheme(key);
    const item = h("button", { class: "outline-color-option", type: "button" }, [
      h("span", { class: "outline-color-option-swatch" }),
      h("span", { text: option.textContent.replace(/^■\s*/, "") })
    ]);
    const dot = item.querySelector(".outline-color-option-swatch");
    dot.style.background = pal ? pal.fill : "#1f2937";
    dot.style.borderColor = pal ? pal.stroke : "#6b7280";
    item.onclick = function () {
      if (!outlineEditing) return;
      select.value = key;
      select.dispatchEvent(new Event("change"));
      menu.hidden = true;
    };
    menu.appendChild(item);
  });
  function updatePickerColor() {
    const key = select.value || node.style;
    const pal = key === "none" ? null : colorScheme(key);
    select.style.setProperty("--picker-fill", pal ? pal.fill : "#172033");
    select.style.setProperty("--picker-stroke", pal ? pal.stroke : "#334563");
    select.style.setProperty("--picker-ink", pal ? pal.ink : "#fff");
  }
  wrap.appendChild(select);
  wrap.appendChild(menu);
  updatePickerColor();
  return wrap;
}

function outlineBubbleWidth(node, children) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext ? canvas.getContext("2d") : null;
  function width(text, font) {
    if (!context) return String(text || "").length * 9;
    context.font = font;
    return context.measureText(String(text || "")).width;
  }
  const titleWidth = width(node.title, "700 17px system-ui, sans-serif") + 24;
  const childWidth = Math.max(0, ...children.map(function (child) {
    return width(child.title, "700 14px system-ui, sans-serif");
  })) + 24 + 112;
  const pickerWidth = width(colorName(node.style), "400 14px system-ui, sans-serif") + 56;
  const addWidth = width("Add Category", "700 14px system-ui, sans-serif") + 24;
  return Math.ceil(Math.max(232, titleWidth, childWidth, pickerWidth, addWidth));
}

function reorderOutlineChildren(parentId, draggedId, targetId) {
  if (draggedId === targetId) return;
  const from = outlineEditDraft.findIndex(function (item) { return item.id === draggedId && item.parent === parentId; });
  const to = outlineEditDraft.findIndex(function (item) { return item.id === targetId && item.parent === parentId; });
  if (from < 0 || to < 0) return;
  const [item] = outlineEditDraft.splice(from, 1);
  outlineEditDraft.splice(to, 0, item);
  render();
}

function moveOutlineChild(parentId, childId, direction) {
  const children = outlineChildren(parentId);
  const index = children.findIndex(function (child) { return child.id === childId; });
  const target = children[index + direction];
  if (index >= 0 && target) reorderOutlineChildren(parentId, childId, target.id);
}

function renderTwoPaneEditor(rootNode) {
  const node = outlineById(outlineLevelId) || rootNode;
  const wrap = h("div", { class: "outline-two-pane" });
  const ribbon = h("div", { class: "outline-root-ribbon" });
  ribbon.appendChild(renderOutlineEditToolbar());
  const rootCrumb = h("div", { class: "outline-root-ribbon-title" });
  rootCrumb.appendChild(renderOutlineBreadcrumb());
  ribbon.appendChild(rootCrumb);
  const list = h("div", { class: "outline-two-list" });
  const hierarchyHeader = h("div", { class: "outline-hierarchy-header" });
  hierarchyHeader.appendChild(h("h3", { text: "Hierarchy" }));
  hierarchyHeader.appendChild(h("span", { class: "outline-tier", text: "Tier " + outlineTier(node.id) }));
  if (node.parent) {
    hierarchyHeader.appendChild(h("button", {
      class: "outline-up-level",
      text: "⬆ Up",
      onclick: function () { outlineLevelId = node.parent; render(); }
    }));
  }
  list.appendChild(hierarchyHeader);
  outlineChildren(node.parent).slice(0, 32).forEach(function (peer) {
    list.appendChild(h("button", {
      class: peer.id === node.id ? "outline-peer active" : "outline-peer",
      text: peer.title,
      onclick: function () { outlineLevelId = peer.id; render(); }
    }));
  });
  wrap.appendChild(list);
  const detail = h("div", { class: "outline-two-detail" });
  const children = outlineChildren(node.id).slice(0, 32);
  detail.style.setProperty("--outline-bubble-width", outlineBubbleWidth(node, children) + "px");
  const title = h("input", { class: "level-parent-title", value: node.title });
  title.disabled = !outlineEditing;
  title.onchange = function () { node.title = title.value.trim() || node.title; };
  if (node.style !== "none") {
    const pal = colorScheme(node.style);
    title.style.setProperty("--parent-title-fill", pal.fill);
    title.style.setProperty("--parent-title-stroke", pal.stroke);
  }
  detail.appendChild(title);
  const scheme = renderOutlineColorSelect(node, outlineEditing);
  detail.appendChild(scheme);
  const addError = categoryAddError(node.id, outlineWorkingNodes());
  detail.appendChild(h("button", { class: "primary outline-add-child" + (outlineEditing ? "" : " outline-add-readonly"), text: "Add Category",
    disabled: !outlineEditing || Boolean(addError),
    title: !outlineEditing ? "Click Edit Outline to add a category" : (addError || "Add a category to this level"),
    onclick: function () {
      if (!outlineEditing) return;
      const child = addOutlineChild(node, outlineSchemeKey(node), false);
      if (!child) return;
      render();
      requestAnimationFrame(function () {
        const input = Array.from(document.querySelectorAll("[data-outline-rename]")).find(function (item) {
          return item.getAttribute("data-outline-rename") === child.id;
        });
        if (input) { input.focus(); input.select(); }
      });
    } }));
  if (children.length >= 32) detail.appendChild(h("span", { class: "outline-tier", text: "32 categories maximum" }));
  if (outlineTier(node.id) >= MAX_TIER_DEPTH) detail.appendChild(h("span", { class: "outline-tier", text: MAX_TIER_DEPTH + " tiers maximum depth" }));
  children.forEach(function (child, index) {
    const row = h("div", { class: "outline-two-child" });
    const childTitle = outlineEditing
      ? h("input", { class: "outline-child-title", value: child.title, "data-outline-rename": child.id })
      : h("button", { class: "outline-child-title", text: child.title });
    if (outlineEditing) {
      childTitle.oninput = function () { child.title = childTitle.value.trim() || child.title; };
      childTitle.onchange = function () { child.title = childTitle.value.trim() || child.title; };
      childTitle.onkeydown = function (event) { if (event.key === "Enter") childTitle.blur(); };
    } else {
      childTitle.onclick = function () { outlineLevelId = child.id; render(); };
    }
    if (outlineEditing) {
      const handle = h("span", { class: "outline-drag-handle", text: "⋮", title: "Drag to reorder" });
      handle.draggable = true;
      handle.ondragstart = function (event) { event.dataTransfer.setData("text/plain", child.id); };
      row.appendChild(handle);
    }
    row.ondragover = function (event) { if (outlineEditing) event.preventDefault(); };
    row.ondrop = function (event) {
      event.preventDefault();
      if (!outlineEditing) return;
      const draggedId = event.dataTransfer.getData("text/plain");
      reorderOutlineChildren(node.id, draggedId, child.id);
    };
    row.appendChild(childTitle);
    if (outlineEditing) {
      const controls = h("div", { class: "outline-reorder-controls" }, [
        h("button", { type: "button", text: "Move up", disabled: index === 0, "aria-label": "Move " + child.title + " up", onclick: function () { moveOutlineChild(node.id, child.id, -1); } }),
        h("button", { type: "button", text: "Move down", disabled: index === children.length - 1, "aria-label": "Move " + child.title + " down", onclick: function () { moveOutlineChild(node.id, child.id, 1); } })
      ]);
      row.appendChild(controls);
    }
    row.appendChild(h("button", { class: "danger", text: "Delete",
      disabled: !outlineEditing,
      onclick: function () {
        if (!outlineEditing) return;
        setOutlineDeletePreview(child.id);
      } }));
    detail.appendChild(row);
  });
  wrap.appendChild(detail);
  const shell = h("div", { class: "outline-two-shell" });
  shell.appendChild(ribbon);
  shell.appendChild(wrap);
  return shell;
}

// End of outline-level-editor.js
//-------------------------------
