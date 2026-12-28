// Creates a login. Run it once for each of you: npm run add-person
// Sign-ups must be switched on in Neon while you do this, then off again.
// No email is sent, and the password goes only to Neon.
import { existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";

if (!process.stdin.isTTY) {
  console.error("Run this directly in a terminal, so the password can stay hidden.");
  process.exit(1);
}

const local = new URL("../.env.local", import.meta.url);
const env = readFileSync(existsSync(local) ? local : new URL("../.env.example", import.meta.url), "utf8");
const base = new URL(env.match(/^VITE_NEON_URL=(\S+)/m)[1]);
base.hostname = base.hostname.replace(".", ".neonauth.");

const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const show = input._writeToOutput;
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    input._writeToOutput = show;
    input.question(question, (answer) => {
      input._writeToOutput = show;
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    if (hidden) input._writeToOutput = () => {};
  });
}

const name = (await ask("Name: ")).trim();
const email = (await ask("Email: ")).trim();
const password = await ask("Password (at least 8 characters, stays hidden): ", true);
const again = await ask("Same password again: ", true);
input.close();

if (password !== again) {
  console.error("Those passwords don't match. Nothing was created.");
  process.exit(1);
}

const response = await fetch(`${base}/auth/sign-up/email`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
  body: JSON.stringify({ name, email, password }),
});
const result = await response.json().catch(() => ({}));

if (response.ok) {
  console.log(`Created a login for ${name}.`);
} else if (result.code === "EMAIL_PASSWORD_SIGN_UP_DISABLED") {
  console.error("Sign-ups are switched off in Neon. Switch them on, then run this again.");
  process.exitCode = 1;
} else {
  console.error(`Neon said no: ${result.message ?? response.status}`);
  process.exitCode = 1;
}
