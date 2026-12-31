const fs = require("fs");
const path = require("path");

const root = __dirname;
const output = path.join(root, "dist");
const excluded = new Set([
  ".git",
  ".gitignore",
  ".wrangler",
  "dist",
  "node_modules",
  "netlify",
  "package-lock.json",
  "package.json",
  "cloudflare-build.js",
  "cloudflare-deploy.md"
]);

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const name of fs.readdirSync(root)) {
  if (excluded.has(name)) continue;
  fs.cpSync(path.join(root, name), path.join(output, name), { recursive: true });
}

console.log("Cloudflare Pages output created in dist/");
