// Builds the app and puts it online. Usage: npm run deploy
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("..", import.meta.url));
const infra = fileURLToPath(new URL("../../infra", import.meta.url));
const run = (command, args, options = {}) => execFileSync(command, args, { cwd: web, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...options });

// Without these the live site would open but not work
const settings = existsSync(`${web}/.env.local`) ? readFileSync(`${web}/.env.local`, "utf8") : "";
for (const name of ["VITE_NEON_URL", "VITE_FILES_URL", "VITE_STICKERS_URL", "VITE_LIVE_HOST"]) {
  if (!new RegExp(`^${name}=\\S+`, "m").test(settings)) throw new Error(`Set ${name} in web/.env.local first.`);
}

const outputs = JSON.parse(run("terraform", ["output", "-json"], { cwd: infra }));
if (!outputs.deploy) throw new Error("The site doesn't exist yet. Run terraform apply in infra first.");
const { bucket, distribution, profile, region } = outputs.deploy.value;
const aws = (...args) => run("aws", [...args, "--region", region, ...(profile ? ["--profile", profile] : [])]);

console.log("Building...");
execFileSync("npm run build", { cwd: web, stdio: "inherit", shell: true });

console.log("Uploading...");
// These have a fingerprint in their names, so browsers can keep them forever. Old ones stay for tabs that are still open.
aws("s3", "sync", "dist/assets", `s3://${bucket}/assets`, "--cache-control", "public, max-age=31536000, immutable", "--only-show-errors");
// index.html goes last, once everything it points to is there
aws("s3", "sync", "dist", `s3://${bucket}`, "--exclude", "assets/*", "--exclude", "index.html", "--cache-control", "public, max-age=86400", "--only-show-errors");
aws("s3", "cp", "dist/index.html", `s3://${bucket}/index.html`, "--cache-control", "no-cache", "--only-show-errors");
aws("cloudfront", "create-invalidation", "--distribution-id", distribution, "--paths", "/index.html", "/*.svg", "/*.webp");

console.log(`Done. It's live at ${outputs.site_url.value}`);
