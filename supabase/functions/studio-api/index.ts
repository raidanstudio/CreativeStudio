const CF_TEAM = "yemenjpt.cloudflareaccess.com";
const CF_ISSUER = "https://yemenjpt.cloudflareaccess.com";
const ALLOWED_AUDIENCES = new Set([
  "57b2ce8d5d752a4b734eb283d395f0373f0aba38ac49731e56867a8644f86cb8",
  "d2efe6c11b268e23d018a86988706bc97ab9089d1e5f76a13124fb5aaa20368a",
  "4e5b94f91254c3d4c1443d32279c4b317ad621e25202a69fa1227d9f0e3b756d",
  "dcac89cb6175d3101ae637d886691956224e8762192ee5e8d76e372e27c6bd02"
]);

let jwksCache = null;

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function getAccessKeys() {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  const response = await fetch("https://" + CF_TEAM + "/cdn-cgi/access/certs", {
    headers: { "Accept": "application/json" }
  });
  if (!response.ok) throw new Error("Access JWKS unavailable (" + response.status + ")");
  const body = await response.json();
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error("Access JWKS response did not contain keys");
  }
  jwksCache = { keys: body.keys, expiresAt: Date.now() + 5 * 60 * 1000 };
  return body.keys;
}

async function verifyAccessToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Access token");
  const header = decodeJsonPart(parts[0]);
  const claims = decodeJsonPart(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Unsupported Access token signature");
  }
  if (claims.iss !== CF_ISSUER) throw new Error("Invalid Access token issuer");
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= now) throw new Error("Access token expired");
  if (typeof claims.nbf === "number" && claims.nbf > now + 60) throw new Error("Access token is not active");
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.some((aud) => typeof aud === "string" && ALLOWED_AUDIENCES.has(aud))) {
    throw new Error("Access token audience is not allowed");
  }
  const keys = await getAccessKeys();
  const jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    jwksCache = null;
    throw new Error("Access signing key not found");
  }
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Error("Access token signature is invalid");
  return claims;
}

function cors(request) {
  const origin = request.headers.get("origin") || "";
  const allowed = new Set(["https://portal.raidanstudio.com", "https://api.raidanstudio.com"]);
  if (!allowed.has(origin)) return { "Vary": "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-CF-Access-JWT",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  };
}

function response(data, status, request) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(request ? cors(request) : {})
    }
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
  if (request.method !== "POST") return response({ error: "method_not_allowed" }, 405, request);

  const token = request.headers.get("x-cf-access-jwt");
  if (!token) return response({ error: "unauthorized", message: "Cloudflare Access token is required." }, 401, request);

  let claims;
  try {
    claims = await verifyAccessToken(token);
  } catch (error) {
    return response({ error: "unauthorized", message: error instanceof Error ? error.message : "Access verification failed." }, 401, request);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return response({ error: "invalid_json" }, 400, request);
  }

  const action = typeof body.action === "string" ? body.action : "";
  const payload = body.payload && typeof body.payload === "object" ? body.payload : {};

  if (action === "auth_check") {
    return response({
      authenticated: true,
      user: {
        email: typeof claims.email === "string" ? claims.email : null,
        name: typeof claims.name === "string" ? claims.name : null,
        subject: typeof claims.sub === "string" ? claims.sub : null
      },
      expires_at: claims.exp
    }, 200, request);
  }

  if (!/^(dashboard|series|episodes|episode_detail|characters|locations|shots|assets|tasks|agents|nodes|pending_commands|jobs|approvals|activity|get_asset|create_asset|create_task|update_task|create_agent|update_agent|create_approval|update_episode|update_character|update_location|update_scene|update_shot|register_node|create_local_command|record_sync_event)$/.test(action)) {
    return response({ error: "unsupported_action" }, 400, request);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const namedSecretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  let secretKey = Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secretKey && namedSecretKeys) {
    try {
      const parsed = JSON.parse(namedSecretKeys);
      const values = parsed && typeof parsed === "object" ? Object.values(parsed) : [];
      secretKey = values.find((value) => typeof value === "string" && value.startsWith("sb_secret_"))
        || values.map((value) => value && typeof value === "object" ? value.key : null).find((value) => typeof value === "string" && value.startsWith("sb_secret_"));
    } catch {
      secretKey = null;
    }
  }
  if (!supabaseUrl || !secretKey) {
    return response({ error: "backend_not_configured", missing: [
      ...(!supabaseUrl ? ["SUPABASE_URL"] : []),
      ...(!secretKey ? ["SUPABASE_SECRET_KEY"] : [])
    ] }, 503, request);
  }

  const rpcResponse = await fetch(supabaseUrl + "/rest/v1/rpc/creativestudio_api", {
    method: "POST",
    headers: {
      "apikey": secretKey,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      p_action: action,
      p_payload: { ...payload, actor: typeof claims.email === "string" ? claims.email : "cloudflare-access-user" }
    })
  });

  const text = await rpcResponse.text();
  let result;
  try { result = text ? JSON.parse(text) : null; }
  catch { result = { raw: text.slice(0, 500) }; }

  if (!rpcResponse.ok) {
    const message = typeof result === "object" && result && "message" in result
      ? String(result.message)
      : "Database API returned " + rpcResponse.status;
    const status = rpcResponse.status === 400 ? 400 : rpcResponse.status === 404 ? 404 : 500;
    return response({ error: "database_error", message }, status, request);
  }
  return response(result, 200, request);
});
