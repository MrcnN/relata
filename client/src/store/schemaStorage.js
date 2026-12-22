export const DRAFT_STORAGE_KEY = 'relata-draft-schema-v1';
export const THEME_STORAGE_KEY = 'relata-canvas-theme';

function isValidDraft(parsed) {
  return (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray(parsed.tables) &&
    Array.isArray(parsed.relations)
  );
}

/**
 * localStorage üzerinden kayıtlı şema taslağını güvenli şekilde okur.
 */
export function loadDraftSchema() {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isValidDraft(parsed)) {
      console.warn('Kayıtlı şema taslağı beklenen formatta değil, varsayılan şemaya dönülüyor.');
      return null;
    }
    return parsed;
  } catch (error) {
    console.warn('Şema taslağı localStorage üzerinden okunamadı:', error);
    return null;
  }
}

/**
 * Mevcut şema taslağını localStorage üzerine yazar.
 */
export function saveDraftSchema({ tables, relations, dialect }) {
  const updatedAt = new Date().toISOString();
  try {
    window.localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({ tables, relations, dialect, updatedAt })
    );
    return updatedAt;
  } catch (error) {
    console.warn('Şema taslağı localStorage üzerine kaydedilemedi:', error);
    return null;
  }
}

/**
 * Kayıtlı tema tercihini okur.
 */
export function loadThemePreference() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.warn('Tema tercihi okunamadı, varsayılan açık tema kullanılıyor:', error);
    return 'light';
  }
}

/**
 * Tema tercihini DOM ve localStorage ile eşitler.
 */
export function persistThemePreference(theme) {
  document.documentElement.setAttribute('data-canvas-theme', theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (error) {
    console.warn('Tema tercihi kaydedilemedi:', error);
  }
}
