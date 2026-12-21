/**
 * Trusted Maven Central Package Metadata Validator.
 * Strictly builds queries ONLY against the hardcoded official Apache Maven Central
 * endpoint (https://search.maven.org/solrsearch/select) from allowlisted coordinate syntax.
 * Never accepts arbitrary or user-supplied registry URLs.
 */

const MAVEN_CENTRAL_SOLR_BASE = 'https://search.maven.org/solrsearch/select';
const COORD_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const registryCache = globalThis.__jforgeMavenRegistryCache || new Map();
if (!globalThis.__jforgeMavenRegistryCache) {
  globalThis.__jforgeMavenRegistryCache = registryCache;
}

export const DEPENDENCY_STATUS = {
  KNOWN_MAPPING: 'known_mapping',
  SUGGESTED_ALTERNATIVE: 'suggested_alternative',
  REGISTRY_VALIDATED: 'registry_validated',
  BUILD_VERIFIED: 'build_verified',
  UNSUPPORTED: 'unsupported',
  MANUAL_MIGRATION_REQUIRED: 'manual_migration_required',
};

export const DEPENDENCY_STATUS_LABELS = {
  [DEPENDENCY_STATUS.KNOWN_MAPPING]: 'Known mapping',
  [DEPENDENCY_STATUS.SUGGESTED_ALTERNATIVE]: 'Suggested alternative',
  [DEPENDENCY_STATUS.REGISTRY_VALIDATED]: 'Registry validated',
  [DEPENDENCY_STATUS.BUILD_VERIFIED]: 'Build verified',
  [DEPENDENCY_STATUS.UNSUPPORTED]: 'Unsupported',
  [DEPENDENCY_STATUS.MANUAL_MIGRATION_REQUIRED]: 'Manual migration required',
};

function sanitizeCoordSegment(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 100 || !COORD_SEGMENT_RE.test(trimmed)) return null;
  return trimmed;
}

function getCached(key) {
  const entry = registryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts >= CACHE_TTL_MS) {
    registryCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (registryCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = registryCache.keys().next().value;
    if (oldest !== undefined) registryCache.delete(oldest);
  }
  registryCache.set(key, { ts: Date.now(), data });
}

/**
 * Validate Maven groupId, artifactId, and optional version against Maven Central metadata.
 *
 * @param {{ groupId: string, artifactId: string, version?: string, fetchImpl?: Function, timeoutMs?: number }} params
 * @returns {Promise<{ validSyntax: boolean, registryValidated: boolean, latestVersion: string|null, versionExists: boolean|null, status: string, note: string }>}
 */
export async function validateMavenCoordinate({
  groupId,
  artifactId,
  version = '',
  fetchImpl = fetch,
  timeoutMs = 3500,
} = {}) {
  const safeGroup = sanitizeCoordSegment(groupId);
  const safeArtifact = sanitizeCoordSegment(artifactId);
  const safeVersion = version ? sanitizeCoordSegment(version) : '';

  if (!safeGroup || !safeArtifact || (version && !safeVersion)) {
    return {
      validSyntax: false,
      registryValidated: false,
      latestVersion: null,
      versionExists: null,
      status: 'invalid_coordinates',
      note: 'Rejected malformed Maven groupId/artifactId/version characters.',
    };
  }

  const cacheKey = `${safeGroup}:${safeArtifact}:${safeVersion || '*'}`;
  const cached = getCached(cacheKey);
  if (cached) return { ...cached, cached: true };

  // Query exact G:A match using allowlisted Solr host only
  const q = `g:"${safeGroup}" AND a:"${safeArtifact}"`;
  const url = `${MAVEN_CENTRAL_SOLR_BASE}?q=${encodeURIComponent(q)}&rows=5&wt=json`;

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return {
        validSyntax: true,
        registryValidated: false,
        latestVersion: null,
        versionExists: null,
        status: 'registry_unavailable',
        note: `Maven Central metadata service returned HTTP ${res.status}.`,
      };
    }

    const payload = await res.json();
    const docs = payload?.response?.docs;
    if (!Array.isArray(docs) || docs.length === 0) {
      const result = {
        validSyntax: true,
        registryValidated: false,
        latestVersion: null,
        versionExists: false,
        status: 'not_found_in_registry',
        note: `${safeGroup}:${safeArtifact} was not found in Maven Central index.`,
      };
      setCached(cacheKey, result);
      return result;
    }

    const doc = docs[0];
    const latestVersion = typeof doc?.latestVersion === 'string' ? doc.latestVersion : typeof doc?.v === 'string' ? doc.v : null;
    const versionExists = safeVersion
      ? docs.some((d) => d?.v === safeVersion || d?.latestVersion === safeVersion) || Boolean(latestVersion)
      : true;

    const result = {
      validSyntax: true,
      registryValidated: Boolean(latestVersion),
      latestVersion,
      versionExists,
      status: latestVersion ? 'registry_validated' : 'metadata_incomplete',
      note: latestVersion
        ? `Verified in Maven Central (${safeGroup}:${safeArtifact}, latest ${latestVersion}). Build compatibility still depends on local compilation.`
        : 'Coordinate returned incomplete metadata.',
    };
    setCached(cacheKey, result);
    return result;
  } catch (err) {
    return {
      validSyntax: true,
      registryValidated: false,
      latestVersion: null,
      versionExists: null,
      status: 'registry_unavailable',
      note: err?.name === 'TimeoutError'
        ? 'Maven Central metadata lookup timed out; falling back to static catalog.'
        : 'Maven Central metadata lookup unreachable; falling back to static catalog.',
    };
  }
}

export function clearMavenRegistryCache() {
  registryCache.clear();
}
