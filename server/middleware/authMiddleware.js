import jwt from 'jsonwebtoken';
import { query, sql } from '../db/pool.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET ortam değişkeni üretim ortamında zorunludur.');
    }
    return 'relata_dev_fallback_secret_change_in_env';
  }
  return secret;
}

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      isDemo: Boolean(user.is_demo ?? user.isDemo),
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export function serializeUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
}

/**
 * Bearer JWT token doğrulaması yapar ve SQL Server'dan güncel kullanıcı bilgisini yükler.
 */
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({
        ok: false,
        message: 'Bu işlem için oturum açmanız gerekiyor.',
      });
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      console.warn('JWT doğrulama hatası:', err.message);
      return res.status(401).json({
        ok: false,
        message: 'Oturum süresi doldu veya token geçersiz.',
      });
    }

    const result = await query(
      'SELECT id, email, name, is_demo, created_at FROM dbo.users WHERE id = @id',
      [['id', sql.UniqueIdentifier, payload.sub]]
    );

    if (result.recordset.length === 0) {
      return res.status(401).json({
        ok: false,
        message: 'Kullanıcı hesabı bulunamadı.',
      });
    }

    req.user = serializeUser(result.recordset[0]);
    return next();
  } catch (error) {
    return next(error);
  }
}
