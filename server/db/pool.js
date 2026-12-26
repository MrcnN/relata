import 'dotenv/config';

const useOdbc = (process.env.DB_DRIVER || 'msnodesqlv8').toLowerCase() === 'msnodesqlv8';
const driverModule = await import(useOdbc ? 'mssql/msnodesqlv8.js' : 'mssql');
export const sql = driverModule.default;

function buildTediousOptions(encryptOverride) {
  const envEncrypt = (process.env.DB_ENCRYPT || 'false').toLowerCase() === 'true';
  const trustCert = (process.env.DB_TRUST_SERVER_CERT || 'true').toLowerCase() !== 'false';
  return {
    encrypt: typeof encryptOverride === 'boolean' ? encryptOverride : envEncrypt,
    trustServerCertificate: trustCert,
  };
}

function buildConfig(databaseName) {
  const server = process.env.DB_SERVER || 'localhost';
  const database = databaseName || process.env.DB_DATABASE || 'relata';

  if (useOdbc) {
    if (process.env.DB_CONNECTION_STRING && !databaseName) {
      return { connectionString: process.env.DB_CONNECTION_STRING };
    }

    const odbcDriver = process.env.DB_ODBC_DRIVER || 'ODBC Driver 18 for SQL Server';
    const trusted = (process.env.DB_TRUSTED_CONNECTION || 'true').toLowerCase() === 'true';

    const authPart = trusted
      ? 'Trusted_Connection=Yes;'
      : `Uid=${process.env.DB_USER || ''};Pwd=${process.env.DB_PASSWORD || ''};`;

    return {
      connectionString: `Driver={${odbcDriver}};Server=${server};Database=${database};${authPart}TrustServerCertificate=Yes;`,
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    };
  }

  return {
    server,
    port: Number(process.env.DB_PORT) || 1433,
    database,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || 15000,
    requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT) || 30000,
    options: buildTediousOptions(),
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  };
}

let mainPoolPromise = null;

/**
 * Ana relata veritabanı bağlantı havuzunu döner.
 */
export async function getPool() {
  if (!mainPoolPromise) {
    const pool = new sql.ConnectionPool(buildConfig());
    pool.on('error', (err) => {
      console.error('SQL Server bağlantı havuzu hatası:', err);
    });
    mainPoolPromise = pool.connect().catch((err) => {
      mainPoolPromise = null;
      throw err;
    });
  }
  return mainPoolPromise;
}

/**
 * Tek seferlik belirli bir veritabanına (ör. master) geçici havuz bağlantısı açar.
 */
export async function openDatabaseConnection(databaseName) {
  const pool = new sql.ConnectionPool(buildConfig(databaseName));
  return pool.connect();
}

/**
 * Kullanıcının seçtiği sunucu ve kimlik doğrulama ayarlarıyla geçici havuz bağlantısı açar.
 * @param {object} opts
 * @param {string} [opts.server='localhost']
 * @param {string} [opts.database='master']
 * @param {'windows'|'sql'} [opts.authType='windows']
 * @param {string} [opts.user='']
 * @param {string} [opts.password='']
 * @param {number} [opts.port=1433]
 */
export async function openCustomConnection({
  server = 'localhost',
  database = 'master',
  authType = 'windows',
  user = '',
  password = '',
  port = 1433,
} = {}) {
  const safeServer = String(server || 'localhost').trim() || 'localhost';
  const safeDb = String(database || 'master').trim() || 'master';
  const useTrusted = authType !== 'sql';

  if (useOdbc) {
    const odbcDriver = process.env.DB_ODBC_DRIVER || 'ODBC Driver 18 for SQL Server';
    const cleanServer = safeServer.replace(/;/g, '');
    const cleanDb = safeDb.replace(/;/g, '');
    const cleanUser = String(user || '').replace(/;/g, '');
    const cleanPass = String(password || '').replace(/;/g, '');

    const authPart = useTrusted
      ? 'Trusted_Connection=Yes;'
      : `Uid=${cleanUser};Pwd=${cleanPass};`;

    const pool = new sql.ConnectionPool({
      connectionString: `Driver={${odbcDriver}};Server=${cleanServer};Database=${cleanDb};${authPart}TrustServerCertificate=Yes;`,
      pool: { max: 4, min: 0, idleTimeoutMillis: 15000 },
    });
    return pool.connect();
  }

  const pool = new sql.ConnectionPool({
    server: safeServer,
    port: Number(port) || 1433,
    database: safeDb,
    user: useTrusted ? undefined : String(user || ''),
    password: useTrusted ? undefined : String(password || ''),
    connectionTimeout: Number(process.env.DB_CONNECT_TIMEOUT) || 15000,
    requestTimeout: Number(process.env.DB_REQUEST_TIMEOUT) || 30000,
    options: buildTediousOptions(),
    pool: { max: 4, min: 0, idleTimeoutMillis: 15000 },
  });
  return pool.connect();
}

function bindInputs(request, inputs = []) {
  for (const item of inputs) {
    if (Array.isArray(item)) {
      const [name, type, value] = item;
      request.input(name, type, value);
    } else if (item && typeof item === 'object') {
      if (item.type) {
        request.input(item.name, item.type, item.value);
      } else {
        request.input(item.name, item.value);
      }
    }
  }
  return request;
}

/**
 * Parametreli T-SQL sorgusu çalıştırır (@param / .input).
 * @param {string} text
 * @param {Array} [inputs=[]]
 */
export async function query(text, inputs = []) {
  const pool = await getPool();
  const request = bindInputs(pool.request(), inputs);
  return request.query(text);
}

/**
 * Atomik T-SQL transaction yürütür.
 * @param {(runQuery: (text: string, inputs?: Array) => Promise<any>) => Promise<any>} callback
 */
export async function withTransaction(callback) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  const runQuery = async (text, inputs = []) => {
    const request = bindInputs(new sql.Request(transaction), inputs);
    return request.query(text);
  };

  try {
    const result = await callback(runQuery);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error('Transaction rollback hatası:', rollbackError.message);
    }
    throw error;
  }
}

/**
 * Microsoft SQL Server bağlantısının canlılığını test eder.
 */
export async function checkDbHealth() {
  await query('SELECT 1 AS ok');
  return true;
}

/**
 * Uygulama kapanışında havuzu temiz biçimde kapatır.
 */
export async function closePool() {
  if (!mainPoolPromise) return;
  const pool = await mainPoolPromise;
  mainPoolPromise = null;
  await pool.close();
}
