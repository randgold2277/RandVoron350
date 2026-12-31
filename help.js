const HELP_SECTIONS = [];

function registerHelp(section) {
  const existing = HELP_SECTIONS.find(function (entry) { return entry.id === section.id; });
  if (!existing) { HELP_SECTIONS.push(section); return; }
  ["paragraphs", "items", "links", "groups"].forEach(function (key) {
    if (section[key]) existing[key] = (existing[key] || []).concat(section[key]);
  });
}

function helpSectionForScreen() {
  if (document.querySelector(".lightbox:not([hidden])")) return "photos";
  if (breakdownOpen) return "trackers";
  if (photoLibraryOpen) return "photos";
  if (indexOpen) return "index";
  if (outlineDeletePreviewId) return "outline-delete";
  if (outlineOpen || (mode === "edit" && focusId === "ROOT" && !rootDetailOpen)) return "outline";
  if (mode === "edit") return "editing";
  if (focusId === "ROOT" && !rootDetailOpen) return "home";
  return "categories";
}

function openHelp(section) {
  if (helpOpen) { goHelpSection(section || helpSection); return; }
  const targetSection = section || helpSectionForScreen();
  helpReturn = {
    focusId: focusId, rootDetailOpen: rootDetailOpen, indexOpen: indexOpen, mode: mode,
    breakdownOpen: breakdownOpen, outlineOpen: outlineOpen, photoLibraryOpen: photoLibraryOpen, photoLibraryTargetId: photoLibraryTargetId, breakdownMetric: breakdownMetric, breakdownReturn: breakdownReturn,
    scrollY: window.scrollY
  };
  helpHiddenOverlays = Array.from(document.querySelectorAll(".auth-modal:not([hidden]), .lightbox:not([hidden])"));
  helpHiddenOverlays.forEach(function (overlay) { overlay.hidden = true; });
  helpSection = targetSection;
  helpOpen = true;
  pushScreen();
  render();
}

function restoreHelpOverlays() {
  helpHiddenOverlays.forEach(function (overlay) { if (overlay.isConnected) overlay.hidden = false; });
  helpHiddenOverlays = [];
}

function leaveHelp(restore) {
  if (restore) restoreHelpOverlays();
  else {
    helpHiddenOverlays.forEach(function (overlay) {
      if (!overlay.isConnected) return;
      if (overlay.classList.contains("lightbox")) {
        const close = overlay.querySelector(".lightbox-bar .danger");
        if (close) close.click();
      }
    });
    helpHiddenOverlays = [];
  }
  helpOpen = false;
}

function closeHelp() {
  const target = helpReturn || { focusId: "ROOT", rootDetailOpen: false, indexOpen: false, mode: "view", breakdownOpen: false };
  leaveHelp(true);
  focusId = target.focusId;
  rootDetailOpen = target.rootDetailOpen;
  indexOpen = target.indexOpen;
  mode = target.mode;
  breakdownOpen = target.breakdownOpen;
  outlineOpen = Boolean(target.outlineOpen);
  photoLibraryOpen = Boolean(target.photoLibraryOpen);
  photoLibraryTargetId = target.photoLibraryTargetId || null;
  breakdownMetric = target.breakdownMetric || "cost";
  breakdownReturn = target.breakdownReturn || null;
  pushScreen();
  render();
  if (typeof restoreScroll === "function") restoreScroll(target.scrollY || 0);
}

function goHelpSection(id) {
  if (!HELP_SECTIONS.some(function (section) { return section.id === id; })) return;
  helpSection = id;
  if (history.state) history.replaceState(Object.assign({}, history.state, { helpSection: id }), "", "#/help/" + id);
  const section = document.getElementById("help-" + id);
  if (section) section.scrollIntoView({ block: "start" });
}

function helpLink(id, label) {
  return h("button", { class: "help-link", text: label, onclick: function () { goHelpSection(id); } });
}

function renderHelpPage(section) {
  const wrap = h("div", { class: "help-page" });
  const header = h("div", { class: "help-page-header" }, [
    h("h1", { text: "Help & Manual" }),
    h("p", { class: "muted", text: "Feature guide, limits, device coverage, credits, and changelog." }),
    h("button", { class: "primary", text: "Back to previous page", onclick: closeHelp })
  ]);
  wrap.appendChild(header);
  const layout = h("div", { class: "help-layout" });
  const toc = h("nav", { class: "help-toc", "aria-label": "Help sections" }, [h("h2", { text: "On this page" })]);
  const content = h("div", { class: "help-content" });
  HELP_SECTIONS.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).forEach(function (entry) {
    toc.appendChild(helpLink(entry.id, entry.title));
    const block = h("section", { class: "help-section", id: "help-" + entry.id }, [h("h2", { text: entry.title })]);
    (entry.paragraphs || []).forEach(function (text) { block.appendChild(h("p", { text: text })); });
    if (entry.items && entry.items.length) {
      const list = h("ul");
      entry.items.forEach(function (text) { list.appendChild(h("li", { text: text })); });
      block.appendChild(list);
    }
    (entry.groups || []).forEach(function (group) {
      block.appendChild(h("h3", { text: group.title }));
      const list = h("ul");
      (group.items || []).forEach(function (text) { list.appendChild(h("li", { text: text })); });
      block.appendChild(list);
    });
    if (entry.links && entry.links.length) {
      const links = h("div", { class: "help-related" });
      entry.links.forEach(function (link) { links.appendChild(helpLink(link.id, link.label)); });
      block.appendChild(links);
    }
    if (entry.id === "storage" && typeof legacyProjectAvailable === "function" && legacyProjectAvailable()) {
      block.appendChild(h("button", {
        class: "help-link", text: "Import previous browser project",
        onclick: function () {
          openOutlineConfirm("Import previous project", "Import the older shared browser project into this folder? This is optional; new folders otherwise start clean.", function () {
            if (!importLegacyProject()) return;
          });
        }
      }));
    }
    if (entry.id === "storage") {
      block.appendChild(h("div", { class: "row" }, [
        h("button", { class: "help-link", text: "Download snapshot", onclick: downloadProjectSnapshot }),
        h("button", { class: "primary", text: "Download project ZIP", onclick: function () { downloadProjectZip().catch(function (error) { alert(error.message || "Could not export project."); }); } })
      ]));
    }
    if (entry.id === "site-reset") {
      block.appendChild(h("button", {
        class: "danger help-link", text: "Reset Entire Site",
        onclick: function () {
          if (!isEditUnlocked()) {
            siteResetAfterUnlock = true;
            openEditAuth();
            return;
          }
          openSiteReset();
        }
      }));
    }

    content.appendChild(block);
  });
  layout.appendChild(toc);
  layout.appendChild(content);
  wrap.appendChild(layout);
  const topButton = h("button", {
    class: "help-top-button",
    type: "button",
    text: "↑",
    title: "Back to top of Help",
    "aria-label": "Back to top of Help",
    onclick: function () {
      wrap.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  topButton.hidden = window.scrollY < 120;
  wrap.appendChild(topButton);
  if (window.helpScrollToTopHandler) window.removeEventListener("scroll", window.helpScrollToTopHandler, { passive: true });
  window.helpScrollToTopHandler = function () {
    if (!topButton.isConnected) return;
    topButton.hidden = window.scrollY < 120;
  };
  window.addEventListener("scroll", window.helpScrollToTopHandler, { passive: true });
  requestAnimationFrame(function () { requestAnimationFrame(function () { if (helpOpen && helpSection === section && section !== "start") goHelpSection(section); }); });
  return wrap;
}

function openSiteReset() {
  document.getElementById("siteResetPassword").value = "";
  document.getElementById("siteResetPhrase").value = "";
  document.getElementById("siteResetConfirmed").checked = false;
  document.getElementById("siteResetError").textContent = "This reset is saved to the shared Cloudinary project record after confirmation. Viewers receive it on their next refresh.";
  document.getElementById("siteResetModal").hidden = false;
  document.getElementById("siteResetPassword").focus();
}

function closeSiteReset() {
  siteResetAfterUnlock = false;
  document.getElementById("siteResetModal").hidden = true;
}

document.getElementById("cancelSiteReset").onclick = closeSiteReset;
document.getElementById("siteResetModal").onpointerdown = function (event) {
  if (event.target === event.currentTarget) closeSiteReset();
};
document.getElementById("confirmSiteReset").onclick = async function () {
  if (!isEditUnlocked()) {
    document.getElementById("siteResetError").textContent = "Unlock Edit Mode before resetting the site.";
    return;
  }
  if (!document.getElementById("siteResetConfirmed").checked) {
    document.getElementById("siteResetError").textContent = "Confirm the acknowledgement checkbox.";
    return;
  }
  if (document.getElementById("siteResetPhrase").value.trim() !== "RESET") {
    document.getElementById("siteResetError").textContent = "Type RESET exactly to continue.";
    return;
  }
  const password = document.getElementById("siteResetPassword").value;
  if (!password || !await unlockEdit(password)) {
    document.getElementById("siteResetError").textContent = "Incorrect edit password.";
    return;
  }
  closeSiteReset();
  await resetProjectData();
};

function syncHelpHeaderHeight() {
  const header = document.querySelector("header");
  if (header) document.documentElement.style.setProperty("--site-header-height", header.getBoundingClientRect().height + "px");
}

if (typeof ResizeObserver === "function") {
  const helpHeader = document.querySelector("header");
  if (helpHeader) new ResizeObserver(syncHelpHeaderHeight).observe(helpHeader);
}
window.addEventListener("resize", syncHelpHeaderHeight);
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && helpOpen) {
    const resetModal = document.getElementById("siteResetModal");
    if (resetModal && !resetModal.hidden) {
      closeSiteReset();
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    closeHelp();
  }
}, true);
syncHelpHeaderHeight();
