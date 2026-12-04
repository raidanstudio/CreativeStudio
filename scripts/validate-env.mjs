import fs from "node:fs";

const profiles = {
  local: ["APP_ENV", "LOCAL_STUDIO_ROOT", "PRODUCTION_MANUAL_APPROVAL"],
  api: ["APP_ENV", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_URL", "AUTH_SECRET"],
  data: ["SUPABASE_URL", "ZILLIZ_CLOUD_URI", "ZILLIZ_CLOUD_TOKEN", "NEO4J_URI", "NEO4J_USERNAME", "NEO4J_PASSWORD", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]
};

const args = process.argv.slice(2);
const readOption = (name, fallback) => {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--") ? args[index + 1] : fallback;
};
const profile = readOption("profile", "local");
const file = readOption("file", ".env");

if (!profiles[profile]) {
  console.error(`Unknown profile: ${profile}. Choose: ${Object.keys(profiles).join(", ")}`);
  process.exit(2);
}
if (!fs.existsSync(file)) {
  console.error(`Environment file not found: ${file}`);
  console.error("Copy .env.example to .env and fill it locally.");
  process.exit(2);
}

const values = new Map();
for (const rawLine of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!match) continue;
  let value = match[2].trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  values.set(match[1], value);
}

const missing = profiles[profile].filter((key) => {
  const value = values.get(key);
  return !value || value === "__SET_ME__" || value.includes("__SET_ME__");
});
if (missing.length) {
  console.error(`Profile '${profile}' is incomplete. Missing or placeholder variable names:`);
  for (const key of missing) console.error(`- ${key}`);
  console.error("Values were not printed.");
  process.exit(1);
}
console.log(`Profile '${profile}' passed. Checked ${profiles[profile].length} variable names; values were not printed.`);
