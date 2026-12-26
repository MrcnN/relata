import { describe, expect, it } from 'vitest';
import { buildApiUrl } from '../apiClient.js';

describe('buildApiUrl', () => {
  it('uses relative /api proxy when VITE_API_URL is empty', () => {
    expect(buildApiUrl('/health', '')).toBe('/api/health');
    expect(buildApiUrl('projects', '')).toBe('/api/projects');
  });

  it('appends /api when VITE_API_URL is a bare host URL', () => {
    expect(buildApiUrl('/auth/login', 'https://relata-api.onrender.com')).toBe(
      'https://relata-api.onrender.com/api/auth/login'
    );
    expect(buildApiUrl('/auth/login', 'https://relata-api.onrender.com/')).toBe(
      'https://relata-api.onrender.com/api/auth/login'
    );
  });

  it('avoids doubling /api if VITE_API_URL already includes it', () => {
    expect(buildApiUrl('/share/abc', 'https://relata-api.onrender.com/api')).toBe(
      'https://relata-api.onrender.com/api/share/abc'
    );
    expect(buildApiUrl('/share/abc', 'https://relata-api.onrender.com/api/')).toBe(
      'https://relata-api.onrender.com/api/share/abc'
    );
  });
});
