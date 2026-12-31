//
// Start of screen-navigation.js
//
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

window.addEventListener("scroll", function () {
  const key = projectStorageKey("voron_scroll_" + (focusId || "ROOT") + "_" + indexOpen);
  sessionStorage.setItem(key, String(window.scrollY));
}, { passive: true });

function restoreScroll(targetY) {
  let attempts = 0;
  function tryRestore() {
    if (typeof helpOpen !== "undefined" && helpOpen) return;
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(0, Math.min(Math.max(0, targetY), maxY));
    window.dispatchEvent(new Event("scroll"));
    attempts += 1;
    if (attempts < 12) requestAnimationFrame(tryRestore);
  }
  requestAnimationFrame(tryRestore);
}

// End of screen-navigation.js
//----------------------------
