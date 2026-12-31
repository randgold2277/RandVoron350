// Start of home-overview.js
//
function directSummary(node) {
  const out = [];
  childrenOf(node.id).slice(0, 32).forEach(function (child) { out.push({ title: child.title }); });
  return out;
}

function renderHomeOverview(rootNode) {
  const wrap = h("div", { class: "home-overview" });
  const rootCard = h("div", { class: "home-root-card", onclick: function () {
    navigateTo(rootNode.id, true, "view", false);
  } }, Array.of(
    h("span", { class: "home-root-kicker", text: "Project Root" }),
    h("h1", {}, [h("button", { class: "home-root-title", text: rootNode.title, onclick: function (event) { event.stopPropagation(); navigateTo(rootNode.id, true, "view", false); } })])
  ));
  rootCard.appendChild(trackerBubbles(rootNode, false));
  wrap.appendChild(rootCard);

  const grid = h("div", { class: "home-category-grid" });
  const roots = childrenOf(rootNode.id).filter(function (node) {
    return node.style !== "none" && matchesSearch(node);
  }).slice(0, 32);
  grid.classList.add("category-count-" + String(Math.max(1, Math.min(roots.length, 8))));
  roots.forEach(function (node) {
    const pal = node.style === "none"
      ? colorScheme("scheme20")
      : colorScheme(canonicalColorKey(node.style));
    const card = h("div", {
      class: "home-category-card",
      onclick: function () { navigateTo(node.id, false, "view", false); }
    });
    card.style.setProperty("--category-fill", pal.fill);
    card.style.setProperty("--category-stroke", pal.stroke);
    card.appendChild(h("button", { class: "home-category-title", text: node.title, onclick: function (event) { event.stopPropagation(); navigateTo(node.id, false, "view", false); } }));
    card.appendChild(h("div", {
      class: "home-category-count",
      text: descendantsOf(node.id).length + " descendants"
    }));
    card.appendChild(trackerBubbles(node, false));
    const summary = h("div", { class: "home-category-summary" });
    directSummary(node).forEach(function (entry) {
      summary.appendChild(h("div", {
        class: "home-summary-row"
      }, [
        h("span", { class: "home-summary-bubble", text: entry.title })
      ]));
    });
    if (!summary.childElementCount) {
      summary.appendChild(h("div", { class: "muted", text: "No subcategories yet." }));
    }
    card.appendChild(summary);
    grid.appendChild(card);
  });
  if (!roots.length) {
    grid.appendChild(h("div", { class: "muted", text: "No root categories match." }));
  }
  wrap.appendChild(grid);
  return wrap;
}
// End of home-overview.js
//------------------------

registerHelp({
  id: "home", title: "Home and navigation", order: 10,
  paragraphs: ["Home shows the project root and its direct categories. Click a category to open it; click the root card to open the root detail page. The top-left Home button returns to this overview."],
  items: ["The header search filters titles, IDs, and tags. Index opens the full hierarchy.", "Back returns to the parent category; from a top-level category it returns Home. Breadcrumbs retain Root and recent ancestors; use ... to reveal hidden ancestors.", "The ? button opens contextual Help without discarding your current page. It stays visible beside Index, including while a modal or photo lightbox is open."],
  links: [{ id: "index", label: "Index and search" }, { id: "categories", label: "Categories and parts" }]
});
