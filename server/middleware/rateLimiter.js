import { rateLimit } from 'express-rate-limit';

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    message: 'Çok fazla istek gönderildi. Lütfen kısa bir süre sonra tekrar deneyin.',
  },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    message: 'Çok fazla kimlik doğrulama denemesi yapıldı. Lütfen biraz bekleyin.',
  },
});
