const SHARED_PROJECT_API = "/api/project-state";
const SHARED_PROJECT_POLL_MS = 60000;
const SHARED_PROJECT_DIRTY_KEY = projectStorageKey("voron_shared_dirty");
let sharedProjectPublishTimer = null;
let sharedProjectPublishRunning = false;
let sharedProjectPublishPending = false;
let sharedProjectPollStarted = false;
let sharedProjectLastRevision = null;
let sharedProjectWarningShown = false;
let sharedProjectRetryAt = 0;
let sharedProjectDirty = localStorage.getItem(SHARED_PROJECT_DIRTY_KEY) === "1";
let sharedProjectConfirmedData = null;

async function readSharedProject() {
  const response = await fetch(SHARED_PROJECT_API, { headers: { "Accept": "application/json" }, cache: "no-store" });
  let payload = null;
  try { payload = await response.json(); } catch (error) {}
  if (response.status === 503 || response.status === 502) {
    return { exists: false, unavailable: true };
  }
  if (!payload) throw new Error("The shared project service returned an invalid response.");
  if (!response.ok) throw new Error(payload.error || "Could not read the shared project.");
  return payload;
}

async function applySharedProject(payload, force) {
  if (payload.unavailable) return false;
  if (!payload.exists || !payload.data || !Array.isArray(payload.data.nodes)) return false;
  if (!force && payload.revision === sharedProjectLastRevision) return false;
  if (!force && isEditUnlocked()) return false;
  if (force && sharedProjectDirty) return false;
  sharedProjectLastRevision = payload.revision;
  sharedProjectConfirmedData = JSON.parse(JSON.stringify(payload.data));
  const revision = payload.revision;
  window.suppressSharedProjectPublish = true;
  state = normalizeData(JSON.parse(JSON.stringify(payload.data)));
  state.snapshotRevision = revision;
  localStorage.setItem(STORE_KEY, JSON.stringify(state, null, 2));
  window.suppressSharedProjectPublish = false;
  render();
  return true;
}

async function initializeSharedProjectState() {
  try {
    const shared = await readSharedProject();
    if (shared.exists && shared.data) {
      sharedProjectConfirmedData = JSON.parse(JSON.stringify(shared.data));
      sharedProjectLastRevision = shared.revision || sharedProjectLastRevision;
    }
    if (!shared.exists || !shared.data) sharedProjectConfirmedData = JSON.parse(JSON.stringify(state));
    await applySharedProject(shared, true);
    if (sharedProjectDirty) showSharedProjectStatus("Local edits are pending shared authorization and were preserved. Unlock Edit Mode to publish them.", true);
  } catch (error) {
    console.warn("Could not load shared project state.", error);
  }
  if (!sharedProjectPollStarted) {
    sharedProjectPollStarted = true;
    window.setInterval(function () {
      if (!isEditUnlocked()) readSharedProject().then(function (payload) {
        applySharedProject(payload, false);
      }).catch(function () {});
    }, SHARED_PROJECT_POLL_MS);
  }
}

function scheduleSharedProjectPublish() {
  if (window.suppressSharedProjectPublish || !isEditUnlocked()) return;
  sharedProjectDirty = true;
  localStorage.setItem(SHARED_PROJECT_DIRTY_KEY, "1");
  clearTimeout(sharedProjectPublishTimer);
  sharedProjectPublishTimer = setTimeout(publishSharedProjectState, 700);
}

async function publishSharedProjectState() {
  if (Date.now() < sharedProjectRetryAt) return;
  clearTimeout(sharedProjectPublishTimer);
  sharedProjectPublishTimer = null;
  if (sharedProjectPublishRunning) {
    sharedProjectPublishPending = true;
    return;
  }
  sharedProjectPublishRunning = true;
  try {
    const token = await authenticateCloudinaryPhotos();
    const data = JSON.parse(JSON.stringify(state));
    const response = await fetch(SHARED_PROJECT_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify({ data: data, expectedRevision: sharedProjectLastRevision })
    });
    const payload = await response.json();
    if (response.status === 409) {
      throw new Error(payload.error || "The shared project changed in another editor. Reload the latest project before saving.");
    }
    if (!response.ok) {
      if (response.status === 401) sessionStorage.removeItem(CLOUDINARY_AUTH_KEY);
      throw new Error(payload.error || "Could not publish project changes.");
    }
    sharedProjectLastRevision = payload.revision;
    state.snapshotRevision = payload.revision;
    localStorage.setItem(STORE_KEY, JSON.stringify(state, null, 2));
    sharedProjectDirty = false;
    sharedProjectConfirmedData = JSON.parse(JSON.stringify(state));
    localStorage.removeItem(SHARED_PROJECT_DIRTY_KEY);
    sharedProjectWarningShown = false;
    sharedProjectRetryAt = 0;
    showSharedProjectStatus("", false);
  } catch (error) {
    sharedProjectRetryAt = Date.now() + 30000;
    if (!sharedProjectWarningShown && error.message !== "A photo upload password is required.") {
      sharedProjectWarningShown = true;
      showSharedProjectStatus("Shared save unavailable — changes are safe in this browser and will retry.", true);
    }
  } finally {
    sharedProjectPublishRunning = false;
    if (sharedProjectPublishPending) {
      sharedProjectPublishPending = false;
      setTimeout(publishSharedProjectState, 100);
    }
  }
}

async function settleSharedProjectBeforeLeavingEdit() {
  if (!sharedProjectDirty) return true;
  try {
    await authenticateCloudinaryPhotos();
  } catch (error) {
    showSharedProjectStatus("Unpublished edits are still here — authorize Shared Photos & Sync before leaving Edit Mode.", true);
    return false;
  }
  sharedProjectRetryAt = 0;
  await publishSharedProjectState();
  if (!sharedProjectDirty) return true;
  showSharedProjectStatus("Edits were kept in the editor but are not shared yet. Fix the save error or keep editing.", true);
  return false;
}

let guardedNavigationAction = null;

function guardDirtyNavigation(action) {
  if (!sharedProjectDirty) {
    action();
    return true;
  }
  guardedNavigationAction = action;
  document.getElementById("unsyncedEditMessage").textContent = "";
  document.getElementById("unsyncedEditModal").hidden = false;
  document.getElementById("keepUnsyncedEdits").focus();
  return false;
}

function closeUnsyncedGuard() {
  guardedNavigationAction = null;
  document.getElementById("unsyncedEditModal").hidden = true;
}

function restoreLastSharedProjectSilently() {
  if (!sharedProjectDirty || !sharedProjectConfirmedData) return false;
  window.suppressSharedProjectPublish = true;
  state = normalizeData(JSON.parse(JSON.stringify(sharedProjectConfirmedData)));
  state.snapshotRevision = sharedProjectLastRevision;
  localStorage.setItem(STORE_KEY, JSON.stringify(state, null, 2));
  localStorage.removeItem(SHARED_PROJECT_DIRTY_KEY);
  sharedProjectDirty = false;
  window.suppressSharedProjectPublish = false;
  return true;
}

async function revertUnsyncedProject() {
  let confirmed = sharedProjectConfirmedData;
  if (!confirmed) {
    try {
      const shared = await readSharedProject();
      if (shared.exists && shared.data) {
        confirmed = JSON.parse(JSON.stringify(shared.data));
        sharedProjectLastRevision = shared.revision;
      }
    } catch (error) {}
  }
  if (!confirmed) {
    document.getElementById("unsyncedEditMessage").textContent = "The last shared version is unavailable. Keep editing and try again later.";
    return false;
  }
  window.suppressSharedProjectPublish = true;
  state = normalizeData(JSON.parse(JSON.stringify(confirmed)));
  state.snapshotRevision = sharedProjectLastRevision;
  localStorage.setItem(STORE_KEY, JSON.stringify(state, null, 2));
  localStorage.removeItem(SHARED_PROJECT_DIRTY_KEY);
  sharedProjectDirty = false;
  window.suppressSharedProjectPublish = false;
  const action = guardedNavigationAction;
  closeUnsyncedGuard();
  render();
  if (action) action();
  return true;
}

document.getElementById("keepUnsyncedEdits").onclick = closeUnsyncedGuard;
document.getElementById("revertUnsyncedEdits").onclick = revertUnsyncedProject;
document.getElementById("publishUnsyncedEdits").onclick = async function () {
  const saved = await settleSharedProjectBeforeLeavingEdit();
  if (!saved) {
    document.getElementById("unsyncedEditMessage").textContent = "Shared authorization or publishing did not complete. Your edits remain in place.";
    return;
  }
  const action = guardedNavigationAction;
  closeUnsyncedGuard();
  sharedProjectDirty = false;
  localStorage.removeItem(SHARED_PROJECT_DIRTY_KEY);
  if (action) action();
};

window.addEventListener("beforeunload", function (event) {
  if (!sharedProjectDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

window.addEventListener("pagehide", function () {
  if (sharedProjectDirty) restoreLastSharedProjectSilently();
});

document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "hidden" || !sharedProjectDirty) return;
  if (restoreLastSharedProjectSilently()) {
    render();
    showSharedProjectStatus("Pending edits were reverted because the site tab was left.", true);
  }
});

function showSharedProjectStatus(message, warning) {
  let status = document.getElementById("sharedProjectStatus");
  if (!status) {
    status = h("div", {
      id: "sharedProjectStatus",
      class: "shared-project-status",
      role: "status",
      "aria-live": "polite"
    });
    document.body.appendChild(status);
  }
  status.textContent = message;
  status.classList.toggle("warning", Boolean(warning));
  status.hidden = !message;
}

window.addEventListener("focus", function () {
  if (!isEditUnlocked()) readSharedProject().then(function (payload) {
    applySharedProject(payload, false);
  }).catch(function () {});
});
