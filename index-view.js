// Start of index-view.js
//
function appendIndexBranchRows(list, node, depth) {
  childrenOf(node.id).slice(0, 32).forEach(function (child) {
    const row = h("button", {
      class: "index-row index-depth-" + Math.min(depth, 8),
      "data-node-id": child.id,
      onclick: function () {
        navigateTo(child.id, false, "view", false, true);
      }
    });
    row.style.setProperty("--index-stroke", colorScheme(child.style).stroke);
    row.appendChild(h("span", { class: "index-title", text: child.title }));
    list.appendChild(row);
    appendIndexBranchRows(list, child, depth + 1);
  });
}

function renderIndexView(rootNode) {
  const wrap = h("div", { class: "title-index" });
  wrap.appendChild(h("div", { class: "title-index-header" }, [
    h("h1", { text: "Project Index" })
  ]));
  const list = h("div", { class: "index-list" });
  const rootRow = h("button", {
    class: "index-row index-root-row",
    "data-node-id": "ROOT",
    onclick: function () {
      navigateTo("ROOT", true, "view", false, true);
    }
  });
  rootRow.style.setProperty("--index-stroke", colorScheme(rootNode.style).stroke);
  rootRow.appendChild(h("span", { class: "index-title", text: rootNode.title }));
  list.appendChild(rootRow);
  appendIndexBranchRows(list, rootNode, 1);
  if (!list.childElementCount) list.appendChild(h("div", { class: "muted", text: "No groups in the index." }));
  wrap.appendChild(list);
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      const targetId = indexReturnFocus || "ROOT";
      const target = Array.from(wrap.querySelectorAll("[data-node-id]")).find(function (row) {
        return row.getAttribute("data-node-id") === targetId;
      });
      if (target) target.scrollIntoView({ block: "center", behavior: "auto" });
    });
  });
  return wrap;
}
// End of index-view.js
//---------------------

registerHelp({
  id: "index", title: "Index and search", order: 15,
  paragraphs: ["Index is a title-only list of the hierarchy. It scrolls to the previously viewed entry when opened. Click an entry to open it; Back returns to Index when you arrived from there."],
  items: ["Search matches titles, IDs, and tags, including descendant matches. Clear the search field to restore the full list.", "The Index is a navigation aid; it does not edit data."],
  links: [{ id: "home", label: "Home and navigation" }, { id: "categories", label: "Categories and parts" }]
});
