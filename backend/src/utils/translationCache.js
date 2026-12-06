const MAX_CACHE_ENTRIES = 2000;
const translationCache = new Map();

const buildCacheKey = (text, sourceLang = 'auto', targetLang = 'en') => {
  return `${text.trim()}_${String(sourceLang || 'auto').toLowerCase()}_${String(targetLang || 'en').toLowerCase()}`;
};

/**
 * Retrieves a translation from the bounded in-memory cache if it exists.
 * @param {string} text - Original message text
 * @param {string} sourceLang - Code of the source language (e.g. "en" or "auto")
 * @param {string} targetLang - Code of the target language (e.g. "hi")
 * @returns {{ translatedText: string, detectedSourceLang: string }|null} Cached translation or null
 */
export const getCachedTranslation = (text, sourceLang, targetLang) => {
  if (!text) return null;
  const key = buildCacheKey(text, sourceLang, targetLang);
  const entry = translationCache.get(key);
  if (!entry) return null;

  // Refresh insertion order for LRU eviction
  translationCache.delete(key);
  translationCache.set(key, entry);
  return entry;
};

/**
 * Adds a translation to the bounded cache.
 * @param {string} text - Original message text
 * @param {string} sourceLang - Code of the source language
 * @param {string} targetLang - Code of the target language
 * @param {{ translatedText: string, detectedSourceLang: string }} translation - Translation result
 */
export const setCachedTranslation = (text, sourceLang, targetLang, translation) => {
  if (!text || !translation) return;
  const key = buildCacheKey(text, sourceLang, targetLang);

  if (translationCache.has(key)) {
    translationCache.delete(key);
  } else if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }

  translationCache.set(key, translation);
};
