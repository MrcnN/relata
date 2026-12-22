import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { query, sql } from '../db/pool.js';
import { DEMO_USER_EMAIL, seedDemoData } from '../db/seed.js';
import { requireAuth, serializeUser, signAuthToken } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2) {
      return res.status(400).json({ ok: false, message: 'Ad en az 2 karakter olmalıdır.' });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ ok: false, message: 'Geçerli bir e-posta adresi girin.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ ok: false, message: 'Şifre en az 6 karakter olmalıdır.' });
    }

    const existing = await query('SELECT id FROM dbo.users WHERE email = @email', [
      ['email', sql.NVarChar(255), email],
    ]);
    if (existing.recordset.length > 0) {
      return res.status(409).json({ ok: false, message: 'Bu e-posta adresi zaten kayıtlı.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const inserted = await query(
      `INSERT INTO dbo.users (email, name, password_hash, is_demo)
       OUTPUT INSERTED.id, INSERTED.email, INSERTED.name, INSERTED.is_demo, INSERTED.created_at
       VALUES (@email, @name, @passwordHash, 0)`,
      [
        ['email', sql.NVarChar(255), email],
        ['name', sql.NVarChar(120), name],
        ['passwordHash', sql.NVarChar(255), passwordHash],
      ]
    );

    const row = inserted.recordset[0];
    const user = serializeUser(row);
    const token = signAuthToken(row);

    return res.status(201).json({ ok: true, token, user });
  } catch (error) {
    return next(error);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!EMAIL_REGEX.test(email) || !password) {
      return res.status(400).json({ ok: false, message: 'E-posta ve şifre zorunludur.' });
    }

    const found = await query(
      `SELECT id, email, name, password_hash, is_demo, created_at
       FROM dbo.users
       WHERE email = @email`,
      [['email', sql.NVarChar(255), email]]
    );

    if (found.recordset.length === 0) {
      return res.status(401).json({ ok: false, message: 'E-posta veya şifre hatalı.' });
    }

    const row = found.recordset[0];
    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      return res.status(401).json({ ok: false, message: 'E-posta veya şifre hatalı.' });
    }

    const user = serializeUser(row);
    const token = signAuthToken(row);
    return res.json({ ok: true, token, user });
  } catch (error) {
    return next(error);
  }
});

router.post('/demo', authLimiter, async (_req, res, next) => {
  try {
    const found = await query(
      `SELECT id, email, name, is_demo, created_at
       FROM dbo.users
       WHERE email = @email AND is_demo = 1`,
      [['email', sql.NVarChar(255), DEMO_USER_EMAIL]]
    );

    let row = found.recordset[0];
    if (!row) {
      row = await seedDemoData();
    } else {
      const projectCheck = await query(
        'SELECT COUNT(*) AS count FROM dbo.projects WHERE user_id = @userId',
        [['userId', sql.UniqueIdentifier, row.id]]
      );
      if (projectCheck.recordset[0].count === 0) {
        row = await seedDemoData();
      }
    }

    const user = serializeUser(row);
    const token = signAuthToken(row);
    return res.json({ ok: true, token, user });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ ok: true, user: req.user });
});

export default router;
