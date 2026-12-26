import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { runMigrations } from './db/migrate.js';
import { checkDbHealth } from './db/pool.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { buildCorsOriginChecker } from './utils/corsConfig.js';
import authRoutes from './routes/auth.js';
import mssqlRoutes from './routes/mssql.js';
import projectRoutes from './routes/projects.js';
import shareRoutes from './routes/share.js';
import snapshotRoutes from './routes/snapshots.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const TRUST_PROXY = process.env.TRUST_PROXY !== undefined ? Number(process.env.TRUST_PROXY) : 1;

app.set('trust proxy', Number.isNaN(TRUST_PROXY) ? 1 : TRUST_PROXY);
app.use(
  cors({
    origin: buildCorsOriginChecker(CLIENT_URL),
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));
app.use('/api', apiLimiter);

app.get('/api/health', async (_req, res) => {
  try {
    await checkDbHealth();
    res.json({
      ok: true,
      service: 'relata-server',
      db: 'connected',
      engine: 'mssql',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('SQL Server sağlık kontrolü başarısız:', error.message);
    res.status(503).json({
      ok: false,
      service: 'relata-server',
      db: 'disconnected',
      message: 'Microsoft SQL Server veritabanına bağlanılamadı.',
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/mssql', mssqlRoutes);
app.use('/api/projects/:projectId/snapshots', snapshotRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/share', shareRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    await runMigrations();
    console.log('SQL Server migration doğrulandı.');
  } catch (error) {
    console.error('Veritabanı başlangıç hazırlığı başarısız:', error.message);
  }

  app.listen(PORT, () => {
    console.log(`Relata sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}

startServer();
