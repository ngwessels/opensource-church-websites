const INVALID_HOSTS = new Set(["0.0.0.0", "[::]", "::", ""]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeOrigin(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (INVALID_HOSTS.has(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * @param {string} hostname
 */
export function rpIdFromHostname(hostname) {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (LOCAL_HOSTS.has(host)) return host;
  return host.startsWith("www.") ? host.slice(4) : host;
}

/**
 * Collect trusted origins from site config and public URL env vars.
 * Arbitrary Host / Origin headers are never added to this list.
 *
 * @param {object} [options]
 * @param {object | null} [options.siteConfig]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {boolean} [options.includeLocalDev]
 */
export function collectAllowedOrigins(options = {}) {
  const env = options.env ?? process.env;
  const includeLocalDev = options.includeLocalDev ?? env.NODE_ENV !== "production";
  /** @type {Set<string>} */
  const origins = new Set();

  const candidates = [
    options.siteConfig?.canonicalDomain,
    env.NEXT_PUBLIC_SITE_URL,
    env.NEXT_PUBLIC_APP_URL,
    env.WEBAUTHN_ALLOWED_ORIGINS,
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string" || !candidate.trim()) continue;
    for (const part of candidate.split(",")) {
      addOriginAndWwwApexPair(origins, part);
    }
  }

  if (includeLocalDev) {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
    origins.add("http://localhost:3001");
    origins.add("http://127.0.0.1:3001");
  }

  return [...origins];
}

/**
 * @param {Set<string>} origins
 * @param {string} raw
 */
function addOriginAndWwwApexPair(origins, raw) {
  const origin = normalizeOrigin(raw);
  if (!origin) return;
  origins.add(origin);
  try {
    const url = new URL(origin);
    if (LOCAL_HOSTS.has(url.hostname)) return;
    const host = url.hostname.toLowerCase();
    if (host.startsWith("www.")) {
      origins.add(`${url.protocol}//${host.slice(4)}${url.port ? `:${url.port}` : ""}`);
    } else if (host.includes(".")) {
      origins.add(`${url.protocol}//www.${host}${url.port ? `:${url.port}` : ""}`);
    }
  } catch {
    // Ignore malformed companion origins.
  }
}

/**
 * @param {Request | { headers: Headers }} request
 */
export function readRequestOrigin(request) {
  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) return normalizeOrigin(originHeader);

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.split(",")[0]?.trim();
  const host = forwardedHost || hostHeader;
  if (!host) return null;
  const hostname = host.split(":")[0]?.toLowerCase();
  if (!hostname || INVALID_HOSTS.has(hostname)) return null;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    (LOCAL_HOSTS.has(hostname) ? "http" : "https");
  return normalizeOrigin(`${proto}://${host}`);
}

/**
 * Resolve rpID, rpName, and origin for a request. Fails closed on untrusted hosts.
 *
 * @param {object} options
 * @param {Request | { headers: Headers }} options.request
 * @param {object | null} [options.siteConfig]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {boolean} [options.includeLocalDev]
 */
export function resolveRelyingParty(options) {
  const env = options.env ?? process.env;
  const allowedOrigins = collectAllowedOrigins({
    siteConfig: options.siteConfig,
    env,
    includeLocalDev: options.includeLocalDev,
  });
  if (allowedOrigins.length === 0) {
    const err = new Error("webauthn_origin_unconfigured");
    err.status = 400;
    throw err;
  }

  const requestOrigin = readRequestOrigin(options.request);
  if (!requestOrigin || !allowedOrigins.includes(requestOrigin)) {
    const err = new Error("webauthn_origin_rejected");
    err.status = 403;
    throw err;
  }

  const originUrl = new URL(requestOrigin);
  const hostHeader = options.request.headers.get("host")?.split(",")[0]?.trim();
  if (hostHeader) {
    const hostName = hostHeader.split(":")[0]?.toLowerCase();
    if (hostName && hostName !== originUrl.hostname && !allowedOrigins.some((item) => new URL(item).hostname === hostName)) {
      const err = new Error("webauthn_host_rejected");
      err.status = 403;
      throw err;
    }
  }

  const rpId = rpIdFromHostname(originUrl.hostname);
  const rpName =
    (typeof options.siteConfig?.name === "string" && options.siteConfig.name.trim()) ||
    env.WEBAUTHN_RP_NAME ||
    "Parish website";

  return {
    rpId,
    rpName,
    origin: requestOrigin,
    allowedOrigins,
  };
}

/**
 * Confirm clientDataJSON.origin is the ceremony origin and allowlisted.
 * @param {string} clientOrigin
 * @param {{ origin: string, allowedOrigins: string[], rpId: string }} rp
 */
export function assertClientOrigin(clientOrigin, rp) {
  const normalized = normalizeOrigin(clientOrigin);
  if (!normalized || normalized !== rp.origin || !rp.allowedOrigins.includes(normalized)) {
    throw new Error("webauthn_client_origin_mismatch");
  }
  const hostname = new URL(normalized).hostname.toLowerCase();
  if (hostname !== rp.rpId && hostname !== `www.${rp.rpId}` && !(rp.rpId === "localhost" && hostname === "localhost")) {
    if (!(rp.rpId === "127.0.0.1" && hostname === "127.0.0.1")) {
      throw new Error("webauthn_rpid_mismatch");
    }
  }
}
