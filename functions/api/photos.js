const TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;
const UPLOAD_TRANSFORMATION = "c_limit,w_2560,h_2560,q_auto:good";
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

function folder(env) {
  return env.CLOUDINARY_FOLDER || "voron-website/photos";
}

async function hmacSignature(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {
    name: "HMAC",
    hash: "SHA-256"
  }, false, ["sign"]);
  return base64UrlEncode(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}

async function sha1Hex(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", encoder.encode(value)));
  return Array.from(bytes).map(function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
}

async function issueToken(env) {
  const payload = base64UrlEncode(encoder.encode(JSON.stringify({
    scope: "voron-photo-upload",
    expiresAt: Date.now() + TOKEN_LIFETIME_SECONDS * 1000
  })));
  return payload + "." + await hmacSignature(env.PHOTOS_TOKEN_SECRET || env.CLOUDINARY_API_SECRET, payload);
}

async function tokenIsValid(token, env) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return false;
  const expected = await hmacSignature(env.PHOTOS_TOKEN_SECRET || env.CLOUDINARY_API_SECRET, parts[0]);
  if (expected !== parts[1]) return false;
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

function basicAuth(env) {
  return "Basic " + btoa(env.CLOUDINARY_API_KEY + ":" + env.CLOUDINARY_API_SECRET);
}

async function listPhotos(env, cursor) {
  const url = new URL("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/resources/image/upload");
  url.searchParams.set("prefix", folder(env) + "/");
  url.searchParams.set("max_results", "60");
  url.searchParams.set("context", "true");
  if (cursor) url.searchParams.set("next_cursor", cursor);
  const response = await fetch(url, { headers: { Authorization: basicAuth(env) } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : "Cloudinary list request failed.");
  return {
    photos: (payload.resources || []).map(function (item) {
      return {
        publicId: item.public_id,
        filename: item.filename || item.public_id.split("/").pop(),
        format: item.format,
        url: item.secure_url,
        width: item.width,
        height: item.height,
        bytes: item.bytes,
        createdAt: item.created_at,
        tags: (item.tags || []).filter(function (tag) { return tag !== "voron-website"; }),
        alias: item.context && item.context.custom ? item.context.custom.caption || "" : ""
      };
    }),
    nextCursor: payload.next_cursor || null
  };
}

async function signedCloudinaryParameters(env, parameters) {
  const timestamp = Math.floor(Date.now() / 1000);
  const values = Object.assign({}, parameters, { api_key: env.CLOUDINARY_API_KEY, timestamp: timestamp, type: "upload" });
  const signatureString = Object.keys(values).filter(function (key) {
    return key !== "api_key" && values[key] !== undefined && values[key] !== null;
  }).sort().map(function (key) { return key + "=" + values[key]; }).join("&") + env.CLOUDINARY_API_SECRET;
  return Object.assign(values, { signature: await sha1Hex(signatureString) });
}

async function uploadSignature(env, optimize) {
  const timestamp = Math.floor(Date.now() / 1000);
  const transformation = optimize === false ? null : UPLOAD_TRANSFORMATION;
  const parts = ["folder=" + folder(env), "timestamp=" + timestamp];
  if (transformation) parts.push("transformation=" + transformation);
  const result = {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp: timestamp,
    folder: folder(env),
    signature: await sha1Hex(parts.join("&") + env.CLOUDINARY_API_SECRET)
  };
  if (transformation) result.transformation = transformation;
  return result;
}

async function cloudinaryResource(env, publicId) {
  const encodedId = publicId.split("/").map(encodeURIComponent).join("/");
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) +
    "/resources/image/upload/" + encodedId, { headers: { Authorization: basicAuth(env) } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : "Cloudinary photo lookup failed.");
  return payload;
}

async function explicitPhotoUpdate(env, publicId, changes) {
  if (!publicId || !String(publicId).startsWith(folder(env) + "/")) return respond(400, { error: "The requested photo is outside this project folder." });
  const resource = await cloudinaryResource(env, publicId);
  const parameters = { public_id: publicId };
  if (changes.tag) {
    const tags = new Set((resource.tags || []).filter(function (tag) { return tag && tag !== "voron-website"; }));
    tags.add(String(changes.tag).trim());
    parameters.tags = Array.from(tags).join(",");
  }
  if (Object.prototype.hasOwnProperty.call(changes, "alias")) {
    parameters.context = "caption=" + String(changes.alias || "").trim().replace(/[|=]/g, " ");
  }
  const form = new URLSearchParams(await signedCloudinaryParameters(env, parameters));
  const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/image/explicit", {
    method: "POST",
    body: form
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : "Cloudinary photo update failed.");
  return respond(200, {
    publicId: publicId,
    alias: payload.context && payload.context.custom ? payload.context.custom.caption || "" : String(changes.alias || resource.context && resource.context.custom && resource.context.custom.caption || ""),
    tags: (payload.tags || (parameters.tags ? parameters.tags.split(",") : resource.tags || [])).filter(function (tag) { return tag !== "voron-website"; })
  });
}

async function removePhotoTag(env, publicId, tag) {
  if (!publicId || !String(publicId).startsWith(folder(env) + "/")) return respond(400, { error: "The requested photo is outside this project folder." });
  const cleanTag = String(tag || "").trim();
  if (!cleanTag || cleanTag === "voron-website") return respond(400, { error: "That internal tag is not editable." });
  const url = new URL("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) +
    "/resources/image/tags/" + encodeURIComponent(cleanTag));
  url.searchParams.append("public_ids[]", publicId);
  const response = await fetch(url, { method: "DELETE", headers: { Authorization: basicAuth(env) } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : "Cloudinary tag removal failed.");
  const resource = await cloudinaryResource(env, publicId);
  return respond(200, {
    publicId: publicId,
    alias: resource.context && resource.context.custom ? resource.context.custom.caption || "" : "",
    tags: (resource.tags || []).filter(function (item) { return item !== "voron-website"; })
  });
}

async function deletePhoto(env, publicId) {
  if (!publicId || !String(publicId).startsWith(folder(env) + "/")) return respond(400, { error: "The requested photo is outside this project folder." });
  const url = new URL("https://api.cloudinary.com/v1_1/" + encodeURIComponent(env.CLOUDINARY_CLOUD_NAME) + "/resources/image/upload");
  url.searchParams.append("public_ids[]", publicId);
  url.searchParams.set("invalidate", "true");
  const response = await fetch(url, { method: "DELETE", headers: { Authorization: basicAuth(env) } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error && payload.error.message ? payload.error.message : "Cloudinary delete request failed.");
  return respond(200, { publicId: publicId });
}

export async function onRequest(context) {
  const env = context.env;
  const missing = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "PHOTOS_UPLOAD_PASSWORD"]
    .filter(function (name) { return !env[name]; });
  if (missing.length) return respond(503, { error: "Photo storage is not configured. Missing Cloudflare variables: " + missing.join(", ") + "." });
  try {
    if (context.request.method === "GET") {
      const url = new URL(context.request.url);
      if (url.searchParams.get("action") !== "list") return respond(400, { error: "Unknown photo action." });
      return respond(200, await listPhotos(env, url.searchParams.get("cursor")));
    }
    if (context.request.method !== "POST") return respond(405, { error: "Method not allowed." });
    const body = await context.request.json();
    if (body.action === "session") {
      if (body.password !== env.PHOTOS_UPLOAD_PASSWORD) return respond(401, { error: "Incorrect photo upload password." });
      return respond(200, { token: await issueToken(env), expiresAt: Date.now() + TOKEN_LIFETIME_SECONDS * 1000 });
    }
    if (!await tokenIsValid(requestToken(context.request), env)) return respond(401, { error: "The photo upload session is missing or expired. Sign in again." });
    if (body.action === "signature") return respond(200, await uploadSignature(env, body.optimize));
    if (body.action === "update") {
      if (Object.prototype.hasOwnProperty.call(body, "removeTag")) return await removePhotoTag(env, body.publicId, body.removeTag);
      const changes = {};
      if (Object.prototype.hasOwnProperty.call(body, "tag")) changes.tag = body.tag;
      if (Object.prototype.hasOwnProperty.call(body, "alias")) changes.alias = body.alias;
      return await explicitPhotoUpdate(env, body.publicId, changes);
    }
    if (body.action === "delete") return await deletePhoto(env, body.publicId);
    return respond(400, { error: "Unknown photo action." });
  } catch (error) {
    console.error("Cloudflare photo service error", error);
    return respond(502, { error: "Cloudinary photo service failed. Check the Cloudflare Pages Function logs." });
  }
}
