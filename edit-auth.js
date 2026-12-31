// Start of edit-auth.js
//
const EDIT_AUTH_KEY = projectStorageKey("voron_edit_auth_v1");
const EDIT_UNLOCK_KEY = projectStorageKey("voron_edit_unlocked");
let editAuthMode = "unlock";

function authBytes(value) { return new TextEncoder().encode(value); }

async function derivePassword(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g).map(function (hex) { return parseInt(hex, 16); }));
  const key = await crypto.subtle.importKey("raw", authBytes(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: salt,
    iterations: 210000,
    hash: "SHA-256"
  }, key, 256);
  return Array.from(new Uint8Array(bits)).map(function (b) {
    return b.toString(16).padStart(2, "0");
  }).join("");
}

function randomSalt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16))).map(function (b) {
    return b.toString(16).padStart(2, "0");
  }).join("");
}

async function getStoredPassword() {
  const raw = localStorage.getItem(EDIT_AUTH_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (error) { return null; }
}

async function openEditAuth() {
  const modal = document.getElementById("editAuthModal");
  editAuthMode = "unlock";
  let stored = await getStoredPassword();
  if (!stored) {
    stored = { salt: randomSalt(), hash: "" };
    stored.hash = await derivePassword(window.EDIT_AUTH_CONFIG.defaultPassword, stored.salt);
    localStorage.setItem(EDIT_AUTH_KEY, JSON.stringify(stored));
  }
  setAuthFields("Unlock Edit Mode", ["editPassword"], "unlock");
  modal.hidden = false;
  document.getElementById("editPassword").focus();
}

function openLockEdit() {
  setAuthFields("Lock Edit Mode", [], "lock");
  document.getElementById("signOutLockBtn").hidden = false;
  document.getElementById("lockChangePasswordBtn").hidden = false;
  document.getElementById("editAuthModal").hidden = false;
}

async function signOutEdit() {
  if (mode === "edit" && sharedProjectDirty && !await settleSharedProjectBeforeLeavingEdit()) return false;
  sessionStorage.removeItem(EDIT_UNLOCK_KEY);
  sessionStorage.removeItem(CLOUDINARY_AUTH_KEY);
  cancelSharedPhotoAuthorization();
  document.getElementById("editAuthModal").hidden = true;
  mode = "view";
  render();
  return true;
}

function setAuthFields(title, visibleIds, mode) {
  editAuthMode = mode;
  document.getElementById("editAuthTitle").textContent = title;
  document.getElementById("editAuthMessage").textContent = "";
  ["editPassword", "sharedPhotoPassword", "editRecoveryCode", "editNewPassword", "editConfirmPassword"].forEach(function (id) {
    const field = document.getElementById(id);
    field.hidden = !visibleIds.includes(id);
    field.value = "";
  });
  document.querySelector("#editAuthForm button[type='submit']").textContent =
    mode === "unlock" ? "Sign In" : (mode === "shared" ? "Authorize" : "Save Password");
  document.querySelector("#editAuthForm button[type='submit']").hidden = mode === "lock";
  document.getElementById("signOutLockBtn").hidden = mode !== "lock";
  document.getElementById("lockChangePasswordBtn").hidden = mode !== "lock";
  document.getElementById("forgotPasswordBtn").hidden = mode !== "unlock";
}

async function setPassword(password) {
  const stored = { salt: randomSalt(), hash: "" };
  stored.hash = await derivePassword(password, stored.salt);
  localStorage.setItem(EDIT_AUTH_KEY, JSON.stringify(stored));
  sessionStorage.setItem(EDIT_UNLOCK_KEY, "1");
}

async function unlockEdit(password) {
  const attemptsKey = projectStorageKey("voron_edit_attempts");
  const lockedKey = projectStorageKey("voron_edit_locked_until");
  const lockedUntil = Number(sessionStorage.getItem(lockedKey) || 0);
  if (lockedUntil > Date.now()) return false;
  let stored = await getStoredPassword();
  if (!stored) return false;
  const hash = await derivePassword(password, stored.salt);
  if (hash !== stored.hash) {
    const attempts = Number(sessionStorage.getItem(attemptsKey) || 0) + 1;
    sessionStorage.setItem(attemptsKey, String(attempts));
    if (attempts >= 5) sessionStorage.setItem(lockedKey, String(Date.now() + 15 * 60 * 1000));
    return false;
  }
  sessionStorage.removeItem(attemptsKey);
  sessionStorage.removeItem(lockedKey);
  sessionStorage.setItem(EDIT_UNLOCK_KEY, "1");
  return true;
}

function isEditUnlocked() { return sessionStorage.getItem(EDIT_UNLOCK_KEY) === "1"; }
// End of edit-auth.js
//--------------------

registerHelp({
  id: "security", title: "Edit protection and limits", order: 70,
  paragraphs: ["Edit Mode is protected by a browser-local password flow. Server-authorized photo and shared-project actions use a second, one-time shared password for the current tab; it is entered in the same in-site authorization modal rather than a browser alert."],
  items: ["Five failed password attempts trigger a 15-minute lockout in that tab. The small lock button beside View/Edit Mode locks immediately; Change Password and recovery are available from the Help breadcrumbs.", "This is a static-site convenience lock, not server-side authentication. Anyone with source access can inspect the shipped configuration; do not treat it as a security boundary for sensitive data.", "Deletion in the Outline preview requires the password and explicit checkbox confirmation."],
  links: [{ id: "outline-delete", label: "Outline delete preview" }, { id: "storage", label: "Saving and portability" }]
});
