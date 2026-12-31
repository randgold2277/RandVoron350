// Start of asset-editor.js
//
// Asset controls for linked project folders.
function renderLinkEditor(title, node, key) {
  const labelInput = h("input", { class: "grow", placeholder: "Label / vendor" });
  const urlInput = h("input", { class: "grow", placeholder: "https://..." });
  const box = h("div", { class: "card-box" }, Array.of(h("h3", { text: title })));
  node[key].forEach(function (item, index) {
    box.appendChild(h("div", { class: "item-row" }, Array.of(
      h("a", {
        href: isManagedAssetUrl(item.url) ? item.url : normalizeWebUrl(item.url),
        target: "_blank",
        rel: "noopener",
        text: item.label || item.url
      }),
      h("button", {
        text: "x",
        onclick: async function () {
          await removeManagedAsset(null, item.url);
          node[key].splice(index, 1);
          persist();
          render();
        }
      })
    )));
  });
  box.appendChild(h("div", { class: "row" }, Array.of(
    labelInput,
    urlInput,
    h("button", {
      text: "Add",
      onclick: function () {
        const url = normalizeWebUrl(urlInput.value);
        if (!url) return;
        node[key].push({ label: labelInput.value.trim() || url, url: url });
        persist();
        render();
      }
    })
  )));
  if (key !== "docs") return box;
  const fileInput = h("input", { type: "file", multiple: true });
  fileInput.onchange = function () {
    if (!fileInput.files.length) return;
    Promise.all(Array.from(fileInput.files).map(function (file) {
      return saveManagedAsset(null, node, "files", file).then(function (url) {
        return { label: file.name, url: url };
      });
    })).then(function (items) {
      items.forEach(function (item) { node.docs.push(item); });
      persist();
      render();
    }).catch(function (error) { alert(error.message || "Could not save the files."); });
  };
  box.appendChild(h("div", { class: "row" }, Array.of(fileInput)));
  return box;
}

function renderPhotoEditor(node) {
  const inheritControl = renderPhotoInheritanceToggle(node);
  const gallery = h("div", { class: "gallery" }, node.photos.map(function (src, index) {
    const photo = resolvePhoto(src);
    return h("div", { class: "photo-tile" }, Array.of(
      photo.src ? h("img", { src: photo.src, alt: photo.label }) : h("span", { class: "muted", text: "Photo unavailable" }),
      h("button", {
        text: "x",
        onclick: function () {
          node.photos.splice(index, 1);
          persist();
          render();
        }
      })
    ));
  }));
  return h("div", { class: "card-box" }, Array.of(
    h("div", { class: "photo-card-header photo-edit-header" }, [
      h("div", { class: "photo-title-actions" }, [
        h("h3", { class: "photo-scope-title", text: "Photos" }),
        h("button", {
          class: "primary photo-add-button",
          text: "Add/View Photos",
          onclick: function () { openPhotoLibrary(node); }
        })
      ]),
      inheritControl
    ]),
    gallery
  ));
}
// End of asset-editor.js
//-----------------------

registerHelp({
  id: "assets", title: "Links and file inputs", order: 60,
  paragraphs: ["Buy Links and Docs and References accept labeled URLs. A URL without a scheme is treated as HTTPS. Docs also accept uploaded files."],
  items: ["Use Add/View Photos next to the Photos heading to open the shared Photos page. The x button only unlinks a photo from this category; deleting the Cloudinary source requires a shared upload password.", "Uploaded documents are associated with the current category. The Photos toggle for child pages is available in View and Edit Mode and is separate from file uploads."],
  links: [{ id: "photos", label: "Photos and whiteboard" }, { id: "storage", label: "Saving and portability" }]
});
