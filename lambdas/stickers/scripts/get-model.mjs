// Fetches the background removal model (ISNet, 179 MB) and checks it's the right file.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const url = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx";
const md5 = "fc16ebd8b0c10d971d3513d564d01e29"; // the one rembg itself checks for
const file = new URL("../model/isnet-general-use.onnx", import.meta.url);
const matches = (data) => createHash("md5").update(data).digest("hex") === md5;

if (existsSync(file) && matches(readFileSync(file))) {
  console.log("The model is already here.");
} else {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download answered ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!matches(data)) throw new Error("The download doesn't match the expected file, so it wasn't saved.");
  mkdirSync(new URL("../model/", import.meta.url), { recursive: true });
  writeFileSync(file, data);
  console.log("Saved the model.");
}
