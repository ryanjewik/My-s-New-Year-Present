// Packs the function into dist/, with only the parts that run on AWS's Linux.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

if (!existsSync("model/isnet-general-use.onnx")) throw new Error("Get the model first: npm run model");
const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
rmSync("dist", { recursive: true, force: true });

await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.mjs",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  minify: true,
  external: ["onnxruntime-node", "sharp"], // these come with compiled parts
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

// Load it the way AWS will, using this computer's own compiled parts
Object.assign(process.env, { NEON_URL: "https://ep-check.example.aws.neon.tech/neondb", AWS_REGION: "us-east-1" });
const { handler } = await import("../dist/index.mjs");
const { statusCode } = await handler({ rawPath: "/", headers: {}, requestContext: { http: { method: "POST" } } });
if (statusCode !== 401) throw new Error(`Expected the built function to answer 401, got ${statusCode}`);

writeFileSync("dist/package.json", JSON.stringify({ type: "module", dependencies: { sharp: dependencies.sharp } }));
execSync("npm install --no-audit --no-fund --no-package-lock --os=linux --cpu=x64 --libc=glibc", { cwd: "dist", stdio: "inherit" });

// ONNX Runtime ships every system's version at once, which is far too big, so copy just the one
for (const name of ["onnxruntime-node", "onnxruntime-common"]) {
  mkdirSync(`dist/node_modules/${name}`, { recursive: true });
  for (const part of ["package.json", "dist"]) cpSync(`node_modules/${name}/${part}`, `dist/node_modules/${name}/${part}`, { recursive: true });
}
const { binary } = JSON.parse(readFileSync("node_modules/onnxruntime-node/package.json", "utf8"));
const parts = `bin/napi-v${binary.napi_versions[0]}/linux/x64`;
cpSync(`node_modules/onnxruntime-node/${parts}`, `dist/node_modules/onnxruntime-node/${parts}`, { recursive: true });
console.log("Built dist/, and it runs.");
