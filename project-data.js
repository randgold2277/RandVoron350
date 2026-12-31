// Start of project-data.js
//
//Holds the palette, outline parser, state storage, and cost rollups:
const LEGACY_STORE_KEY = "voron_trident_350_project_v1";
const STORE_KEY = projectStorageKey(LEGACY_STORE_KEY);
const MAX_TIER_DEPTH = 32;
let outlineSourceWarning = "";

function n(id, parent, title, style, kind) {
  return {
    id: id,
    parent: parent,
    title: title,
    style: style,
    kind: kind || "part",
    price: null,
    shipping: null,
    timeHours: null,
    parts: null,
    tags: [],
    notes: "",
    specs: [],
    buyLinks: [],
    docs: [],
    photos: []
  };
}

function normalizeData(data) {
  const legacy = !data.version || data.version < 2;
  const previousTrackers = data.version < 3;
  data.version = 3;
  data.trackerSettings = normalizeTrackerSettings(data.trackerSettings);
  normalizePhotoLibrary(data);
  if (previousTrackers) {
    if (data.nodes.some(function (item) { return trackerNumber(item.timeHours) !== null; }) && !data.trackerSettings.added.includes("time")) data.trackerSettings.added.push("time");
    if (data.nodes.some(function (item) { return trackerNumber(item.parts, true) !== null; }) && !data.trackerSettings.added.includes("parts")) data.trackerSettings.added.push("parts");
  }
  data.nodes.forEach(function (item) {
    if (legacy && item.price === 0) item.price = null;
    item.price = trackerNumber(item.price);
    item.shipping = trackerNumber(item.shipping);
    item.timeHours = trackerNumber(item.timeHours);
    item.parts = trackerNumber(item.parts, true);
    if (item.trackerValues && typeof item.trackerValues === "object") {
      Object.keys(item.trackerValues).forEach(function (key) { item.trackerValues[key] = trackerNumber(item.trackerValues[key]); });
    }
    if (!Array.isArray(item.tags)) item.tags = [];
    if (!Array.isArray(item.specs)) item.specs = [];
    if (!Array.isArray(item.buyLinks)) item.buyLinks = [];
    if (!Array.isArray(item.docs)) item.docs = [];
    if (!Array.isArray(item.photos)) item.photos = [];
  });
  return data;
}

function slugPart(text) {
  return text.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "NODE";
}

function parseOutline(text) {
  const nodes = [];
  const stack = [];
  const usedIds = new Map();

  text.split(/\r?\n/).forEach(function (rawLine) {
    if (!rawLine.trim() || rawLine.trim().startsWith("//")) return;
    const spaces = rawLine.match(/^ */)[0].length;
    const depth = Math.floor(spaces / 2);
    if (depth > MAX_TIER_DEPTH) {
      if (!outlineSourceWarning) {
        outlineSourceWarning = "Outline entries deeper than Tier " + MAX_TIER_DEPTH + " were skipped.";
        console.warn(outlineSourceWarning);
      }
      return;
    }
    const cols = rawLine.trim().split("|").map(function (c) { return c.trim(); });

    let title = cols[0];
    let colorKey = null;
    const themeMatch = title.match(/\s*\[([a-z0-9]+)\]\s*$/i);
    if (themeMatch) {
      const candidate = themeMatch[1];
      if (/^scheme\d+$/i.test(candidate) || ["root", "none", "frame", "motion", "elec", "th", "enc", "future"].includes(candidate)) {
        colorKey = canonicalColorKey(candidate);
      }
    }
    if (colorKey) {
      title = title.slice(0, themeMatch.index).trim();
    }

    while (stack.length > depth) stack.pop();
    const parentEntry = stack.length ? stack[stack.length - 1] : null;
    const baseColor = colorKey || (parentEntry ? parentEntry.color : "scheme1");

    const baseId = parentEntry ? parentEntry.id + "__" + slugPart(title) : "ROOT";
    const seen = usedIds.get(baseId) || 0;
    usedIds.set(baseId, seen + 1);
    const id = seen ? baseId + "_" + (seen + 1) : baseId;

    const item = n(
      id,
      parentEntry ? parentEntry.id : null,
      title,
      baseColor,
      "part"
    );

    cols.slice(1).forEach(function (extra) {
      if (!extra) return;
      if (/^\$?\d+(\.\d+)?$/.test(extra)) {
        item.price = parseFloat(extra.replace("$", "")) || 0;
      } else if (extra.includes("#")) {
        extra.split(/\s+/).forEach(function (tok) {
          const clean = tok.replace(/^#+/, "").trim();
          if (clean && !item.tags.includes(clean)) item.tags.push(clean);
        });
      } else {
        item.notes = item.notes ? item.notes + "\n" + extra : extra;
      }
    });

    if (parentEntry) {
      parentEntry.node.kind = "group";
      if (parentEntry.id !== "ROOT") {
        parentEntry.node.style = canonicalColorKey(parentEntry.color);
      }
    }

    nodes.push(item);
    stack.push({ id: id, color: baseColor, node: item });
  });

  if (!nodes.length) {
    nodes.push(n("ROOT", null, "Voron Trident 350 Project", "scheme9", "group"));
  }
  return normalizeData({ version: 3, nodes: nodes });
}

function starterData() {
  if (typeof window.PROJECT_OUTLINE === "string") {
    return parseOutline(window.PROJECT_OUTLINE);
  }
  return normalizeData({ version: 3, nodes: [n("ROOT", null, "Voron Trident 350 Project", "scheme9", "group")] });
}

let state = loadState();
let focusId = "ROOT";
let mode = "view";
let query = "";

function loadState() {
  const snapshot = window.PROJECT_SNAPSHOT;
  const reset = localStorage.getItem(projectStorageKey("voron_project_reset")) === "1";
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.nodes)) {
        if (!reset && snapshot && snapshot.revision && snapshot.revision !== parsed.snapshotRevision) {
          const data = JSON.parse(JSON.stringify(snapshot.data));
          data.snapshotRevision = snapshot.revision;
          return normalizeData(data);
        }
        return mergeOutlineWithSaved(parsed);
      }
    }
  } catch (e) {}
  if (!reset && snapshot && snapshot.data && Array.isArray(snapshot.data.nodes)) {
    const data = JSON.parse(JSON.stringify(snapshot.data));
    data.snapshotRevision = snapshot.revision;
    return normalizeData(data);
  }
  return starterData();
}

function mergeOutlineWithSaved(saved) {
  if (saved.outlineSourceMode !== "imported") mergeOutlineSource(saved);
  normalizeUniqueRootColors(saved);
  normalizeDuplicateColors(saved);
  normalizeVerticalExtrusions(saved);
  return normalizeData(saved);
}

function legacyProjectAvailable() {
  return Boolean(localStorage.getItem(LEGACY_STORE_KEY)) && !localStorage.getItem(STORE_KEY);
}

function importLegacyProject() {
  const raw = localStorage.getItem(LEGACY_STORE_KEY);
  if (!raw) return false;
  let saved;
  try { saved = JSON.parse(raw); }
  catch (error) { alert("The previous browser project could not be read."); return false; }
  if (!saved || !Array.isArray(saved.nodes)) { alert("The previous browser project is not valid."); return false; }
  saved.outlineSourceMode = "imported";
  state = normalizeData(saved);
  persist();
  render();
  return true;
}

async function resetProjectData() {
  localStorage.removeItem(STORE_KEY);
  localStorage.removeItem(OUTLINE_SOURCE_KEY);
  localStorage.setItem(projectStorageKey("voron_project_reset"), "1");
  const scope = ":" + projectStorageScope();
  for (let i = sessionStorage.length - 1; i >= 0; i--) {
    const key = sessionStorage.key(i);
    if (key && key.endsWith(scope) && (key.startsWith("voron_all_photos_") || key.startsWith("voron_scroll_") || key.startsWith("voron_family_"))) sessionStorage.removeItem(key);
  }
  try {
    const root = await navigator.storage.getDirectory();
    const assets = await root.getDirectoryHandle("assets");
    await assets.removeEntry(projectStorageFolder(), { recursive: true });
  } catch (error) {
    if (error.name !== "NotFoundError" && error.name !== "TypeError") console.warn("Could not clear browser-private project assets.", error);
  }
  state = starterData();
  outlineEditing = false;
  outlineEditDraft = null;
  outlineDeletePreviewId = null;
  outlineLevelId = "ROOT";
  outlineViewMode = "twoPane";
  await persist();
  if (isEditUnlocked() && typeof publishSharedProjectState === "function") await publishSharedProjectState();
  navigateTo("ROOT", false, "view", false);
}

function normalizeUniqueRootColors(saved) {
  const roots = saved.nodes.filter(function (item) { return item.parent === "ROOT"; });
  const rootNode = saved.nodes.find(function (item) { return item.id === "ROOT"; });
  if (rootNode) rootNode.style = canonicalColorKey(rootNode.style || "scheme9");
  const colorByTitle = {
    "Frame (2020 Extrusions)": "scheme1",
    "Vertical Extrusions": "scheme1",
    "Motion and Steppers": "scheme15",
    "Electronics Bay": "scheme11",
    "Toolhead 1 (Dragon Burner)": "scheme6",
    "Enclosure and Air": "scheme17",
    "Future Parts": "scheme20"
  };
  roots.forEach(function (root) {
    if (root.title === "Hunt Motion and Steppers") root.title = "Motion and Steppers";
    if (root.title === "Not Installed") root.title = "Future Parts";
    if (root.style !== "none" && !/^scheme\d+$/i.test(root.style)) {
      root.style = canonicalColorKey(colorByTitle[root.title] || root.style);
    }
    descendantsOf(root.id, saved.nodes).forEach(function (node) {
      if (node.parent !== "ROOT") node.style = root.style;
    });
  });
}

function normalizeDuplicateColors(saved) {
  const roots = saved.nodes.filter(function (item) { return item.parent === "ROOT"; });
  const rootNode = saved.nodes.find(function (item) { return item.id === "ROOT"; });
  const rootKey = rootNode ? canonicalColorKey(rootNode.style) : null;
  const grouped = new Map();
  roots.forEach(function (root) {
    const key = canonicalColorKey(root.style);
    if (key === "none") return;
    if (key === rootKey) {
      root.style = "none";
      descendantsOf(root.id, saved.nodes).forEach(function (descendant) { descendant.style = "none"; });
      return;
    }
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(root);
  });
  grouped.forEach(function (group) {
    if (group.length < 2) return;
    group.forEach(function (root) {
      root.style = "none";
      descendantsOf(root.id, saved.nodes).forEach(function (descendant) { descendant.style = "none"; });
    });
  });
}

function normalizeVerticalExtrusions(saved) {
  const frame = saved.nodes.find(function (item) { return item.title === "Frame (2020 Extrusions)"; });
  const vertical = saved.nodes.find(function (item) { return item.title === "Vertical Extrusions"; });
  if (frame && vertical) vertical.parent = frame.id;
}

async function persist() {
  const json = JSON.stringify(state, null, 2);
  localStorage.setItem(STORE_KEY, json);
  if (typeof scheduleSharedProjectPublish === "function") scheduleSharedProjectPublish();
}

function byId(id, nodes) {
  return (nodes || state.nodes).find(function (x) { return x.id === id; });
}

function childrenOf(id, nodes) {
  return (nodes || state.nodes).filter(function (x) { return x.parent === id; });
}

function descendantsOf(id, nodes) {
  const out = [];
  childrenOf(id, nodes).forEach(function (c) {
    out.push(c);
    descendantsOf(c.id, nodes).forEach(function (d) { out.push(d); });
  });
  return out;
}

function nodeTier(id, nodes) {
  let depth = 0;
  let node = byId(id, nodes);
  const seen = new Set();
  while (node && node.parent && !seen.has(node.id)) {
    seen.add(node.id);
    depth++;
    node = byId(node.parent, nodes);
  }
  return depth;
}

function nodeSubtreeDepth(id, nodes, seen) {
  const visited = seen || new Set();
  if (visited.has(id)) return 0;
  visited.add(id);
  return childrenOf(id, nodes).reduce(function (max, child) {
    return Math.max(max, 1 + nodeSubtreeDepth(child.id, nodes, visited));
  }, 0);
}

function categoryAddError(parentId, nodes) {
  if (!byId(parentId, nodes)) return "Parent category not found";
  if (nodeTier(parentId, nodes) >= MAX_TIER_DEPTH) return MAX_TIER_DEPTH + " tiers maximum depth";
  if (childrenOf(parentId, nodes).length >= 32) return "32 categories maximum";
  return "";
}

function canMoveCategory(nodeId, parentId, nodes) {
  const node = byId(nodeId, nodes);
  const parent = byId(parentId, nodes);
  if (!node || !parent || nodeId === parentId) return false;
  if (node.parent === parentId) return true;
  let ancestor = parent;
  const seen = new Set();
  while (ancestor && !seen.has(ancestor.id)) {
    if (ancestor.id === nodeId) return false;
    seen.add(ancestor.id);
    ancestor = ancestor.parent ? byId(ancestor.parent, nodes) : null;
  }
  return nodeTier(parentId, nodes) + 1 + nodeSubtreeDepth(nodeId, nodes) <= MAX_TIER_DEPTH;
}

function costFor(node) {
  return trackerValue(node, "cost");
}

function overallCosts() {
  return { spent: trackerTotal("cost"), budget: trackerSettings().budget };
}

function allTags() {
  const set = new Set();
  state.nodes.forEach(function (item) {
    (item.tags || []).forEach(function (t) { set.add(t); });
  });
  return Array.from(set).sort();
}

function inheritedTags(node) {
  const tags = new Set();
  [node].concat(descendantsOf(node.id)).forEach(function (item) {
    (item.tags || []).forEach(function (tag) { tags.add(tag); });
  });
  return Array.from(tags);
}

function allPhotosEnabled(node) {
  return sessionStorage.getItem(projectStorageKey("voron_all_photos_" + node.id)) === "1";
}

function setAllPhotosEnabled(node, enabled) {
  const key = projectStorageKey("voron_all_photos_" + node.id);
  if (enabled) sessionStorage.setItem(key, "1");
  else sessionStorage.removeItem(key);
}

function nodeMatchesSelf(node, q) {
  if (node.title.toLowerCase().includes(q)) return true;
  if (node.id.toLowerCase().includes(q)) return true;
  if ((node.tags || []).some(function (t) { return t.toLowerCase().includes(q); })) return true;
  return (node.photos || []).some(function (reference) {
    const entry = photoLibraryEntry(reference);
    return entry && (entry.tags || []).some(function (tag) { return String(tag).toLowerCase().includes(q); });
  });
}

function matchesSearch(node) {
  if (!query) return true;
  const q = query.toLowerCase();
  if (nodeMatchesSelf(node, q)) return true;
  return descendantsOf(node.id).some(function (d) { return nodeMatchesSelf(d, q); });
}

registerHelp({
  id: "storage", title: "Saving and portability", order: 75,
  paragraphs: ["Project edits save in the current browser immediately and, once the shared edit session is authorized, publish to a private shared JSON record in Cloudinary. Cloudinary also stores uploaded photo files separately."],
  groups: [
    { title: "Project data", items: [
      "Titles, hierarchy, tracker values, notes, links, specifications, photo assignments, aliases, and tags are saved to localStorage in the current browser.",
      "Other browsers and devices receive the shared project on load, within 60 seconds, and whenever the tab regains focus. Browser-local data remains a fallback if the shared store is unavailable.",
      "The starter outline in project-outline.js is source content, not a live copy of browser edits. Editing the website does not rewrite that file."
    ] },
    { title: "Photos", items: [
      "New photo files are uploaded to the configured Cloudinary folder through Cloudflare Pages Functions.",
      "Public visitors can browse and view project photos. Upload, assignment, rename, tagging, and deletion require Edit Mode and the shared photo password.",
      "Deleting a category or resetting project data does not delete the source photos from Cloudinary."
    ] },
    { title: "Publishing project edits", items: [
      "Protected edits publish automatically to Cloudflare KV; a source-file deployment is not required for normal content changes. Viewer polling is limited to once per minute to conserve Workers request usage.",
      "Download snapshot remains available as a portable backup and static fallback. It exports project-snapshot.js.",
      "Download project ZIP packages the site, snapshot, Cloudflare Pages Functions, and legacy local assets. Cloudinary photo binaries remain remote and are not duplicated.",
      "Cloudinary photo files are immediately remote. Their assignments, aliases, and tags publish with the shared project record."
    ] },
    { title: "Reset and migration", items: [
      "Reset Entire Site restores the starter outline, clears browser project state, and publishes the reset to other viewers after the same protected confirmation. It does not change the edit password or delete Cloudinary photos.",
      "Older browser-managed photos and uploaded documents are retained for compatibility. They are not part of the current Cloudinary photo workflow.",
      "Use the optional previous-project import only when Help offers it for genuinely older browser data."
    ] }
  ]
});
// End of project-data.js
//-----------------------
