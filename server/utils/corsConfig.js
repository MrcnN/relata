function normalizeOrigin(origin) {
  return String(origin || '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase();
}

/**
 * Virgülle ayrılmış CLIENT_URL listesini normalize ederek izinli origin kümesine dönüştürür.
 * @param {string} [rawClientUrl]
 * @returns {Set<string>}
 */
export function parseAllowedOrigins(rawClientUrl = process.env.CLIENT_URL || 'http://localhost:5173') {
  const list = String(rawClientUrl || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  if (list.length === 0) {
    list.push('http://localhost:5173');
  }
  return new Set(list);
}

/**
 * Express CORS origin callback üretir; wildcard '*' veya izinli listedeki originleri onaylar.
 * @param {string} [rawClientUrl]
 */
export function buildCorsOriginChecker(rawClientUrl) {
  const allowed = parseAllowedOrigins(rawClientUrl);
  const allowAll = allowed.has('*');

  return (origin, callback) => {
    // Sağlık kontrolü / sunucudan sunucuya / curl gibi Origin başlığı olmayan istekler
    if (!origin || allowAll) {
      return callback(null, true);
    }
    const normalized = normalizeOrigin(origin);
    return callback(null, allowed.has(normalized));
  };
}
