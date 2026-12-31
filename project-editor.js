// Start of project-editor.js
//
// Renders the Edit Mode page for title, cost, tags, notes, specs, links, children, and photos
function renderEditPage(node) {
  const wrap = h("div", { class: "overview-wrap" });
  const titleIn = h("input", { value: node.title });
  titleIn.onchange = function () { node.title = titleIn.value; persist(); render(); };

  const coreBox = h("div", { class: "card-box" }, Array.of(
    h("div", { class: "row" }, Array.of(
      h("h3", { class: "grow", text: "Editing " + node.title })
    )),
    h("div", { class: "row" }, Array.of(labeled("Title", titleIn)))
  ));
  if (node.parent) {
    const pSel = h("select", null, state.nodes
      .filter(function (x) { return x.kind === "group" && x.id !== node.id; })
      .map(function (g) {
        const allowed = canMoveCategory(node.id, g.id, state.nodes);
        const o = h("option", { value: g.id, text: g.title, disabled: !allowed, title: allowed ? "" : "Cannot move here: 32 tiers maximum depth or invalid parent" });
        if (node.parent === g.id) o.selected = true;
        return o;
      }));
    pSel.onchange = function () {
      if (!canMoveCategory(node.id, pSel.value, state.nodes)) {
        pSel.value = node.parent;
        pSel.setCustomValidity("Cannot move here: 32 tiers maximum depth or invalid parent.");
        pSel.reportValidity();
        return;
      }
      pSel.setCustomValidity("");
      node.parent = pSel.value;
      const target = byId(pSel.value);
      if (target) {
        node.style = target.id === "ROOT" ? "none" : canonicalColorKey(target.style);
      }
      persist();
      render();
    };
    coreBox.appendChild(labeled("Move under parent group", pSel));
  }
  wrap.appendChild(coreBox);
  wrap.appendChild(trackerEditor(node));

  const tagList = h("datalist", { id: "knownTags" }, allTags().map(function (t) {
    return h("option", { value: t });
  }));
  const tagIn = h("input", { class: "grow", list: "knownTags", placeholder: "Type tag (e.g. abs-safe, urgent, spares)" });
  const activeTags = h("div", { class: "tag-row" }, node.tags.map(function (t, i) {
    return h("span", { class: "tag-chip" }, Array.of(
      "#" + t,
      h("button", { text: "x", onclick: function () { node.tags.splice(i, 1); persist(); render(); } })
    ));
  }));
  function addTag() {
    const clean = tagIn.value.trim().replace(/^#+/, "");
    if (!clean) return;
    if (!node.tags.includes(clean)) node.tags.push(clean);
    tagIn.value = "";
    persist();
    render();
  }
  tagIn.onkeydown = function (e) { if (e.key === "Enter") addTag(); };
  wrap.appendChild(h("div", { class: "card-box" }, Array.of(
    h("h3", { text: "Dynamic Tags" }),
    activeTags,
    tagList,
    h("div", { class: "row" }, Array.of(tagIn, h("button", { class: "primary", text: "Add Tag", onclick: addTag })))
  )));

  const notesIn = h("textarea", { rows: "5", placeholder: "Build notes, print settings, wiring details, clearance checks..." });
  notesIn.value = node.notes || "";
  notesIn.oninput = function () { node.notes = notesIn.value; persist(); };
  wrap.appendChild(h("div", { class: "card-box" }, Array.of(
    h("h3", { text: "Notes (auto-saves as you type)" }),
    notesIn
  )));

  const grid = h("div", { class: "grid-2" });
  const spK = h("input", { class: "grow", placeholder: "Spec name (e.g. Bore)" });
  const spV = h("input", { class: "grow", placeholder: "Value (e.g. 5 mm)" });
  const specBox = h("div", { class: "card-box" }, Array.of(h("h3", { text: "Specific Specs" })));
  node.specs.forEach(function (sp, i) {
    specBox.appendChild(h("div", { class: "item-row" }, Array.of(
      h("span", { text: sp.k + ": " + sp.v }),
      h("button", { text: "x", onclick: function () { node.specs.splice(i, 1); persist(); render(); } })
    )));
  });
  specBox.appendChild(h("div", { class: "row" }, Array.of(
    spK, spV,
    h("button", {
      text: "Add",
      onclick: function () {
        if (!spK.value.trim() || !spV.value.trim()) return;
        node.specs.push({ k: spK.value.trim(), v: spV.value.trim() });
        persist();
        render();
      }
    })
  )));
  grid.appendChild(specBox);

  grid.appendChild(renderLinkEditor("Buy Links", node, "buyLinks"));
  grid.appendChild(renderLinkEditor("Docs and References", node, "docs"));

  const newTitle = h("input", { class: "subcategory-add-input", placeholder: "New subcategory name" });
  const addError = categoryAddError(node.id, state.nodes);
  const childControls = h("div", { class: "subcategory-header-controls" }, Array.of(
    h("div", { class: "subcategory-add-row" }, Array.of(
      newTitle,
      h("button", {
        class: "primary",
        text: "Add Category",
        disabled: Boolean(addError),
        title: addError || "Add a category to this page",
        onclick: function () {
          const t = newTitle.value.trim();
          if (!t) return;
          if (categoryAddError(node.id, state.nodes)) return;
          node.kind = "group";
          const id = "ITEM_" + Math.random().toString(36).slice(2, 7).toUpperCase();
          const scheme = node.id === "ROOT" ? "none" : canonicalColorKey(node.style);
          state.nodes.push(n(id, node.id, t, scheme, "part"));
          persist();
          render();
        }
      })
    ))
  ));
  if (addError) childControls.appendChild(h("span", { class: "muted", text: addError }));
  if (node.id !== "ROOT") {
    childControls.appendChild(h("button", {
      class: "danger",
      text: "Delete this page and children",
      onclick: async function () {
        await removeNodeAssets(null, node);
        for (const child of descendantsOf(node.id)) {
          await removeNodeAssets(null, child);
        }
        const drop = new Set(Array.of(node.id).concat(descendantsOf(node.id).map(function (d) { return d.id; })));
        const fb = node.parent || "ROOT";
        state.nodes = state.nodes.filter(function (x) { return !drop.has(x.id); });
        focusId = fb;
        persist();
        render();
      }
    }));
  }
  wrap.appendChild(grid);
  const kids = childrenOf(node.id).filter(matchesSearch);
  wrap.appendChild(renderNextViews(kids, childControls));

  wrap.appendChild(renderPhotoEditor(node));
  return wrap;
}
// End of project-editor.js
//-------------------------

registerHelp({
  id: "editing", title: "Editing a category", order: 25,
  paragraphs: ["Open a category and use its Edit Mode button. If Edit Mode is locked, the same button prompts for the edit password. The Project trackers box edits values for that category only; totals and breakdown navigation are reserved for View Mode."],
  items: ["Title, tags, notes, specifications, buy links, documents, photos, and tracker values can be edited on the category page. Notes save as you type; other fields save when changed.", "Subcategories are added directly from the Subcategories header. New entries start as simple parts and the system treats them as groups after children are added. A parent can have 32 direct children; Root is Tier 0 and the maximum depth is Tier 32.", "Move under parent group prevents cycles and moves that would push descendants beyond Tier 32. The delete action on a category page is separate from the Outline delete preview."],
  links: [{ id: "outline", label: "Outline editing" }, { id: "trackers", label: "Trackers and breakdown" }, { id: "storage", label: "Saving and portability" }]
});
