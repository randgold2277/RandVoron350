// Start of outline-editor.js
//
function outlineSchemeKey(node) {
  const key = canonicalColorKey(node.style);
  return /^scheme\d+$/.test(key) ? key : "none";
}

function setOutlineDeletePreview(id) {
  outlineDeletePreviewId = id;
  render();
}

function openDeleteModal(node) {
  deleteModalNodeId = node.id;
  document.getElementById("deletePageSummary").textContent =
    node.title + " and " + outlineDescendants(node.id).length +
    " descendant page(s), plus their photos, docs, and links.";
  document.getElementById("deletePassword").value = "";
  document.getElementById("deleteConfirmed").checked = false;
  document.getElementById("deletePageError").textContent =
    "Parent totals and inherited tags will be recalculated.";
  document.getElementById("deletePageModal").hidden = false;
  document.getElementById("deletePassword").focus();
}

async function confirmOutlineDelete(node) {
  if (!document.getElementById("deleteConfirmed").checked) {
    document.getElementById("deletePageError").textContent = "Confirm the deletion checkbox.";
    return;
  }
  const password = document.getElementById("deletePassword").value;
  if (!await unlockEdit(password)) {
    document.getElementById("deletePageError").textContent = "Incorrect edit password.";
    return;
  }
  const descendants = outlineEditing ? outlineDescendants(node.id) : descendantsOf(node.id);
  const removeIds = new Set([node.id].concat(descendants.map(function (child) { return child.id; })));
  if (outlineEditing) {
    outlineEditDraft = outlineEditDraft.filter(function (item) { return !removeIds.has(item.id); });
  } else {
    await removeNodeAssets(null, node);
    descendants.forEach(function (child) { removeNodeAssets(null, child); });
    state.nodes = state.nodes.filter(function (item) { return !removeIds.has(item.id); });
    await persist();
  }
  document.getElementById("deletePageModal").hidden = true;
  outlineDeletePreviewId = null;
  outlineLevelId = node.parent || "ROOT";
  if (!outlineEditing) focusId = node.parent || "ROOT";
  render();
}

function outlineChanges() {
  if (!outlineEditDraft) return [];
  const before = new Map(state.nodes.map(function (node) { return [node.id, node]; }));
  const after = new Map(outlineEditDraft.map(function (node) { return [node.id, node]; }));
  const out = [];
  outlineEditDraft.forEach(function (node) {
    const old = before.get(node.id);
    if (!old) { out.push("Add: " + node.title); return; }
    if (old.title !== node.title) out.push("Rename: " + old.title + " -> " + node.title);
    if (old.parent !== node.parent) out.push("Move: " + node.title);
    if (old.style !== node.style) {
      out.push("Color: " + node.title + " -> " + colorName(node.style));
    }
  });
  const parents = new Set(state.nodes.concat(outlineEditDraft).map(function (node) { return node.parent; }));
  parents.forEach(function (parent) {
    const oldIds = childrenOf(parent, state.nodes).map(function (node) { return node.id; }).join(",");
    const newIds = childrenOf(parent, outlineEditDraft).map(function (node) { return node.id; }).join(",");
    if (oldIds !== newIds && oldIds.split(",").sort().join(",") === newIds.split(",").sort().join(",")) {
      const parentNode = byId(parent, outlineEditDraft);
      out.push("Reorder: " + (parentNode ? parentNode.title : "Project root"));
    }
  });
  state.nodes.forEach(function (node) {
    if (!after.has(node.id)) out.push("Delete: " + node.title);
  });
  return out;
}

function cloneOutlineDraft() {
  return JSON.parse(JSON.stringify(state.nodes));
}

let outlineConfirmAction = null;

function openOutlineConfirm(title, message, action) {
  outlineConfirmAction = action;
  document.getElementById("outlineConfirmTitle").textContent = title;
  document.getElementById("outlineConfirmMessage").textContent = message;
  const changes = document.getElementById("outlineConfirmChanges");
  changes.innerHTML = "";
  if (title === "Save Changes") {
    outlineChanges().forEach(function (change) {
      changes.appendChild(h("li", { text: change }));
    });
    if (!changes.childElementCount) changes.appendChild(h("li", { text: "No pending changes." }));
    changes.hidden = false;
  } else {
    changes.hidden = true;
  }
  document.getElementById("outlineConfirmModal").hidden = false;
  document.getElementById("outlineConfirmNo").focus();
}

function closeOutlineConfirm() {
  outlineConfirmAction = null;
  document.getElementById("outlineConfirmModal").hidden = true;
}

function applyOutlineEdit(save) {
  if (save && outlineChanges().length) {
    const remaining = new Set(outlineEditDraft.map(function (node) { return node.id; }));
    state.nodes.filter(function (node) { return !remaining.has(node.id); }).forEach(function (node) {
      removeNodeAssets(null, node);
    });
    state.nodes = outlineEditDraft;
    normalizeUniqueRootColors(state);
    normalizeDuplicateColors(state);
    persist();
  }
  outlineEditDraft = null;
  outlineEditing = false;
  render();
}

document.getElementById("outlineConfirmYes").onclick = function () {
  const action = outlineConfirmAction;
  closeOutlineConfirm();
  if (action) action();
};
document.getElementById("outlineConfirmNo").onclick = closeOutlineConfirm;
document.getElementById("outlineConfirmModal").onpointerdown = function (event) {
  if (event.target === event.currentTarget) closeOutlineConfirm();
};
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") closeOutlineConfirm();
});

function renderOutlineEditToolbar() {
  const toolbar = h("div", { class: "outline-edit-toolbar" });
  if (!outlineEditing) {
    toolbar.appendChild(h("button", {
      class: "mode-edit",
      text: "Edit Outline",
      onclick: function () {
        if (!isEditUnlocked()) {
          outlineUnlockRequested = true;
          openEditAuth();
          return;
        }
        if (!outlineEditDraft) outlineEditDraft = cloneOutlineDraft();
        outlineEditing = true;
        render();
      }
    }));
  } else {
    toolbar.appendChild(h("button", {
      class: "primary",
      text: "Save Changes",
      onclick: function () {
        if (!outlineChanges().length) { applyOutlineEdit(false); return; }
        openOutlineConfirm("Save Changes", "Apply these outline changes?", function () { applyOutlineEdit(true); });
      }
    }));
    toolbar.appendChild(h("button", {
      class: "danger",
      text: "Cancel",
      onclick: function () {
        if (!outlineChanges().length) { applyOutlineEdit(false); return; }
        openOutlineConfirm("Cancel Changes", "Discard all outline changes?", function () { applyOutlineEdit(false); });
      }
    }));
  }
  return toolbar;
}

function renderOutlineEditor(rootNode) {
  if (outlineDeletePreviewId) {
    const node = outlineById(outlineDeletePreviewId);
    if (node) return renderDeletePreview(node);
  }
  const wrap = h("div", { class: "outline-editor" });
  if (outlineSourceWarning) wrap.appendChild(h("p", { class: "muted", text: outlineSourceWarning }));
  if (outlineViewMode === "canvas") {
    wrap.appendChild(renderFamilyTree(rootNode));
    return wrap;
  }
  wrap.appendChild(renderTwoPaneEditor(rootNode));
  return wrap;
}

function addOutlineChild(parent, preferredScheme, renderAfter) {
  const nodes = outlineWorkingNodes();
  if (categoryAddError(parent.id, nodes)) return;
  const id = "ITEM_" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const scheme = parent.id === "ROOT" ? "none" : (preferredScheme || outlineSchemeKey(parent));
  const child = n(id, parent.id, "New Category", scheme, "group");
  nodes.push(child);
  if (!outlineEditing) persist();
  if (renderAfter !== false) render();
  return child;
}



function renderDeletePreview(node) {
  const descendants = outlineEditing ? outlineDescendants(node.id) : descendantsOf(node.id);
  const wrap = h("div", { class: "outline-delete-preview" });
  const toolbar = h("div", { class: "outline-toolbar" }, Array.of(
    h("h2", { text: node.title }),
    h("button", {
      class: "danger",
      text: "Delete",
      onclick: function () { openDeleteModal(node); }
    })
  ));
  toolbar.appendChild(h("button", {
    text: "Back to Outline",
    onclick: function () { outlineDeletePreviewId = null; render(); }
  }));
  wrap.appendChild(toolbar);
  wrap.appendChild(h("div", { class: "card-box" }, Array.of(
    h("h3", { text: "Delete Preview - information is greyed out" }),
    h("p", { class: "muted", text: "Title: " + node.title }),
    h("p", { class: "muted", text: "Descendants: " + descendants.length }),
    h("p", { class: "muted", text: "Photos: " + (node.photos || []).length }),
    h("p", { class: "muted", text: "Documents and links: " +
      (node.docs || []).length + " docs, " + (node.buyLinks || []).length + " supplier links" })
  )));
  descendants.forEach(function (child) {
    wrap.appendChild(h("div", { class: "item-row" }, Array.of(
      h("span", { text: child.title }),
      h("span", { class: "muted", text: child.id })
    )));
  });
  return wrap;
}

let deleteModalNodeId = null;
document.getElementById("cancelDeletePage").onclick = function () {
  document.getElementById("deletePageModal").hidden = true;
};
document.getElementById("confirmDeletePage").onclick = function () {
  const node = outlineById(deleteModalNodeId);
  if (node) confirmOutlineDelete(node);
};
// End of outline-editor.js
//-------------------------

registerHelp({
  id: "outline", title: "Outline editing", order: 30,
  paragraphs: ["Site Outline opens a public hierarchy view. Two-Pane is the primary editor; Family Canvas is a read-only map. Edit Outline requires unlock and creates a draft, so changes are not saved until Save Changes."],
  items: ["The middle pane shows the current parent and direct children. The sidebar shows peers; it is empty at Root. Root is Tier 0, direct children are Tier 1, and the maximum depth is Tier 32.", "Each parent allows 32 direct children. Add Category is disabled at the limit. In edit mode, rename a child directly in its row; use Move up/down on touch devices or drag on desktop to reorder.", "Save Changes and Cancel exit immediately when there are no pending changes. With changes, confirmation is shown; Save lists the pending changes.", "Colors are editable only in Outline Edit Mode. Root must have a color; duplicate branch colors resolve to No Color. No Color branches are hidden outside Outline."],
  links: [{ id: "outline-delete", label: "Delete preview" }, { id: "family", label: "Family Canvas" }, { id: "storage", label: "Saving and portability" }]
});

registerHelp({
  id: "outline-delete", title: "Outline delete preview", order: 35,
  paragraphs: ["Delete in an Outline child row opens a preview of the category and descendants. The preview does not delete anything until you confirm."],
  items: ["Delete opens a separate confirmation dialog. Enter the edit password and confirm the checkbox. Back to Outline returns without deleting.", "Deleting in a draft removes the category and descendants from the draft; Save Changes applies it. Deleting outside a draft applies immediately. Associated managed assets are removed when the deletion is applied."],
  links: [{ id: "outline", label: "Outline editing" }, { id: "security", label: "Edit protection" }]
});
