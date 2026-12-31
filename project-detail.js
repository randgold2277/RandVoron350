// Start of project-detail.js
//
function renderDetailView(node) {
  const pal = colorScheme(node.style);
  const wrap = h("div", { class: "overview-wrap" });
  const hero = h("div", { class: "hero" }, [
    h("div", { class: "hero-top" }, [
      h("h2", { text: node.title }),
      trackerBubbles(node, false)
    ])
  ]);
  hero.style.setProperty("--hero-fill", pal.fill);
  hero.style.setProperty("--hero-stroke", pal.stroke);
  hero.style.setProperty("--hero-ink", pal.ink);
  inheritedTags(node).forEach(function (tag) {
    hero.appendChild(h("button", { class: "tag-chip", text: "#" + tag, onclick: function (event) {
      event.stopPropagation(); navigateTo("ROOT", false, "view", false); query = tag; document.getElementById("search").value = tag;
    } }));
  });
  wrap.appendChild(hero);

  const grid = h("div", { class: "grid-2" });
  const specs = h("div", { class: "card-box" }, [h("h3", { text: "Specific Specs" })]);
  if (node.specs.length) node.specs.forEach(function (spec) {
    specs.appendChild(h("div", { class: "item-row" }, [h("strong", { text: spec.k }), h("span", { text: spec.v })]));
  });
  else specs.appendChild(h("div", { class: "muted", text: "No specs yet." }));
  grid.appendChild(specs);
  grid.appendChild(h("div", { class: "card-box" }, [
    h("h3", { text: "Notes" }),
    h("p", { class: "notes-body", text: node.notes && node.notes.trim() ? node.notes : "No notes added yet." })
  ]));
  grid.appendChild(readOnlyLinks("Buy Links", node.buyLinks, "No buy links saved yet."));
  grid.appendChild(readOnlyLinks("Docs and References", node.docs, "No docs saved yet."));
  wrap.appendChild(grid);
  wrap.appendChild(renderPhotoScopeCard(node));
  return wrap;
}

function readOnlyLinks(title, items, emptyMessage) {
  const box = h("div", { class: "card-box" }, [h("h3", { text: title })]);
  if (!items.length) box.appendChild(h("div", { class: "muted", text: emptyMessage }));
  else items.forEach(function (item) {
    box.appendChild(h("div", { class: "item-row" }, [
      h("a", { href: isManagedAssetUrl(item.url) ? item.url : normalizeWebUrl(item.url), target: "_blank", rel: "noopener", text: item.label || item.url })
    ]));
  });
  return box;
}

function renderPhotoScopeCard(node) {
  const getEntries = function () {
    let entries = (node.photos || []).map(function (src) { const photo = resolvePhoto(src); return { src: photo.src, label: photo.entry ? photo.label : node.title }; });
    if (allPhotosEnabled(node)) entries = [node].concat(descendantsOf(node.id)).reduce(function (out, item) {
      (item.photos || []).forEach(function (src) { const photo = resolvePhoto(src); out.push({ src: photo.src, label: photo.entry ? photo.label : item.title }); });
      return out;
    }, []);
    return entries;
  };
  let entries = getEntries();
  const card = h("div", { class: "card-box photo-scope-card" });
  const header = renderPhotoHeader(node);
  const toggleControl = renderPhotoInheritanceToggle(node, function () {
    entries = getEntries();
    refreshGallery();
  });
  header.appendChild(toggleControl);
  card.appendChild(header);
  const gallery = h("div", { class: "gallery" });
  card.appendChild(gallery);
  function refreshGallery() {
    while (gallery.firstChild) gallery.removeChild(gallery.firstChild);
    entries.forEach(function (entry, i) {
      if (!entry.src) {
        gallery.appendChild(h("div", { class: "muted", text: "Photo unavailable: " + entry.label }));
        return;
      }
      function openPhoto(event) {
        event.stopPropagation();
        openPhotoViewer(entries.map(function (item) { return item.src; }), i, node.title, node);
      }
      const image = h("img", {
        src: entry.src, alt: entry.label, tabindex: "0", role: "button",
        "aria-label": "Open photo: " + entry.label, onclick: openPhoto
      });
      image.onkeydown = function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPhoto(event);
        }
      };
      gallery.appendChild(h("div", { class: "photo-tile" }, [image]));
    });
    if (!entries.length) gallery.appendChild(h("div", { class: "muted", text: "No photos in this scope." }));
  }
  refreshGallery();
  return card;
}
// End of project-detail.js
//-------------------------

registerHelp({
  id: "categories", title: "Categories and parts", order: 20,
  paragraphs: ["A category can contain other categories or parts. Its detail page shows specifications, notes, buy links, documents, photos, and tracker totals. The large title is informational; use children, breadcrumbs, Back, or tracker bubbles to navigate."],
  items: ["Parents total their own recorded values plus descendants. Tags from descendants are inherited and can be used to return to a filtered Home view.", "The Photos section shows direct photos unless Include photos from child pages is enabled. That toggle is tab-scoped and resets when the tab closes.", "Add/View Photos opens the shared Photos page from either View or Edit Mode; locked editing prompts for sign-in. Directly assigned photos include their Cloudinary tags in project search."],
  links: [{ id: "editing", label: "Editing a category" }, { id: "photos", label: "Photos and files" }, { id: "trackers", label: "Trackers and breakdown" }]
});
