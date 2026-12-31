function downloadProjectBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = h("a", { href: url, download: name });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function exportProjectData() {
  const data = JSON.parse(JSON.stringify(state));
  data.snapshotRevision = new Date().toISOString();
  data.photoLibrary = (data.photoLibrary || []).map(function (entry) {
    const copy = Object.assign({}, entry);
    if (String(copy.src).startsWith("data:")) {
      copy.path = copy.path || "assets/photos/" + copy.id + "." + photoExtension(copy.src);
      copy.src = copy.path;
    }
    return copy;
  });
  return data;
}

function snapshotScript(data) {
  return "window.PROJECT_SNAPSHOT = " + JSON.stringify({ revision: data.snapshotRevision, data: data }, null, 2) + ";\n";
}

function downloadProjectSnapshot() {
  const data = exportProjectData();
  state.snapshotRevision = data.snapshotRevision;
  persist();
  downloadProjectBlob(new Blob([snapshotScript(data)], { type: "text/javascript" }), "project-snapshot.js");
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipFiles(files) {
  const encoder = new TextEncoder();
  const parts = [];
  const directory = [];
  let offset = 0;
  files.forEach(function (file) {
    const name = encoder.encode(file.name);
    const data = file.data instanceof Uint8Array ? file.data : encoder.encode(file.data);
    const crc = crc32(data);
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x0800, true);
    view.setUint16(8, 0, true);
    view.setUint16(12, 33, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true);
    header.set(name, 30);
    parts.push(header, data);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(14, 33, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    directory.push(central);
    offset += header.length + data.length;
  });
  const directorySize = directory.reduce(function (sum, item) { return sum + item.length; }, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, directory.length, true);
  ev.setUint16(10, directory.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  return new Blob(parts.concat(directory, [end]), { type: "application/zip" });
}

async function readSiteTextFile(root, path) {
  let handle = root;
  const parts = path.split("/");
  for (let i = 0; i < parts.length - 1; i++) handle = await handle.getDirectoryHandle(parts[i]);
  return await (await (await handle.getFileHandle(parts[parts.length - 1])).getFile()).text();
}

async function readSiteFiles() {
  if (location.protocol === "file:" && window.showDirectoryPicker) {
    const root = await window.showDirectoryPicker({ mode: "read" });
    const index = await (await (await root.getFileHandle("index.html")).getFile()).text();
    const names = Array.from(index.matchAll(/(?:src|href)="([^"]+)"/g)).map(function (match) { return match[1]; }).filter(function (name) { return !name.startsWith("http") && !name.startsWith("#"); });
    const files = [{ name: "index.html", data: index }];
    for (const name of names) {
      if (name === "project-snapshot.js") continue;
      try { files.push({ name: name, data: await (await (await root.getFileHandle(name)).getFile()).text() }); }
      catch (error) { if (error.name !== "NotFoundError") throw error; }
    }
    ["cloudflare-build.js", "cloudflare-deploy.md", "package.json", "package-lock.json", "functions/package.json", "functions/api/photos.js", "functions/api/project-state.js"].forEach(function (name) {
      files.pending = files.pending || [];
      files.pending.push(readSiteTextFile(root, name).then(function (data) {
        files.push({ name: name, data: data });
      }));
    });
    await Promise.all(files.pending || []);
    delete files.pending;
    files.directory = root;
    return files;
  }
  const response = await fetch("index.html");
  if (!response.ok) throw new Error("Could not read index.html.");
  const index = await response.text();
  const names = Array.from(index.matchAll(/(?:src|href)="([^"]+)"/g)).map(function (match) { return match[1]; }).filter(function (name) { return !name.startsWith("http") && !name.startsWith("#"); });
  const files = [{ name: "index.html", data: index }];
  for (const name of names) {
    if (name === "project-snapshot.js") continue;
    const item = await fetch(name);
    if (!item.ok) throw new Error("Could not read " + name);
    files.push({ name: name, data: await item.text() });
  }
  for (const name of ["cloudflare-build.js", "cloudflare-deploy.md", "package.json", "package-lock.json", "functions/package.json", "functions/api/photos.js", "functions/api/project-state.js"]) {
    const item = await fetch(name);
    if (!item.ok) throw new Error("Could not read " + name);
    files.push({ name: name, data: await item.text() });
  }
  return files;
}

async function readAssetFile(path, directory) {
  if (directory) {
    const parts = path.split("/");
    let handle = directory;
    for (let i = 0; i < parts.length - 1; i++) handle = await handle.getDirectoryHandle(parts[i]);
    return await (await handle.getFileHandle(parts[parts.length - 1])).getFile();
  }
  const response = await fetch(path);
  if (!response.ok) throw new Error("Could not read " + path);
  return await response.blob();
}

async function downloadProjectZip() {
  const data = exportProjectData();
  const files = [{ name: "project-snapshot.js", data: snapshotScript(data) }, { name: "project-data.json", data: JSON.stringify(data, null, 2) }, { name: "assets/photos/README.txt", data: "Legacy browser-local photos may be exported here. New project photos are stored in Cloudinary.\n" }];
  let complete = true;
  let directory = null;
  try { const site = await readSiteFiles(); directory = site.directory; files.push.apply(files, site); }
  catch (error) {
    if (error.name === "AbortError") return;
    complete = false;
  }
  for (const entry of state.photoLibrary || []) {
    const blob = photoBlob(entry.src);
    if (blob && entry.path) files.push({ name: entry.path, data: new Uint8Array(await blob.arrayBuffer()) });
    else if (entry.path && !String(entry.src).startsWith("http")) {
      try { const asset = await readAssetFile(entry.path, directory); files.push({ name: entry.path, data: new Uint8Array(await asset.arrayBuffer()) }); }
      catch (error) { if (error.name !== "NotFoundError") console.warn("Could not bundle photo", entry.path, error); }
    }
  }
  state.snapshotRevision = data.snapshotRevision;
  persist();
  downloadProjectBlob(zipFiles(files), complete ? "project-site.zip" : "project-data-and-photos.zip");
  if (!complete) alert("Downloaded the project data and photos. To include the full site, open it over HTTP or choose the site folder when prompted.");
}

