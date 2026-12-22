import { create } from 'zustand';
import { authApi, getStoredToken, setStoredToken } from '../services/apiClient.js';

export const useAuthStore = create((set) => ({
  user: null,
  isBootstrapping: true,
  isSubmitting: false,
  error: '',

  clearError: () => set({ error: '' }),

  bootstrapAuth: async () => {
    const token = getStoredToken();
    if (!token) {
      set({ user: null, isBootstrapping: false });
      return;
    }

    try {
      const data = await authApi.me();
      set({ user: data.user, isBootstrapping: false, error: '' });
    } catch (error) {
      console.warn('Kayıtlı oturum doğrulanamadı:', error.message);
      setStoredToken(null);
      set({ user: null, isBootstrapping: false });
    }
  },

  login: async ({ email, password }) => {
    set({ isSubmitting: true, error: '' });
    try {
      const data = await authApi.login({ email, password });
      setStoredToken(data.token);
      set({ user: data.user, isSubmitting: false, error: '' });
      return data.user;
    } catch (error) {
      set({ isSubmitting: false, error: error.message || 'Giriş yapılamadı.' });
      return null;
    }
  },

  register: async ({ name, email, password }) => {
    set({ isSubmitting: true, error: '' });
    try {
      const data = await authApi.register({ name, email, password });
      setStoredToken(data.token);
      set({ user: data.user, isSubmitting: false, error: '' });
      return data.user;
    } catch (error) {
      set({ isSubmitting: false, error: error.message || 'Kayıt oluşturulamadı.' });
      return null;
    }
  },

  loginDemo: async () => {
    set({ isSubmitting: true, error: '' });
    try {
      const data = await authApi.demoLogin();
      setStoredToken(data.token);
      set({ user: data.user, isSubmitting: false, error: '' });
      return data.user;
    } catch (error) {
      set({
        isSubmitting: false,
        error: error.message || 'Demo hesabına bağlanılamadı.',
      });
      return null;
    }
  },

  logout: () => {
    setStoredToken(null);
    set({ user: null, error: '', isSubmitting: false });
  },
}));
