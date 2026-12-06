const DB_NAME = 'connectmeet_recordings_db';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';
const LEGACY_STORAGE_KEY = 'connectmeet_recordings';

function openRecordingsDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open recordings database.'));
  });
}

export function getRecordingExtension(mimeType = '') {
  const normalized = mimeType.toLowerCase();
  if (normalized.includes('mp4')) return 'mp4';
  if (normalized.includes('x-matroska') || normalized.includes('mkv')) return 'mkv';
  return 'webm';
}

export function buildRecordingFileName(meetingCode, mimeType = '') {
  const safeCode = (meetingCode || 'Session').replace(/[^a-zA-Z0-9_-]+/g, '-');
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  const ext = getRecordingExtension(mimeType);
  return `ConnectMeet_${safeCode}_${datePart}.${ext}`;
}

export function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

/**
 * Triggers an immediate file download to the user's own system (Downloads folder).
 */
export function triggerLocalSystemDownload(blob, fileName) {
  if (!blob || blob.size === 0) return false;
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.href = downloadUrl;
  link.download = fileName || `ConnectMeet_Recording.${getRecordingExtension(blob.type)}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay revoking so the browser has time to initiate the file write
  setTimeout(() => {
    try {
      URL.revokeObjectURL(downloadUrl);
    } catch (e) {}
  }, 10000);

  return true;
}

/**
 * Prompts the user with a native OS "Save As" dialog (when supported) so they
 * can choose any folder on their system, falling back to a standard download.
 */
export async function saveRecordingToChosenLocation(blob, fileName, mimeType = 'video/webm') {
  if (!blob || blob.size === 0) return { saved: false, cancelled: false };

  if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
    const ext = getRecordingExtension(mimeType || blob.type);
    const baseMime = (mimeType || blob.type || 'video/webm').split(';')[0];
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'Video Recording',
            accept: {
              [baseMime]: [`.${ext}`]
            }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { saved: true, cancelled: false, method: 'picker' };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { saved: false, cancelled: true, method: 'picker' };
      }
      // Fall through to standard browser download if picker fails for non-abort reasons
    }
  }

  const ok = triggerLocalSystemDownload(blob, fileName);
  return { saved: ok, cancelled: false, method: 'download' };
}

export async function saveRecordingToDB(recording) {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(recording);

    request.onsuccess = () => resolve(recording);
    request.onerror = () => reject(request.error || new Error('Failed to save recording.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getAllRecordingsFromDB() {
  // Clean up legacy localStorage blob URLs that are no longer valid across sessions
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (e) {}

  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const items = Array.isArray(request.result) ? request.result : [];
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(items);
    };
    request.onerror = () => reject(request.error || new Error('Failed to load recordings.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteRecordingFromDB(id) {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error || new Error('Failed to delete recording.'));
    tx.oncomplete = () => db.close();
  });
}
