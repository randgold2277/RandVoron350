function projectStorageScope() {
  const path = location.pathname.replace(/\\/g, "/");
  const directory = path.endsWith("/") ? path : path.replace(/\/[^/]*$/, "/");
  return location.protocol === "file:" ? "file:" + directory.toLowerCase() : location.origin + directory;
}

function projectStorageKey(key) {
  return key + ":" + projectStorageScope();
}

function projectStorageFolder() {
  let hash = 2166136261;
  const scope = projectStorageScope();
  for (let i = 0; i < scope.length; i++) {
    hash ^= scope.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return "project-" + (hash >>> 0).toString(36);
}

async function projectAssetRoot(create) {
  const root = await navigator.storage.getDirectory();
  const assets = await root.getDirectoryHandle("assets", { create: Boolean(create) });
  return assets.getDirectoryHandle(projectStorageFolder(), { create: Boolean(create) });
}
