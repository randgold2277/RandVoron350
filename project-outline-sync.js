// Start of project-outline-sync.js
//
const LEGACY_OUTLINE_SOURCE_KEY = "voron_trident_350_outline_source_v1";
const OUTLINE_SOURCE_KEY = projectStorageKey(LEGACY_OUTLINE_SOURCE_KEY);

function mergeOutlineSource(saved) {
  const previousText = localStorage.getItem(OUTLINE_SOURCE_KEY) || "";
  const previous = previousText ? parseOutline(previousText) : null;
  const previousById = new Map();
  if (previous) {
    previous.nodes.forEach(function (item) { previousById.set(item.id, item); });
  }
  const savedById = new Map(saved.nodes.map(function (item) { return [item.id, item]; }));

  starterData().nodes.forEach(function (source) {
    const existing = savedById.get(source.id);
    if (!existing) {
      saved.nodes.push(source);
      return;
    }
    if (existing.style && existing.style !== "none" && !/^scheme\d+$/i.test(existing.style)) {
      existing.style = canonicalColorKey(existing.style);
    }
    const oldSource = previousById.get(source.id);
    if (!oldSource) return;
    if (existing.title === oldSource.title) existing.title = source.title;
    if (existing.parent === oldSource.parent) existing.parent = source.parent;
    if (canonicalColorKey(existing.style) === canonicalColorKey(oldSource.style) &&
        canonicalColorKey(source.style) !== canonicalColorKey(oldSource.style)) {
      existing.style = source.style;
    }
    if (existing.kind === oldSource.kind) existing.kind = source.kind;
  });

  localStorage.setItem(OUTLINE_SOURCE_KEY, window.PROJECT_OUTLINE || "");
}
// End of project-outline-sync.js
//-------------------------------
