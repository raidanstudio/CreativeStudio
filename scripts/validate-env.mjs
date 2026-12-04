import fs from "node:fs";
import path from "node:path";

const profiles = {
  "free-policy": {
    required: [
      "BILLING_POLICY",
      "ALLOW_PAID_SERVICES",
      "ALLOW_USAGE_OVERAGE",
      "ALLOW_PAID_AI_APIS",
      "ALLOW_PLAN_UPGRADES"
    ],
    exact: {
      BILLING_POLICY: "free_only",
      ALLOW_PAID_SERVICES: "false",
      ALLOW_USAGE_OVERAGE: "false",
      ALLOW_PAID_AI_APIS: "false",
      ALLOW_PLAN_UPGRADES: "false"
    }
  },
  "cloud-api": {
    required: ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_URL", "AUTH_SECRET"],
    exact: {}
  },
  supabase: {
    required: ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "DATABASE_URL"],
    exact: {}
  },
  zilliz: {
    required: ["ZILLIZ_CLOUD_URI", "ZILLIZ_CLOUD_TOKEN"],
    exact: {}
  },
  neo4j: {
    required: ["NEO4J_URI", "NEO4J_USERNAME", "NEO4J_PASSWORD"],
    exact: {}
  },
  r2: {
    required: ["R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"],
    exact: {}
  },
  "local-sync": {
    required: [],
    exact: {}
  }
};

const args = process.argv.slice(2);
const readOption = (name, fallback) => {
  const inline = args.find((arg) => arg.startsWith("--" + name + "="));
  if (inline) return inline.slice(name.length + 3);
  const index = args.indexOf("--" + name);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith("--")
    ? args[index + 1]
    : fallback;
};

const profileName = readOption("profile", "free-policy");
const filePath = readOption("file", "");
const profile = profiles[profileName];

if (!profile) {
  console.error("Unknown profile: " + profileName + ". Choose: " + Object.keys(profiles).join(", "));
  process.exit(2);
}

// Cloud deployments normally inject variables into process.env.
// --file is an optional local test fixture, never a requirement for the Windows sync folder.
const values = new Map(Object.entries(process.env));
if (filePath) {
  if (!fs.existsSync(filePath)) {
    console.error("Environment file not found: " + filePath);
    process.exit(2);
  }
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
}

if (profileName === "local-sync") {
  const root = values.get("LOCAL_SYNC_ROOT") || "D:\\CreativeStudio";
  if (!path.isAbsolute(root) || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    console.error("Local sync root is missing or invalid: " + root);
    process.exit(1);
  }
  console.log("Local sync root passed. No credentials are required in this workspace.");
  process.exit(0);
}

const missing = profile.required.filter((key) => {
  const value = values.get(key);
  return !value || value === "__SET_ME__" || value.includes("__SET_ME__");
});
const invalid = Object.entries(profile.exact)
  .filter(([key, expected]) => values.get(key) !== expected)
  .map(([key]) => key);

if (missing.length || invalid.length) {
  console.error("Profile '" + profileName + "' failed. Missing/placeholder or invalid variable names:");
  for (const key of [...missing, ...invalid]) console.error("- " + key);
  console.error("Values were not printed.");
  process.exit(1);
}

console.log("Profile '" + profileName + "' passed. Checked " + (profile.required.length + Object.keys(profile.exact).length) + " variable names; values were not printed.");
