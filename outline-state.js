// Start of outline-state.js
//
let outlineDeletePreviewId = null;
let outlineViewMode = "twoPane";
let outlineEditDraft = null;
let outlineEditing = false;

function outlineWorkingNodes() {
  return outlineEditing && outlineEditDraft ? outlineEditDraft : state.nodes;
}

function outlineById(id) {
  return byId(id, outlineWorkingNodes());
}

function outlineChildren(id) {
  if (!id) return [];
  return childrenOf(id, outlineWorkingNodes());
}

function outlineDescendants(id) {
  return descendantsOf(id, outlineWorkingNodes());
}

function outlineTier(id) {
  return nodeTier(id, outlineWorkingNodes());
}

// End of outline-state.js
//-------------------------
