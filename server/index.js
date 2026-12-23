import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { runMigrations } from './db/migrate.js';
import { checkDbHealth } from './db/pool.js';
import { seedDemoData } from './db/seed.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import shareRoutes from './routes/share.js';
import snapshotRoutes from './routes/snapshots.js';
import templateRoutes from './routes/templates.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(
  cors({
    origin: CLIENT_URL,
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
app.use('/api/templates', templateRoutes);
app.use('/api/projects/:projectId/snapshots', snapshotRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/share', shareRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    await runMigrations();
    await seedDemoData();
    console.log('SQL Server migration ve demo seed doğrulandı.');
  } catch (error) {
    console.error('Veritabanı başlangıç hazırlığı başarısız:', error.message);
  }

  app.listen(PORT, () => {
    console.log(`Relata sunucusu http://localhost:${PORT} adresinde çalışıyor`);
  });
}

startServer();
