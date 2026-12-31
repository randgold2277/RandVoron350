const STATE_KEY = "project-state";
const MAX_STATE_BYTES = 2 * 1024 * 1024;
const encoder = new TextEncoder();

function respond(status, body) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function base64UrlEncode(bytes) {
  let binary = "";
  bytes.forEach(function (byte) { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlDecode(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const text = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(text);
  return Uint8Array.from(binary, function (character) { return character.charCodeAt(0); });
}

async function hmacSignature(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {
    name: "HMAC",
    hash: "SHA-256"
  }, false, ["sign"]);
  return base64UrlEncode(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

async function tokenIsValid(token, env) {
  const secret = env.PHOTOS_TOKEN_SECRET || env.CLOUDINARY_API_SECRET;
  const parts = String(token || "").split(".");
  if (!secret || parts.length !== 2) return false;
  if (await hmacSignature(secret, parts[0]) !== parts[1]) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    return payload.scope === "voron-photo-upload" && Number(payload.expiresAt) > Date.now();
  } catch (error) {
    return false;
  }
}

function requestToken(request) {
  const header = request.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function validProject(data) {
  return data && typeof data === "object" && Array.isArray(data.nodes) && data.nodes.length <= 5000;
}

async function readExistingCloudinaryState(env) {
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return null;
  const cloudinaryFolder = env.CLOUDINARY_FOLDER || "voron-website/photos";
  const publicId = cloudinaryFolder.split("/").slice(0, -1).join("/") + "/project-state";
  const encodedId = publicId.split("/").map(encodeURIComponent).join("/");
  const auth = "Basic " + btoa(env.CLOUDINARY_API_KEY + ":" + env.CLOUDINARY_API_SECRET);
  const resourceResponse = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) +
    "/resources/raw/upload/" + encodedId, { headers: { Authorization: auth } });
  if (resourceResponse.status === 404) return null;
  const resource = await resourceResponse.json();
  if (!resourceResponse.ok) {
    console.warn("Skipping optional Cloudinary state migration", resource.error && resource.error.message);
    return null;
  }
  try {
    const dataResponse = await fetch(resource.secure_url, { cache: "no-store" });
    if (!dataResponse.ok) return null;
    return await dataResponse.json();
  } catch (error) {
    console.warn("Skipping optional Cloudinary state migration", error);
    return null;
  }
}

export async function onRequest(context) {
  const env = context.env;
  if (!env.PROJECT_STATE_KV) return respond(503, {
    error: "Shared project storage is not configured.",
    detail: "Bind a Cloudflare KV namespace as PROJECT_STATE_KV."
  });
  try {
    if (context.request.method === "GET") {
      let stored = await env.PROJECT_STATE_KV.get(STATE_KEY, "json");
      if (!stored) {
        stored = await readExistingCloudinaryState(env);
        if (stored) await env.PROJECT_STATE_KV.put(STATE_KEY, JSON.stringify(stored));
      }
      return respond(200, stored ? { exists: true, revision: stored.revision, data: stored.data } : { exists: false });
    }
    if (context.request.method !== "POST") return respond(405, { error: "Method not allowed." });
    if (!await tokenIsValid(requestToken(context.request), env)) {
      return respond(401, { error: "Unlock the shared edit/photo session before publishing project changes." });
    }
    const text = await context.request.text();
    if (encoder.encode(text).byteLength > MAX_STATE_BYTES) return respond(413, { error: "Project data exceeds the 2 MB shared-save limit." });
    let body;
    try { body = JSON.parse(text); }
    catch (error) { return respond(400, { error: "Invalid project JSON." }); }
    if (!validProject(body.data)) return respond(400, { error: "Project data is invalid." });
    let current = await env.PROJECT_STATE_KV.get(STATE_KEY, "json");
    if (!current) {
      current = await readExistingCloudinaryState(env);
      if (current) await env.PROJECT_STATE_KV.put(STATE_KEY, JSON.stringify(current));
    }
    if (current && body.expectedRevision !== current.revision) {
      return respond(409, {
        error: "The shared project changed in another editor. Reload the latest shared project before saving again.",
        revision: current.revision,
        data: current.data
      });
    }
    const revision = new Date().toISOString();
    const data = JSON.parse(JSON.stringify(body.data));
    data.snapshotRevision = revision;
    await env.PROJECT_STATE_KV.put(STATE_KEY, JSON.stringify({ revision: revision, data: data }));
    return respond(200, { revision: revision, data: data });
  } catch (error) {
    console.error("Cloudflare shared project state error", error);
    return respond(502, { error: "Shared project storage is unavailable. Changes remain in this browser." });
  }
}
