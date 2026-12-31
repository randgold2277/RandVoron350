// Start of app.js
//
// Wires up rendering, header controls, persistence, and live JSON sync.
var rootDetailOpen = false;
var indexOpen = false;
var breakdownOpen = location.hash === "#/breakdown";
var outlineOpen = location.hash === "#/outline";
var photoLibraryOpen = location.hash === "#/photos";
var photoLibraryTargetId = null;
var photoLibraryReturn = null;
var photoLibraryUnlockRequested = false;
var photoLibraryUnlockTargetId = null;
var outlineUnlockRequested = false;
var changePasswordAfterUnlock = false;
var siteResetAfterUnlock = false;
var helpOpen = location.hash.startsWith("#/help");
var helpSection = location.hash.startsWith("#/help/") ? decodeURIComponent(location.hash.slice(7)) : "start";
var helpReturn = null;
var helpHiddenOverlays = [];
var breakdownMetric = "cost";
var breakdownReturn = null;
var indexReturnBreakdown = null;
var indexReturnFocus = "ROOT";
var indexReturnDetail = false;
var indexReturnMode = "view";
var backToIndexOrigin = false;
var indexReturnScroll = 0;
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

function pushScreen() {
  if (history.state) {
    history.replaceState(Object.assign(history.state, { scrollY: window.scrollY }), "");
  }
  history.pushState({
    focusId: focusId,
    rootDetailOpen: rootDetailOpen,
    indexOpen: indexOpen,
    breakdownOpen: breakdownOpen,
    outlineOpen: outlineOpen,
    photoLibraryOpen: photoLibraryOpen,
    photoLibraryTargetId: photoLibraryTargetId,
    helpOpen: helpOpen,
    helpSection: helpSection,
    helpReturn: helpReturn,
    breakdownMetric: breakdownMetric,
    breakdownReturn: breakdownReturn,
    mode: mode,
    backToIndexOrigin: backToIndexOrigin,
    scrollY: 0
  }, "", helpOpen ? "#/help/" + helpSection : (breakdownOpen ? "#/breakdown" : (outlineOpen ? "#/outline" : (photoLibraryOpen ? "#/photos" : "#/" + encodeURIComponent(focusId)))));
}

async function navigateTo(nextFocus, nextDetail, nextMode, nextIndex, fromIndex) {
  if (sharedProjectDirty && nextMode !== "edit") {
    guardDirtyNavigation(function () {
      navigateTo(nextFocus, nextDetail, nextMode, nextIndex, fromIndex);
    });
    return;
  }
  if (helpOpen) leaveHelp(false);
  breakdownOpen = false;
  outlineOpen = false;
  photoLibraryOpen = false;
  focusId = nextFocus || "ROOT";
  rootDetailOpen = Boolean(nextDetail);
  mode = nextMode || "view";
  indexOpen = Boolean(nextIndex);
  if (fromIndex) {
    backToIndexOrigin = true;
    indexReturnFocus = focusId;
  } else if (!nextIndex) {
    backToIndexOrigin = false;
  }
  pushScreen();
  render();
}

async function openOutline() {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () {
      openOutline();
    });
    return;
  }
  if (helpOpen) leaveHelp(false);
  breakdownOpen = false;
  photoLibraryOpen = false;
  indexOpen = false;
  outlineViewMode = "twoPane";
  focusId = "ROOT";
  rootDetailOpen = false;
  mode = "view";
  outlineOpen = true;
  pushScreen();
  render();
}

function openBreakdown(metric, returnTarget) {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () {
      openBreakdown(metric, returnTarget);
    });
    return;
  }
  if (helpOpen) leaveHelp(false);
  photoLibraryOpen = false;
  if (!breakdownOpen) {
    breakdownReturn = returnTarget || { focusId: focusId, rootDetailOpen: rootDetailOpen, mode: mode, indexOpen: indexOpen };
  }
  const alreadyOpen = breakdownOpen;
  breakdownOpen = true;
  const enabled = enabledTrackers();
  const fallback = enabled.length ? enabled[0].key : "cost";
  breakdownMetric = allTrackers().some(function (tracker) { return tracker.key === metric; }) ? metric : fallback;
  if (!enabled.some(function (tracker) { return tracker.key === breakdownMetric; })) breakdownMetric = fallback;
  if (indexOpen) indexOpen = false;
  if (!alreadyOpen) pushScreen();
  render();
}

function closeBreakdown() {
  const target = breakdownReturn || { focusId: "ROOT", rootDetailOpen: false, mode: "view", indexOpen: false };
  breakdownOpen = false;
  navigateTo(target.focusId, target.rootDetailOpen, target.mode, target.indexOpen);
}

window.addEventListener("popstate", function (event) {
  if (sharedProjectDirty) {
    const requestedState = event.state;
    history.pushState(history.state, "", location.href);
    guardDirtyNavigation(function () {
      applyHistoryScreen(requestedState);
    });
    return;
  }
  applyHistoryScreen(event.state);
});

function applyHistoryScreen(screen) {
  if (!screen) {
    navigateTo("ROOT", false, "view", false);
    return;
  }
  focusId = screen.focusId || "ROOT";
  rootDetailOpen = Boolean(screen.rootDetailOpen);
  indexOpen = Boolean(screen.indexOpen);
  breakdownOpen = Boolean(screen.breakdownOpen);
  outlineOpen = Boolean(screen.outlineOpen);
  photoLibraryOpen = Boolean(screen.photoLibraryOpen);
  photoLibraryTargetId = screen.photoLibraryTargetId || null;
  const wasHelp = helpOpen;
  helpOpen = Boolean(screen.helpOpen);
  helpSection = screen.helpSection || "start";
  helpReturn = screen.helpReturn || null;
  if (wasHelp && !helpOpen) restoreHelpOverlays();
  breakdownMetric = screen.breakdownMetric || "cost";
  breakdownReturn = screen.breakdownReturn || null;
  mode = screen.mode || "view";
  backToIndexOrigin = Boolean(screen.backToIndexOrigin);
  render();
  restoreScroll(Number(screen.scrollY) || 0);
}

function render() {
  const rootNode = byId("ROOT") || state.nodes.at(0);
  const focusNode = byId(focusId) || rootNode;
  if (mode === "edit" && !isEditUnlocked()) mode = "view";
  if (sharedProjectDirty && isEditUnlocked() && !helpOpen && !photoLibraryOpen && !breakdownOpen && !indexOpen && !outlineOpen) mode = "edit";
  if (outlineEditing && !isEditUnlocked()) outlineEditing = false;
  const homeTitle = document.getElementById("homeTitle");
  homeTitle.textContent = rootNode.title;
  const isOutlineScreen = indexOpen === false && !breakdownOpen &&
    !helpOpen && !photoLibraryOpen &&
    (outlineOpen || (isEditUnlocked() && mode === "edit" && focusNode.id === "ROOT"));
  const summary = document.getElementById("summaryPill");
  summary.innerHTML = "";
  summary.classList.toggle("outline-mode-summary", isOutlineScreen);
  if (isOutlineScreen) {
    summary.appendChild(renderOutlineModeSwitch());
  } else renderTrackerSummary(summary);

  const toggleBtn = document.getElementById("modeToggleBtn");
  const isMainHome = !helpOpen && !breakdownOpen && !outlineOpen && !photoLibraryOpen && focusNode.id === "ROOT" && !rootDetailOpen;
  const isGroupPage = !helpOpen && (breakdownOpen || photoLibraryOpen || (!isMainHome && !indexOpen && !outlineOpen));

  document.getElementById("indexBtn").hidden = false;
  document.getElementById("indexBtn").title = indexOpen ? "Return from Index" : "View full title index";
  document.getElementById("helpBtn").setAttribute("aria-expanded", String(helpOpen));
  document.getElementById("photoLibraryBtn").hidden = !(isMainHome || photoLibraryOpen);
  const quickLockBtn = document.getElementById("quickLockBtn");
  quickLockBtn.hidden = !(isGroupPage && isEditUnlocked() && !breakdownOpen);
  if (isGroupPage) {
    toggleBtn.hidden = false;
    toggleBtn.textContent = mode === "edit"
      ? "View Mode"
      : (isEditUnlocked() ? "🔓 Edit Mode" : "🔒 Edit Mode");
    toggleBtn.className = mode === "edit" || isEditUnlocked()
      ? "mode-amber"
      : "mode-locked-edit";
  } else {
    toggleBtn.hidden = true;
  }

  renderBreadcrumbs(focusNode);

  const page = document.getElementById("page");
  page.innerHTML = "";
  const isAtHomeTree = focusNode.id === "ROOT" && !rootDetailOpen;
  const isRootDetail = focusNode.id === "ROOT" && rootDetailOpen;

  if (helpOpen) {
    page.appendChild(renderHelpPage(helpSection));
  } else if (photoLibraryOpen) {
    page.appendChild(renderPhotoLibraryPage());
  } else if (breakdownOpen) {
    page.appendChild(renderBreakdown());
  } else if (indexOpen) {
    page.appendChild(renderIndexView(rootNode));
  } else if (outlineOpen || (mode === "edit" && isAtHomeTree)) {
    page.appendChild(renderOutlineEditor(rootNode));
  } else if (mode === "edit") {
    page.appendChild(renderEditPage(focusNode));
  } else if (!isAtHomeTree) {
    page.appendChild(renderDetailView(focusNode));
  }

  const kids = childrenOf(focusNode.id).filter(matchesSearch);
  if (isAtHomeTree && mode === "view" && !indexOpen && !breakdownOpen && !helpOpen && !outlineOpen && !photoLibraryOpen && kids.length) {
    page.appendChild(renderHomeOverview(focusNode));
  } else if (mode === "view" && !indexOpen && !breakdownOpen && !helpOpen && !outlineOpen && !photoLibraryOpen && !isRootDetail && kids.length) {
    page.appendChild(h("div", { class: "tree-area" }, Array.of(
      renderNextViews(kids)
    )));
  }
}

document.getElementById("modeToggleBtn").onclick = async function () {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () { document.getElementById("modeToggleBtn").click(); });
    return;
  }
  if (photoLibraryOpen) {
    if (!isEditUnlocked()) {
      photoLibraryUnlockRequested = true;
      photoLibraryUnlockTargetId = null;
      openEditAuth();
      return;
    }
    if (mode === "edit" && !await settleSharedProjectBeforeLeavingEdit()) {
      pushScreen();
      return;
    }
    mode = mode === "edit" ? "view" : "edit";
    pushScreen();
    render();
    return;
  }
  if (breakdownOpen && mode === "edit") {
    mode = "view";
    pushScreen();
    render();
  } else if (breakdownOpen && isEditUnlocked()) {
    mode = "edit";
    pushScreen();
    render();
  } else if (mode === "edit") {
    if (!await settleSharedProjectBeforeLeavingEdit()) return;
    navigateTo(focusId, rootDetailOpen, "view", false);
  } else if (!isEditUnlocked()) {
    openEditAuth();
  } else {
    navigateTo(focusId, rootDetailOpen, "edit", false);
  }
};
document.getElementById("quickLockBtn").onclick = function () {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () { signOutEdit(); });
    return;
  }
  signOutEdit();
};
document.getElementById("cancelEditAuth").onclick = function () {
  if (editAuthMode === "shared") cancelSharedPhotoAuthorization();
  outlineUnlockRequested = false;
  changePasswordAfterUnlock = false;
  siteResetAfterUnlock = false;
  photoLibraryUnlockRequested = false;
  photoLibraryUnlockTargetId = null;
  document.getElementById("editAuthModal").hidden = true;
};
document.getElementById("editAuthModal").onpointerdown = function (event) {
  if (event.target === event.currentTarget) {
    outlineUnlockRequested = false;
    changePasswordAfterUnlock = false;
    siteResetAfterUnlock = false;
    if (editAuthMode === "shared") cancelSharedPhotoAuthorization();
    photoLibraryUnlockRequested = false;
    photoLibraryUnlockTargetId = null;
    event.currentTarget.hidden = true;
  }
};
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    if (editAuthMode === "shared") cancelSharedPhotoAuthorization();
    outlineUnlockRequested = false;
    changePasswordAfterUnlock = false;
    siteResetAfterUnlock = false;
    photoLibraryUnlockRequested = false;
    photoLibraryUnlockTargetId = null;
    document.getElementById("editAuthModal").hidden = true;
  }
});
document.getElementById("signOutLockBtn").onclick = signOutEdit;
document.getElementById("lockChangePasswordBtn").onclick = function () {
  setAuthFields("Change Edit Password",
    ["editPassword", "editNewPassword", "editConfirmPassword"], "change");
  document.getElementById("editPassword").focus();
};
document.getElementById("forgotPasswordBtn").onclick = function () {
  setAuthFields("Reset Edit Password",
    ["editRecoveryCode", "editNewPassword", "editConfirmPassword"], "recover");
  document.getElementById("editRecoveryCode").focus();
};
document.getElementById("editAuthForm").onsubmit = async function (event) {
  event.preventDefault();
  if (editAuthMode === "shared") {
    const password = document.getElementById("sharedPhotoPassword").value;
    if (!password) {
      document.getElementById("editAuthMessage").textContent = "Enter the shared photo/sync password.";
      return;
    }
    try {
      await completeSharedPhotoAuthorization(password);
      document.getElementById("editAuthModal").hidden = true;
      if (photoLibraryOpen && isEditUnlocked()) render();
      scheduleSharedProjectPublish();
    } catch (error) {
      document.getElementById("editAuthMessage").textContent = error.message || "Incorrect shared photo/sync password.";
    }
    return;
  }
  if (editAuthMode === "unlock") {
    const password = document.getElementById("editPassword").value;
    if (!password || !await unlockEdit(password)) {
      document.getElementById("editAuthMessage").textContent = "Incorrect password.";
      return;
    }
    document.getElementById("editAuthModal").hidden = true;
    const unlockedFocus = byId(focusId);
    const onMainHome = unlockedFocus &&
      unlockedFocus.id === "ROOT" &&
      !rootDetailOpen && !breakdownOpen;
    if (outlineUnlockRequested && outlineOpen) {
      outlineUnlockRequested = false;
      outlineEditDraft = cloneOutlineDraft();
      outlineEditing = true;
      mode = "view";
    } else if (photoLibraryUnlockRequested) {
      const target = byId(photoLibraryUnlockTargetId);
      photoLibraryUnlockRequested = false;
      photoLibraryUnlockTargetId = null;
      mode = "edit";
      if (target) { openPhotoLibrary(target); return; }
      if (photoLibraryOpen) { render(); return; }
    } else if (changePasswordAfterUnlock) {
      changePasswordAfterUnlock = false;
      setAuthFields("Change Edit Password", ["editPassword", "editNewPassword", "editConfirmPassword"], "change");
      document.getElementById("editAuthModal").hidden = false;
      document.getElementById("editPassword").focus();
      return;
    } else if (siteResetAfterUnlock) {
      siteResetAfterUnlock = false;
      openSiteReset();
      return;
    } else mode = onMainHome ? "view" : "edit";
    render();
    return;
  }
  const newPassword = document.getElementById("editNewPassword").value;
  const confirmPassword = document.getElementById("editConfirmPassword").value;
  if (!newPassword || newPassword !== confirmPassword) {
    document.getElementById("editAuthMessage").textContent = "Passwords must match.";
    return;
  }
  if (editAuthMode === "change") {
    const currentPassword = document.getElementById("editPassword").value;
    if (!await unlockEdit(currentPassword)) {
      document.getElementById("editAuthMessage").textContent = "Current password is incorrect.";
      return;
    }
  } else {
    const recoveryCode = document.getElementById("editRecoveryCode").value;
    if (recoveryCode !== window.EDIT_AUTH_CONFIG.recoveryCode) {
      document.getElementById("editAuthMessage").textContent = "Recovery code is incorrect.";
      return;
    }
  }
  await setPassword(newPassword);
  document.getElementById("editAuthModal").hidden = true;
  const changedFocus = byId(focusId);
  mode = changedFocus && changedFocus.id === "ROOT" && !rootDetailOpen && !breakdownOpen ? "edit" : "view";
  render();
};
document.getElementById("homeBtn").onclick = function () {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () { navigateTo("ROOT", false, "view", false); });
    return;
  }
  navigateTo("ROOT", false, "view", false);
};
document.getElementById("helpBtn").onclick = function () {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () {
      if (helpOpen) closeHelp();
      else openHelp();
    });
    return;
  }
  if (helpOpen) closeHelp();
  else openHelp();
};
document.getElementById("photoLibraryBtn").onclick = function () {
  if (photoLibraryOpen) closePhotoLibrary();
  else openPhotoLibrary();
};
document.getElementById("indexBtn").onclick = function () {
  if (sharedProjectDirty) {
    guardDirtyNavigation(function () {
      document.getElementById("indexBtn").click();
    });
    return;
  }
  if (indexOpen) {
    backToIndexOrigin = false;
    const savedKey = projectStorageKey("voron_scroll_" + indexReturnFocus + "_false");
    indexReturnScroll = Number(sessionStorage.getItem(savedKey) || indexReturnScroll);
    if (indexReturnBreakdown) {
      openBreakdown(indexReturnBreakdown.metric, indexReturnBreakdown.return);
      indexReturnBreakdown = null;
      return;
    }
    navigateTo(indexReturnFocus, indexReturnDetail, indexReturnMode, false);
    restoreScroll(indexReturnScroll);
  } else {
    backToIndexOrigin = false;
    indexReturnFocus = focusId;
    indexReturnDetail = rootDetailOpen;
    indexReturnMode = mode;
    indexReturnBreakdown = breakdownOpen ? { metric: breakdownMetric, return: breakdownReturn } : null;
    indexReturnScroll = window.scrollY;
    sessionStorage.setItem(projectStorageKey("voron_scroll_" + indexReturnFocus + "_false"), String(indexReturnScroll));
    navigateTo("ROOT", false, "view", true);
  }
};
document.getElementById("search").oninput = function (e) {
  query = e.target.value.trim();
  render();
};
render();
initializeSharedProjectState();
history.replaceState({ focusId: focusId, rootDetailOpen: rootDetailOpen, indexOpen: indexOpen, breakdownOpen: breakdownOpen, outlineOpen: outlineOpen, photoLibraryOpen: photoLibraryOpen, photoLibraryTargetId: photoLibraryTargetId, helpOpen: helpOpen, helpSection: helpSection, helpReturn: helpReturn, breakdownMetric: breakdownMetric, breakdownReturn: breakdownReturn, mode: mode }, "", location.href);
// End of app.js
//--------------
