import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts", "src/live.ts"],
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  minify: true,
  // The AWS SDK still uses require() inside, which plain modules don't have.
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});

// Load the result the way AWS will, so a broken bundle fails here and not there.
process.env.NEON_URL ??= "https://ep-check.example.aws.neon.tech/neondb";
process.env.AWS_REGION ??= "us-east-1";
const { handler } = await import("./dist/index.mjs");
const { statusCode } = await handler({ rawPath: "/", headers: {}, requestContext: { http: { method: "POST" } } });
if (statusCode !== 401) throw new Error(`Expected the built function to answer 401, got ${statusCode}`);
const live = await import("./dist/live.mjs");
if ((await live.handler({ authorizationToken: "nobody" })).isAuthorized !== false) throw new Error("The live line's login check let a stranger in");
console.log("Built dist/index.mjs and dist/live.mjs, and they run.");
