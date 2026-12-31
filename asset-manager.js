// Start of asset-manager.js
//
function normalizeWebUrl(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^(https?:|mailto:|tel:)/i.test(text)) return text;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return text;
  return "https://" + text.replace(/^\/+/, "");
}

function sanitizeFolderName(value) {
  return String(value || "item")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60) || "item";
}

function assetCategory(node) {
  const title = String((node && node.title) || "").toLowerCase();
  if (title.includes("frame")) return "frame";
  if (title.includes("motion") || title.includes("stepper")) return "motion";
  if (title.includes("electronics")) return "electronics";
  if (title.includes("toolhead")) return "toolhead";
  if (title.includes("enclosure") || title.includes("air")) return "enclosure";
  if (title.includes("future") || title.includes("planned")) return "future-parts";
  return "other";
}

function assetCategoryNames(node) {
  const current = assetCategory(node);
  const previous = { electronics: ["elec"], toolhead: ["th"], enclosure: ["enc"], "future-parts": ["future", "not-installed"] };
  return [current].concat(previous[current] || []);
}

async function existingAssetCategory(assets, node) {
  for (const name of assetCategoryNames(node)) {
    try { return await assets.getDirectoryHandle(name); }
    catch (error) { if (error.name !== "NotFoundError") throw error; }
  }
  return assets.getDirectoryHandle(assetCategory(node), { create: true });
}

function assetNodeFolder(node) {
  return sanitizeFolderName(node.title) + "-" + sanitizeFolderName(node.id);
}

function isManagedAssetUrl(value) {
  return String(value || "").replace(/\\/g, "/").startsWith("assets/");
}

function photoIdFromSource(source) {
  let hash = 2166136261;
  const text = String(source || "");
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return "photo-" + (hash >>> 0).toString(36);
}

function photoExtension(source) {
  const match = String(source || "").match(/^data:image\/([a-z0-9+.-]+)[;,]/i);
  if (match) return match[1] === "jpeg" ? "jpg" : (match[1] === "svg+xml" ? "svg" : match[1]);
  const path = String(source || "").split("?")[0].match(/\.([a-z0-9]+)$/i);
  return path ? path[1].toLowerCase() : "jpg";
}

function normalizePhotoLibrary(data) {
  if (!Array.isArray(data.photoLibrary)) data.photoLibrary = [];
  const byId = new Map(data.photoLibrary.map(function (entry) { return [entry.id, entry]; }));
  const bySource = new Map(data.photoLibrary.map(function (entry) { return [entry.src, entry]; }));
  data.nodes.forEach(function (node) {
    node.photos = (node.photos || []).map(function (source) {
      if (String(source).startsWith("photo:")) return source;
      let entry = bySource.get(source);
      if (!entry) {
        const id = photoIdFromSource(source);
        entry = { id: id, name: String(source).startsWith("data:") ? "Photo" : (String(source).split("/").pop().split("?")[0] || "Photo"), src: source, path: String(source).startsWith("assets/") ? source : null };
        if (String(source).startsWith("data:image/")) entry.path = "assets/photos/" + id + "." + photoExtension(source);
        data.photoLibrary.push(entry);
        byId.set(id, entry);
        bySource.set(source, entry);
      }
      return "photo:" + entry.id;
    });
  });
  return data;
}

function photoLibraryEntry(source) {
  if (!String(source || "").startsWith("photo:")) return null;
  return (state.photoLibrary || []).find(function (entry) { return entry.id === source.slice(6); }) || null;
}

function registerCloudinaryPhoto(photo) {
  if (!state.photoLibrary) state.photoLibrary = [];
  let entry = state.photoLibrary.find(function (item) {
    return item.cloudinaryId === photo.publicId || item.src === photo.url;
  });
  if (!entry) {
    entry = {
      id: photoIdFromSource(photo.publicId || photo.url),
      cloudinaryId: photo.publicId,
      name: photo.alias || photo.filename || "Photo",
      originalName: photo.filename || "",
      src: photo.url,
      path: null,
      tags: photo.tags || []
    };
    state.photoLibrary.push(entry);
  } else {
    entry.cloudinaryId = photo.publicId || entry.cloudinaryId;
    entry.name = photo.alias || entry.name || photo.filename || "Photo";
    entry.src = photo.url || entry.src;
    entry.tags = photo.tags || entry.tags || [];
  }
  return entry;
}

function resolvePhoto(source) {
  const entry = photoLibraryEntry(source);
  return entry ? { src: entry.src || entry.path, label: entry.name || "Photo", entry: entry } : { src: source, label: "Photo", entry: null };
}

async function saveManagedAsset(root, node, kind, file) {
  const dataUrl = await new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () { resolve(reader.result); };
    reader.onerror = function () { reject(reader.error); };
    reader.readAsDataURL(file);
  });
  try {
    const assets = await projectAssetRoot(true);
    const category = await existingAssetCategory(assets, node);
    const folder = await category.getDirectoryHandle(assetNodeFolder(node), { create: true });
    const kindFolder = await folder.getDirectoryHandle(kind, { create: true });
    const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
    const name = sanitizeFolderName(file.name.replace(/\.[^.]+$/, "")) + "-" + Date.now().toString(36) + ext;
    const handle = await kindFolder.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(file);
    await writable.close();
  } catch (error) {}
  return dataUrl;
}

async function removeManagedAsset(root, relativeUrl) {
  if (!isManagedAssetUrl(relativeUrl)) return;
  try {
    const parts = relativeUrl.replace(/\\/g, "/").split("/").slice(1);
    if (parts[0] !== projectStorageFolder()) return;
    parts.shift();
    const fileName = parts.pop();
    let dir = await projectAssetRoot(false);
    for (const part of parts) dir = await dir.getDirectoryHandle(part);
    await dir.removeEntry(fileName);
  } catch (error) {}
}

async function removeNodeAssets(root, node) {
  try {
    const assets = await projectAssetRoot(false);
    for (const name of assetCategoryNames(node)) {
      try {
        const category = await assets.getDirectoryHandle(name);
        await category.removeEntry(assetNodeFolder(node), { recursive: true });
      } catch (error) { if (error.name !== "NotFoundError") throw error; }
    }
  } catch (error) {}
}
// End of asset-manager.js
//------------------------

