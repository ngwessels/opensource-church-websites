const INVALID_HOSTS = new Set(["0.0.0.0", "[::]", "::", ""]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
/** Cloud Run / Firebase App Hosting rewrite Host to the backend, not the public parish domain. */
const PROXY_HOST_SUFFIXES = [".a.run.app", ".run.app", ".hosted.app"];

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
 * @param {string | null | undefined} raw
 * @returns {string}
 */
function firstHeaderValue(raw) {
  return raw?.split(",")[0]?.trim() || "";
}

/**
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
export function hostnameFromHostHeader(raw) {
  const host = firstHeaderValue(raw);
  if (!host) return null;
  try {
    const hostname = new URL(`http://${host}`).hostname.toLowerCase();
    return hostname || null;
  } catch {
    return host.replace(/:\d+$/, "").toLowerCase() || null;
  }
}

/**
 * Platform bind addresses and App Hosting / Cloud Run backend hostnames.
 * These are proxy hops, not WebAuthn relying-party hosts.
 *
 * @param {string | null | undefined} hostname
 */
export function isProxyBackendHostname(hostname) {
  if (!hostname) return false;
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host || INVALID_HOSTS.has(host)) return true;
  return PROXY_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * @param {Request | { headers: Headers }} request
 */
export function readRequestOrigin(request) {
  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) return normalizeOrigin(originHeader);

  const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
  const hostHeader = firstHeaderValue(request.headers.get("host"));
  const forwardedHostname = hostnameFromHostHeader(forwardedHost);
  const host =
    forwardedHost && forwardedHostname && !isProxyBackendHostname(forwardedHostname)
      ? forwardedHost
      : hostHeader;
  if (!host) return null;
  const hostname = hostnameFromHostHeader(host);
  if (!hostname || INVALID_HOSTS.has(hostname) || isProxyBackendHostname(hostname)) return null;
  const proto =
    firstHeaderValue(request.headers.get("x-forwarded-proto")) ||
    (LOCAL_HOSTS.has(hostname) ? "http" : "https");
  return normalizeOrigin(`${proto}://${host}`);
}

/**
 * @param {string} hostname
 * @param {string} originHostname
 * @param {string[]} allowedOrigins
 */
function hostnameAllowedForOrigin(hostname, originHostname, allowedOrigins) {
  if (hostname === originHostname) return true;
  return allowedOrigins.some((item) => {
    try {
      return new URL(item).hostname === hostname;
    } catch {
      return false;
    }
  });
}

function rejectHost() {
  const err = new Error("webauthn_host_rejected");
  err.status = 403;
  throw err;
}

/**
 * After Origin is allowlisted, accept App Hosting / Cloudflare proxy Host values.
 * A public Host or x-forwarded-host that is not the ceremony host is still rejected.
 *
 * @param {Request | { headers: Headers }} request
 * @param {URL} originUrl
 * @param {string[]} allowedOrigins
 */
function assertPublicHostCompatible(request, originUrl, allowedOrigins) {
  const originHostname = originUrl.hostname.toLowerCase();
  const forwardedHostname = hostnameFromHostHeader(request.headers.get("x-forwarded-host"));
  const hostHostname = hostnameFromHostHeader(request.headers.get("host"));

  if (forwardedHostname && !isProxyBackendHostname(forwardedHostname)) {
    if (!hostnameAllowedForOrigin(forwardedHostname, originHostname, allowedOrigins)) {
      rejectHost();
    }
  }

  if (!hostHostname || isProxyBackendHostname(hostHostname)) return;
  if (!hostnameAllowedForOrigin(hostHostname, originHostname, allowedOrigins)) {
    rejectHost();
  }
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
  assertPublicHostCompatible(options.request, originUrl, allowedOrigins);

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
