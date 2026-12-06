import { getCachedTranslation, setCachedTranslation } from '../utils/translationCache.js';

const inFlightTranslations = new Map();
const REQUEST_TIMEOUT_MS = 5000;

const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Translates text into target language using Microsoft Azure Translator as the primary
 * provider (with server-side credentials), with automatic source detection, bounded caching,
 * in-flight request deduplication, and graceful fallbacks.
 * @param {string} text - Text to translate
 * @param {string} sourceLang - Language code or "auto"
 * @param {string} targetLang - Target language code (e.g. "hi")
 * @returns {Promise<{ translatedText: string, detectedSourceLang: string, translationFailed?: boolean }>}
 */
export const translateText = async (text, sourceLang = 'auto', targetLang = 'en') => {
  if (!text || text.trim() === '') {
    return { translatedText: text, detectedSourceLang: sourceLang || 'en' };
  }

  const normalizedSource = (sourceLang || 'auto').toLowerCase();
  const normalizedTarget = (targetLang || 'en').toLowerCase();

  if (normalizedSource === normalizedTarget && normalizedSource !== 'auto') {
    return { translatedText: text, detectedSourceLang: normalizedSource };
  }

  const cached = getCachedTranslation(text, normalizedSource, normalizedTarget);
  if (cached) {
    return cached;
  }

  const dedupKey = `${text.trim()}_${normalizedSource}_${normalizedTarget}`;
  if (inFlightTranslations.has(dedupKey)) {
    return inFlightTranslations.get(dedupKey);
  }

  const translationPromise = (async () => {
    // 1. Primary: Microsoft Azure Translator (credentials remain strictly on backend)
    const azureKey = process.env.AZURE_TRANSLATOR_KEY;
    const azureRegion = process.env.AZURE_TRANSLATOR_REGION || 'centralindia';
    if (azureKey) {
      try {
        const fromParam = normalizedSource && normalizedSource !== 'auto'
          ? `&from=${encodeURIComponent(normalizedSource)}`
          : '';
        const url = `https://api.cognitive.microsofttranslator.com/translate?api-version=3.0${fromParam}&to=${encodeURIComponent(normalizedTarget)}`;
        const response = await fetchWithTimeout(url, {
          method: 'POST',
          headers: {
            'Ocp-Apim-Subscription-Key': azureKey,
            'Ocp-Apim-Subscription-Region': azureRegion,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify([{ Text: text }])
        });

        const responseBody = await response.text();
        if (response.ok) {
          const data = JSON.parse(responseBody);
          const translatedText = data[0]?.translations?.[0]?.text;
          const detectedSourceLang = (data[0]?.detectedLanguage?.language || normalizedSource || 'en').toLowerCase();

          if (translatedText && translatedText.trim() !== '') {
            const finalResult = detectedSourceLang === normalizedTarget
              ? { translatedText: text, detectedSourceLang }
              : { translatedText, detectedSourceLang };
            setCachedTranslation(text, normalizedSource, normalizedTarget, finalResult);
            return finalResult;
          }
        } else {
          console.warn(`Azure Translator returned HTTP ${response.status}`);
        }
      } catch (error) {
        console.error('Azure Translator failed, trying fallbacks:', error.message);
      }
    }

    // 2. Fallback: LibreTranslate (Optional self-hosted or configured instance)
    const libreUrl = process.env.LIBRETRANSLATE_URL;
    const libreKey = process.env.LIBRETRANSLATE_KEY;
    if (libreUrl) {
      try {
        const response = await fetchWithTimeout(`${libreUrl.replace(/\/$/, '')}/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            q: text,
            source: normalizedSource,
            target: normalizedTarget,
            format: 'text',
            api_key: libreKey || ''
          })
        });

        const responseBody = await response.text();
        if (response.ok) {
          const data = JSON.parse(responseBody);
          const translatedText = data?.translatedText;
          const detectedSourceLang = (data?.detectedLanguage?.language || normalizedSource || 'en').toLowerCase();

          if (translatedText && translatedText.trim() !== '') {
            const finalResult = detectedSourceLang === normalizedTarget
              ? { translatedText: text, detectedSourceLang }
              : { translatedText, detectedSourceLang };
            setCachedTranslation(text, normalizedSource, normalizedTarget, finalResult);
            return finalResult;
          }
        }
      } catch (error) {
        console.error('LibreTranslate failed, trying fallbacks:', error.message);
      }
    }

    // 3. Fallback: Google Translate public endpoint with auto-detection
    try {
      const sl = normalizedSource === 'auto' ? 'auto' : normalizedSource;
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(normalizedTarget)}&dt=t&q=${encodeURIComponent(text)}`;
      const response = await fetchWithTimeout(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          'Accept': '*/*'
        }
      });
      const responseBody = await response.text();
      if (response.ok) {
        const data = JSON.parse(responseBody);
        const translatedText = Array.isArray(data?.[0])
          ? data[0].map((segment) => segment?.[0]).filter(Boolean).join('')
          : '';
        const detectedSourceLang = (data?.[2] || (normalizedSource === 'auto' ? 'en' : normalizedSource)).toLowerCase();

        if (translatedText && translatedText.trim() !== '') {
          const finalResult = detectedSourceLang === normalizedTarget
            ? { translatedText: text, detectedSourceLang }
            : { translatedText, detectedSourceLang };
          setCachedTranslation(text, normalizedSource, normalizedTarget, finalResult);
          return finalResult;
        }
      }
    } catch (error) {
      console.error('Google Translate fallback failed, trying MyMemory:', error.message);
    }

    // 4. Fallback: MyMemory API
    try {
      const sl = (normalizedSource === 'auto' || !normalizedSource) ? 'en' : normalizedSource;
      const response = await fetchWithTimeout(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(normalizedTarget)}`
      );
      const responseBody = await response.text();
      if (response.ok) {
        const data = JSON.parse(responseBody);
        const translatedText = data?.responseData?.translatedText;
        const detectedSourceLang = (data?.matches?.[0]?.segment?.match?.from || sl).toLowerCase();

        if (
          translatedText &&
          translatedText.trim() !== '' &&
          !translatedText.toLowerCase().includes('error') &&
          !translatedText.toLowerCase().includes('warning') &&
          !translatedText.toLowerCase().includes('limit')
        ) {
          const finalResult = detectedSourceLang === normalizedTarget
            ? { translatedText: text, detectedSourceLang }
            : { translatedText, detectedSourceLang };
          setCachedTranslation(text, normalizedSource, normalizedTarget, finalResult);
          return finalResult;
        }
      }
    } catch (error) {
      console.error('MyMemory fallback failed:', error.message);
    }

    // Graceful final fallback: return original text
    return {
      translatedText: text,
      detectedSourceLang: normalizedSource === 'auto' ? 'en' : normalizedSource,
      translationFailed: true
    };
  })();

  inFlightTranslations.set(dedupKey, translationPromise);
  try {
    return await translationPromise;
  } finally {
    inFlightTranslations.delete(dedupKey);
  }
};
