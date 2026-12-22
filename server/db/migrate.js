import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, openDatabaseConnection, query, sql, withTransaction } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * Hedef SQL Server veritabanı (varsayılan: relata) yoksa master üzerinden oluşturur.
 */
export async function ensureDatabaseExists() {
  const dbName = process.env.DB_DATABASE || 'relata';
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`Geçersiz veritabanı adı: ${dbName}`);
  }

  const masterPool = await openDatabaseConnection('master');
  try {
    const check = await masterPool
      .request()
      .input('dbName', sql.NVarChar(128), dbName)
      .query('SELECT DB_ID(@dbName) AS db_id');

    if (!check.recordset[0]?.db_id) {
      await masterPool.request().query(`CREATE DATABASE [${dbName}]`);
      console.log(`"${dbName}" Microsoft SQL Server veritabanı oluşturuldu.`);
    }
  } finally {
    await masterPool.close();
  }
}

/**
 * /server/db/migrations altındaki uygulanmamış T-SQL migration dosyalarını sırayla yürütür.
 */
export async function runMigrations() {
  await ensureDatabaseExists();

  await query(`
    IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.schema_migrations (
        filename NVARCHAR(255) NOT NULL CONSTRAINT PK_schema_migrations PRIMARY KEY,
        applied_at DATETIME2(3) NOT NULL CONSTRAINT DF_schema_migrations_applied_at DEFAULT SYSUTCDATETIME()
      );
    END;
  `);

  const files = (await fs.readdir(MIGRATIONS_DIR))
    .filter((name) => name.endsWith('.sql'))
    .sort();

  const appliedRes = await query('SELECT filename FROM dbo.schema_migrations');
  const applied = new Set(appliedRes.recordset.map((r) => r.filename));

  for (const filename of files) {
    if (applied.has(filename)) continue;

    const sqlPath = path.join(MIGRATIONS_DIR, filename);
    const sqlContent = await fs.readFile(sqlPath, 'utf-8');
    const batches = sqlContent
      .split(/^\s*GO\s*$/gim)
      .map((b) => b.trim())
      .filter(Boolean);

    await withTransaction(async (runTx) => {
      for (const batch of batches) {
        await runTx(batch);
      }
      await runTx('INSERT INTO dbo.schema_migrations (filename) VALUES (@filename)', [
        ['filename', sql.NVarChar(255), filename],
      ]);
    });

    console.log(`T-SQL migration uygulandı: ${filename}`);
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await import('dotenv/config');
  runMigrations()
    .then(async () => {
      console.log('Tüm T-SQL migration dosyaları başarıyla uygulandı.');
      await closePool();
    })
    .catch(async (error) => {
      console.error('Migration hatası:', error);
      await closePool();
      process.exit(1);
    });
}
