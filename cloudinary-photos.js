const CLOUDINARY_PHOTO_API = "/api/photos";
const CLOUDINARY_AUTH_KEY = projectStorageKey("voron_cloudinary_upload_token");
const CLOUDINARY_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function photoBlob(source) {
  if (!String(source || "").startsWith("data:")) return null;
  const parts = source.split(",");
  const mimeMatch = parts[0].match(/data:([^;]+)/);
  if (!mimeMatch || parts.length < 2) return null;
  const bytes = parts[0].includes(";base64") ? atob(parts[1]) : decodeURIComponent(parts[1]);
  const data = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i);
  return new Blob([data], { type: mimeMatch[1] });
}

async function cloudinaryRequest(action, options) {
  const settings = options || {};
  const query = settings.method === "POST" ? "" : "?action=" + encodeURIComponent(action) +
    (settings.cursor ? "&cursor=" + encodeURIComponent(settings.cursor) : "");
  const headers = { "Accept": "application/json" };
  if (settings.token) headers.Authorization = "Bearer " + settings.token;
  if (settings.method === "POST") headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(CLOUDINARY_PHOTO_API + query, {
      method: settings.method || "GET",
      headers: headers,
      body: settings.method === "POST" ? JSON.stringify(Object.assign({ action: action }, settings.body || {})) : undefined
    });
  } catch (error) {
    throw new Error("The Cloudinary photo service is unavailable. Confirm the site is deployed with Cloudflare Pages Functions.");
  }
  let payload = null;
  try { payload = await response.json(); } catch (error) {}
  if (!response.ok) {
    const message = response.status === 404
      ? "The Cloudflare photo API is not available here. Deploy through Git-connected Cloudflare Pages with the functions/api directory."
      : (payload && payload.error ? payload.error : "Cloudinary photo request failed.");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function savedCloudinaryToken() {
  const raw = sessionStorage.getItem(CLOUDINARY_AUTH_KEY);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved && saved.token && Number(saved.expiresAt) > Date.now()) return saved.token;
  } catch (error) {}
  sessionStorage.removeItem(CLOUDINARY_AUTH_KEY);
  return null;
}

async function authenticateCloudinaryPhotos() {
  const existing = savedCloudinaryToken();
  if (existing) return existing;
  return requestSharedPhotoAuthorization();
}

let sharedPhotoAuthResolver = null;
function requestSharedPhotoAuthorization() {
  if (sharedPhotoAuthResolver) return sharedPhotoAuthResolver.promise;
  let resolve;
  let reject;
  const promise = new Promise(function (res, rej) { resolve = res; reject = rej; });
  sharedPhotoAuthResolver = { promise: promise, resolve: resolve, reject: reject };
  setAuthFields("Authorize Shared Photos & Sync", ["sharedPhotoPassword"], "shared");
  document.getElementById("editAuthModal").hidden = false;
  document.getElementById("sharedPhotoPassword").focus();
  return promise;
}

async function completeSharedPhotoAuthorization(password) {
  const result = await cloudinaryRequest("session", {
    method: "POST",
    body: { password: password }
  });
  sessionStorage.setItem(CLOUDINARY_AUTH_KEY, JSON.stringify({
    token: result.token,
    expiresAt: Number(result.expiresAt)
  }));
  const pending = sharedPhotoAuthResolver;
  sharedPhotoAuthResolver = null;
  if (pending) pending.resolve(result.token);
  return result.token;
}

function cancelSharedPhotoAuthorization() {
  const pending = sharedPhotoAuthResolver;
  sharedPhotoAuthResolver = null;
  if (pending) {
    const error = new Error("Shared photo and project authorization was cancelled.");
    error.userActionRequired = true;
    pending.reject(error);
  }
}

async function requirePhotoEditAccess() {
  if (!isEditUnlocked() || mode !== "edit") {
    photoLibraryUnlockRequested = true;
    openEditAuth();
    const error = new Error("Unlock Edit Mode to continue.");
    error.userActionRequired = true;
    throw error;
  }
  return authenticateCloudinaryPhotos();
}

function cloudinaryThumbnailUrl(url) {
  return String(url || "").replace("/upload/", "/upload/c_fill,w_480,h_320,q_auto:good,f_auto/");
}

function cloudinaryDownloadUrl(url) {
  return String(url || "").replace("/upload/", "/upload/fl_attachment/");
}

function cloudinaryFileName(photo) {
  return ((photo.alias || photo.filename || photo.publicId || "project-photo").split("/").pop()) + "." + String(photo.format || "jpg");
}

function cloudinaryPhotoMeta(photo) {
  const dimensions = photo.width && photo.height ? photo.width + " × " + photo.height : "dimensions unavailable";
  const size = photo.bytes ? Math.max(1, Math.round(photo.bytes / 1024)) + " KB" : "size unavailable";
  const created = photo.createdAt ? new Date(photo.createdAt).toLocaleDateString() : "date unavailable";
  return dimensions + " · " + size + " · " + created;
}

function openCloudinaryImagePreview(photo) {
  const existing = document.getElementById("cloudinaryImagePreview");
  if (existing) existing.remove();
  const overlay = h("div", { id: "cloudinaryImagePreview", class: "cloudinary-image-preview", role: "dialog", "aria-label": "Photo preview" });
  const panel = h("div", { class: "cloudinary-image-preview-panel" });
  panel.appendChild(h("button", {
    class: "cloudinary-image-preview-close",
    text: "×",
    "aria-label": "Close photo preview",
    onclick: function () { overlay.remove(); }
  }));
  panel.appendChild(h("img", { src: photo.url, alt: cloudinaryDisplayName(photo) }));
  panel.appendChild(h("strong", { text: cloudinaryDisplayName(photo) }));
  overlay.appendChild(panel);
  overlay.addEventListener("pointerdown", function (event) {
    if (event.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}

function cloudinaryDisplayName(photo) {
  return photo.alias || photo.filename || photo.publicId.split("/").pop() || "Photo";
}

function cloudinaryReference(photo) {
  const entry = registerCloudinaryPhoto(photo);
  return "photo:" + entry.id;
}

async function updateCloudinaryPhoto(photo, changes) {
  const token = await requirePhotoEditAccess();
  const result = await cloudinaryRequest("update", {
    method: "POST",
    token: token,
    body: Object.assign({ publicId: photo.publicId }, changes || {})
  });
  photo.alias = result.alias || photo.alias || "";
  photo.tags = result.tags || photo.tags || [];
  const entry = registerCloudinaryPhoto(photo);
  entry.name = photo.alias || photo.filename || entry.name;
  entry.tags = photo.tags;
  persist();
  return photo;
}

async function assignCloudinaryPhotos(node, photos) {
  if (!node || !photos.length) return;
  for (const photo of photos) {
    await updateCloudinaryPhoto(photo, { tag: node.title });
    const reference = cloudinaryReference(photo);
    if (!node.photos) node.photos = [];
    if (!node.photos.includes(reference)) node.photos.push(reference);
  }
  persist();
}

async function uploadCloudinaryPhotos(files, optimize, node) {
  if (!files.length) return [];
  files.forEach(function (file) {
    if (!file.type.startsWith("image/")) throw new Error(file.name + " is not an image.");
    if (file.size > CLOUDINARY_MAX_UPLOAD_BYTES) throw new Error(file.name + " is larger than 10 MB.");
  });
  const token = await requirePhotoEditAccess();
  const uploadConfig = await cloudinaryRequest("signature", {
    method: "POST",
    token: token,
    body: { optimize: optimize !== false }
  });
  const uploaded = [];
  for (const file of files) {
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", uploadConfig.apiKey);
    form.append("timestamp", String(uploadConfig.timestamp));
    form.append("folder", uploadConfig.folder);
    if (uploadConfig.transformation) form.append("transformation", uploadConfig.transformation);
    form.append("signature", uploadConfig.signature);
    const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(uploadConfig.cloudName) + "/image/upload", {
      method: "POST",
      body: form
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : "Cloudinary rejected " + file.name + ".");
    uploaded.push({
      publicId: result.public_id,
      filename: result.original_filename || file.name.replace(/\.[^.]+$/, ""),
      format: result.format,
      url: result.secure_url,
      width: result.width,
      height: result.height,
      bytes: result.bytes,
      createdAt: result.created_at,
      tags: result.tags || [],
      alias: ""
    });
  }
  if (node) await assignCloudinaryPhotos(node, uploaded);
  return uploaded;
}

async function deleteCloudinaryPhoto(photo) {
  if (!window.confirm("Delete " + cloudinaryDisplayName(photo) + " from Cloudinary and unlink it from every photo block? This cannot be undone.")) return false;
  const token = await requirePhotoEditAccess();
  await cloudinaryRequest("delete", {
    method: "POST",
    token: token,
    body: { publicId: photo.publicId }
  });
  const references = new Set((state.photoLibrary || []).filter(function (entry) {
    return entry.cloudinaryId === photo.publicId;
  }).map(function (entry) { return "photo:" + entry.id; }));
  state.photoLibrary = (state.photoLibrary || []).filter(function (entry) {
    return entry.cloudinaryId !== photo.publicId;
  });
  state.nodes.forEach(function (node) {
    node.photos = (node.photos || []).filter(function (reference) {
      return reference !== photo.url && !references.has(reference);
    });
  });
  persist();
  return true;
}

function renderPhotoHeader(node) {
  return h("div", { class: "photo-card-header photo-card-header-compact" }, [
    h("h3", { class: "photo-scope-title", text: "Photos" }),
    h("button", {
      class: "primary photo-add-button",
      text: "Add/View Photos",
      onclick: function () { openPhotoLibrary(node); }
    })
  ]);
}

function renderPhotoInheritanceToggle(node, onChange) {
  const toggleName = "Include photos from child pages";
  const toggle = h("input", { type: "checkbox", class: "all-photos-checkbox", "aria-label": toggleName });
  toggle.checked = allPhotosEnabled(node);
  toggle.onchange = function () {
    setAllPhotosEnabled(node, toggle.checked);
    if (onChange) onChange(toggle.checked);
    else render();
  };
  return h("div", { class: "photo-scope-toggle" }, [
    h("span", { class: "photo-scope-toggle-name", text: toggleName }),
    h("label", { class: "bubble-switch" }, [toggle, h("span", { class: "bubble-switch-track" })])
  ]);
}

function closePhotoLibrary() {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () { closePhotoLibrary(); });
    return;
  }
  const target = photoLibraryReturn || { focusId: "ROOT", rootDetailOpen: false, mode: "view" };
  photoLibraryOpen = false;
  photoLibraryTargetId = null;
  navigateTo(target.focusId, target.rootDetailOpen, target.mode, target.indexOpen);
}

function openPhotoLibrary(node) {
  if (sharedProjectDirty && !photoLibraryOpen) {
    guardDirtyNavigation(function () { openPhotoLibrary(node); });
    return;
  }
  if (node && !isEditUnlocked()) {
    photoLibraryUnlockRequested = true;
    photoLibraryUnlockTargetId = node && node.id;
    openEditAuth();
    return;
  }
  if (!photoLibraryOpen) {
    photoLibraryReturn = {
      focusId: focusId,
      rootDetailOpen: rootDetailOpen,
      mode: mode,
      indexOpen: indexOpen
    };
  }
  photoLibraryTargetId = node ? node.id : null;
  if (node) mode = "edit";
  photoLibraryOpen = true;
  pushScreen();
  render();
}

async function loadAllCloudinaryPhotos() {
  const photos = [];
  let cursor = "";
  do {
    const result = await cloudinaryRequest("list", { cursor: cursor });
    photos.push.apply(photos, result.photos);
    cursor = result.nextCursor || "";
  } while (cursor);
  return photos;
}

function renderPhotoLibraryPage() {
  const editable = isEditUnlocked() && mode === "edit";
  let target = byId(photoLibraryTargetId);
  let photos = [];
  const selected = new Set();
  let sort = "recent";
  let tag = "";
  const wrap = h("div", { class: "overview-wrap photo-library-page" });
  const targetText = h("p", {
    class: "muted",
    text: target ? "Select one or more photos to add to " + target.title + "." : "Choose a destination page below to add selected photos, or use this page to manage the shared library."
  });
  const header = h("div", { class: "photo-library-page-header" }, [
    h("div", {}, [
      h("h1", { text: "Photos" }),
      targetText
    ])
  ]);
  wrap.appendChild(header);

  const toolbar = h("div", { class: "card-box photo-library-toolbar" });
  const upload = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
  const optimize = h("input", { type: "checkbox", checked: true, "aria-label": "Optimize uploaded photos" });
  const sortSelect = h("select", { "aria-label": "Sort photos" });
  [["recent", "Most recently uploaded"], ["oldest", "Oldest first"], ["largest", "Largest first"], ["smallest", "Smallest first"], ["name", "Name"]].forEach(function (item) {
    sortSelect.appendChild(h("option", { value: item[0], text: item[1] }));
  });
  const tagSelect = h("select", { "aria-label": "Filter by tag" }, [h("option", { value: "", text: "All tags" })]);
  const targetSelect = h("select", { "aria-label": "Photo destination page" });
  targetSelect.appendChild(h("option", { value: "", text: "Choose a page" }));
  state.nodes.forEach(function (node) {
    const option = h("option", { value: node.id, text: node.title });
    option.selected = Boolean(target && target.id === node.id);
    targetSelect.appendChild(option);
  });
  const count = h("span", { class: "muted" });
  const selectButton = h("button", { class: "primary", disabled: !target, text: "Add selected photos" });
  const toolbarItems = [
    labeled("Sort", sortSelect),
    labeled("Tag", tagSelect),
    count,
  ];
  if (editable) {
    toolbarItems.unshift(
      h("button", { class: "primary", text: "Upload photos", onclick: function () { upload.click(); } }),
      h("label", { class: "photo-optimize-toggle" }, [optimize, h("span", { text: "Optimize uploads (2560 px)" })])
    );
    toolbarItems.splice(toolbarItems.length - 1, 0, labeled("Add to page", targetSelect), selectButton, upload);
  }
  toolbar.appendChild(h("div", { class: "row photo-library-toolbar-row" + (editable ? "" : " view-only") }, toolbarItems));
  wrap.appendChild(toolbar);
  const grid = h("div", { class: "photo-library-grid" });
  grid.appendChild(h("p", { class: "muted", text: "Loading photos..." }));
  wrap.appendChild(grid);

  function displayPhotos() {
    const filtered = photos.filter(function (photo) { return !tag || (photo.tags || []).includes(tag); });
    filtered.sort(function (left, right) {
      if (sort === "oldest") return new Date(left.createdAt) - new Date(right.createdAt);
      if (sort === "largest") return (right.bytes || 0) - (left.bytes || 0);
      if (sort === "smallest") return (left.bytes || 0) - (right.bytes || 0);
      if (sort === "name") return cloudinaryDisplayName(left).localeCompare(cloudinaryDisplayName(right));
      return new Date(right.createdAt) - new Date(left.createdAt);
    });
    count.textContent = filtered.length + " photo" + (filtered.length === 1 ? "" : "s") + (selected.size ? " · " + selected.size + " selected" : "");
    selectButton.disabled = !editable || !target || !selected.size;
    selectButton.textContent = selected.size ? "Add selected (" + selected.size + ")" : "Add selected photos";
    grid.innerHTML = "";
    filtered.forEach(function (photo) {
      const isSelected = selected.has(photo.publicId);
      const card = h("div", { class: "card-box cloudinary-photo-card" + (isSelected ? " selected" : "") });
      function toggleSelection() {
        if (!selected.has(photo.publicId)) selected.add(photo.publicId);
        else selected.delete(photo.publicId);
        displayPhotos();
      }
      card.onclick = function (event) {
        if (event.target.closest("button, a, input, .cloudinary-photo-name-editor")) return;
        if (event.target.tagName === "IMG") {
          openCloudinaryImagePreview(photo);
          return;
        }
        if (editable) toggleSelection();
      };
      const imageWrap = h("div", { class: "cloudinary-photo-select" }, [
        h("img", {
          src: cloudinaryThumbnailUrl(photo.url),
          alt: cloudinaryDisplayName(photo),
          loading: "lazy",
          tabindex: "0",
          role: "button",
          "aria-label": "Open photo preview: " + cloudinaryDisplayName(photo)
        })
      ]);
      imageWrap.querySelector("img").onkeydown = function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openCloudinaryImagePreview(photo);
        }
      };
      card.appendChild(imageWrap);
      const name = h(editable ? "button" : "span", {
        class: "cloudinary-photo-name",
        text: cloudinaryDisplayName(photo),
        title: editable ? "Rename photo" : ""
      });
      if (editable) name.onclick = function () {
        const row = h("div", { class: "cloudinary-photo-name-editor" });
        const input = h("input", {
          type: "text",
          value: cloudinaryDisplayName(photo),
          "aria-label": "Photo display name",
          maxlength: "120"
        });
        let saving = false;
        async function save() {
          const alias = input.value.trim();
          if (!alias || saving) return;
          saving = true;
          try {
            await updateCloudinaryPhoto(photo, { alias: alias });
            displayPhotos();
          } catch (error) {
            saving = false;
            if (!error.userActionRequired) alert(error.message || "Could not rename the photo.");
          }
        }
        function cancel() {
          row.replaceWith(name);
        }
        const saveButton = h("button", { class: "primary", text: "✓", title: "Save photo name", "aria-label": "Save photo name", onclick: save });
        const cancelButton = h("button", { text: "×", title: "Cancel rename", "aria-label": "Cancel rename", onclick: cancel });
        input.onkeydown = function (event) {
          if (event.key === "Enter") save();
          if (event.key === "Escape") cancel();
        };
        row.appendChild(input);
        row.appendChild(saveButton);
        row.appendChild(cancelButton);
        name.replaceWith(row);
        input.focus();
        input.select();
      };
      card.appendChild(name);
      card.appendChild(h("span", { class: "muted", text: cloudinaryPhotoMeta(photo) }));
      const tagControls = h("div", { class: "photo-library-tag-controls" });
      if (photo.tags && photo.tags.length) {
        photo.tags.forEach(function (item) {
          const tag = h("span", { class: "photo-library-tag", tabindex: "0", text: item });
          const remove = editable ? h("button", {
            type: "button",
            class: "photo-library-tag-remove",
            text: "×",
            title: "Remove tag " + item,
            "aria-label": "Remove tag " + item,
            onclick: async function (event) {
              event.stopPropagation();
              try {
                await updateCloudinaryPhoto(photo, { removeTag: item });
                refreshTagOptions();
                displayPhotos();
              } catch (error) {
                if (!error.userActionRequired) alert(error.message || "Could not remove the photo tag.");
              }
            }
          }) : null;
          if (remove) tag.appendChild(remove);
          tagControls.appendChild(tag);
        });
      }
      if (editable) tagControls.appendChild(h("button", {
        class: "photo-tag-add",
        text: "+ Tag",
        onclick: function (event) {
          event.stopPropagation();
          const addButton = event.currentTarget;
          const editor = h("span", { class: "photo-tag-editor" });
          const input = h("input", {
            type: "text",
            placeholder: "Tag name",
            "aria-label": "New photo tag",
            maxlength: "60"
          });
          let saving = false;
          async function save() {
            const clean = input.value.trim().replace(/^#+/, "");
            if (!clean || saving) return;
            saving = true;
            try {
              await updateCloudinaryPhoto(photo, { tag: clean });
              refreshTagOptions();
              displayPhotos();
            } catch (error) {
              saving = false;
              if (!error.userActionRequired) alert(error.message || "Could not add the photo tag.");
            }
          }
          function cancel() { editor.replaceWith(addButton); }
          input.onkeydown = function (keyEvent) {
            if (keyEvent.key === "Enter") save();
            if (keyEvent.key === "Escape") cancel();
          };
          editor.appendChild(input);
          editor.appendChild(h("button", { type: "button", text: "✓", "aria-label": "Save photo tag", onclick: save }));
          editor.appendChild(h("button", { type: "button", text: "×", "aria-label": "Cancel photo tag", onclick: cancel }));
          addButton.replaceWith(editor);
          input.focus();
        }
      }));
      card.appendChild(tagControls);
      const actions = h("div", { class: "cloudinary-photo-actions" });
      if (editable) actions.appendChild(h("button", {
        text: isSelected ? "Selected" : "Select",
        class: isSelected ? "primary" : "",
        onclick: function (event) { event.stopPropagation(); toggleSelection(); }
      }));
      actions.appendChild(h("a", {
        class: "button", href: cloudinaryDownloadUrl(photo.url), download: cloudinaryFileName(photo),
        target: "_blank", rel: "noopener", text: "Download"
      }));
      if (editable) actions.appendChild(h("button", {
        class: "danger",
        text: "Delete",
        onclick: async function () {
          try {
            if (await deleteCloudinaryPhoto(photo)) {
              photos = photos.filter(function (item) { return item.publicId !== photo.publicId; });
              selected.delete(photo.publicId);
              refreshTagOptions();
              displayPhotos();
            }
          } catch (error) {
            if (!error.userActionRequired) alert(error.message || "Could not delete the photo.");
          }
        }
      }));
      card.appendChild(actions);
      grid.appendChild(card);
    });
    if (!filtered.length) grid.appendChild(h("p", { class: "muted", text: tag ? "No photos match this tag." : "No Cloudinary photos are available yet." }));
  }

  function refreshTagOptions() {
    const tags = Array.from(new Set(photos.reduce(function (out, photo) {
      return out.concat(photo.tags || []);
    }, []))).filter(Boolean).sort();
    tagSelect.innerHTML = "";
    tagSelect.appendChild(h("option", { value: "", text: "All tags" }));
    tags.forEach(function (item) {
      const option = h("option", { value: item, text: item });
      option.selected = item === tag;
      tagSelect.appendChild(option);
    });
  }

  sortSelect.onchange = function () { sort = sortSelect.value; displayPhotos(); };
  tagSelect.onchange = function () { tag = tagSelect.value; displayPhotos(); };
  targetSelect.onchange = function () {
    target = byId(targetSelect.value);
    photoLibraryTargetId = target ? target.id : null;
    targetText.textContent = target
      ? "Select one or more photos to add to " + target.title + "."
      : "Choose a destination page below to add selected photos, or use this page to manage the shared library.";
    displayPhotos();
  };
  selectButton.onclick = async function () {
    if (!editable) return;
    const chosen = photos.filter(function (photo) { return selected.has(photo.publicId); });
    try {
      await assignCloudinaryPhotos(target, chosen);
      closePhotoLibrary();
    } catch (error) {
      if (!error.userActionRequired) alert(error.message || "Could not add the selected photos.");
    }
  };
  upload.onchange = async function () {
    if (!editable) return;
    if (!upload.files.length) return;
    try {
      const uploaded = await uploadCloudinaryPhotos(Array.from(upload.files), optimize.checked, target);
      photos = uploaded.concat(photos);
      refreshTagOptions();
      displayPhotos();
    } catch (error) {
      if (!error.userActionRequired) alert(error.message || "Could not upload photos.");
    } finally {
      upload.value = "";
    }
  };

  loadAllCloudinaryPhotos().then(function (loaded) {
    photos = loaded;
    refreshTagOptions();
    displayPhotos();
  }).catch(function (error) {
    grid.innerHTML = "";
    grid.appendChild(h("p", { class: "muted", text: error.message || "Could not load Cloudinary photos." }));
  });
  return wrap;
}

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    const preview = document.getElementById("cloudinaryImagePreview");
    if (preview) {
      preview.remove();
      return;
    }
    if (photoLibraryOpen) closePhotoLibrary();
  }
});

registerHelp({
  id: "photos", title: "Photos and Cloudinary", order: 65,
  paragraphs: ["The Photos page is the shared Cloudinary upload and management library. Category photo blocks use Add/View Photos to open it in selection mode, while the Home header button opens the full library."],
  items: ["The library supports browsing, sorting, filtering, image previews, and downloads in View Mode. Use Edit Mode for upload, selection, assignment, rename, tagging, and deletion.", "Cards can be selected with the Select button or unused card space while editing; clicking the image always opens an enlarged preview. When opened from the global Photos button, choose a destination in Add to page before adding selected photos. Photo tags are read from Cloudinary and shown subtly on every card.", "Photos directly selected for a category are automatically tagged with that category name in Cloudinary. Merely displaying a child photo through Include photos from child pages does not add the parent tag.", "Use + Tag on a card to add custom Cloudinary tags. Photo tags from directly assigned photos participate in the global title/ID/tag search.", "Aliases are website display names; Cloudinary keeps the original public name stable. Rename from the photo name while in Edit Mode.", "Upload optimization is enabled by default and can be unchecked for one upload. Optimized images keep a 2560 px maximum edge and high automatic quality. Automatic format selection is applied at delivery rather than during upload.", "Upload, assignment, rename, tagging, deletion, and photo layout edits require Edit Mode plus the shared Cloudinary password. The temporary authorization remains active for the tab.", "The Add/View Photos button works in View or Edit Mode. If Edit Mode is locked, it opens the unlock dialog and switches the Photos page into Edit Mode."]
});
