import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'thesis_db',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD,
  min: parseInt(process.env.DB_POOL_MIN) || 2,
  max: parseInt(process.env.DB_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  // Keeps idle connections from being silently dropped by the network or the
  // database host, which is what usually resets them (ECONNRESET)
  keepAlive: true,
});

// A connection the database or the network closes (e.g. ECONNRESET) must not
// take the server down: the pool replaces it, and a request using it at the
// time gets the error from its query and answers 500.
//
// While code holds a connection from pool.connect() (transactions, e.g.
// POST /refresh), the pool removes its own error listener from it, and an
// 'error' event nobody listens to crashes Node. So every connection gets a
// listener of its own, for its whole life. A broken connection is thrown away
// when it is released (pg-pool drops clients that are no longer queryable).
pool.on('connect', (client) => {
  console.log('✓ Database connected successfully');
  client.on('error', (err) => {
    console.error('✗ Database connection lost:', err.code || err.message);
  });
});

// The same for idle connections in the pool: log it; the pool removes the
// broken connection and opens a new one when needed.
pool.on('error', (err) => {
  console.error('✗ Idle database connection lost:', err.code || err.message);
});

// Function to check database connection
export const checkDatabaseConnection = async () => {
  try {
    const client = await pool.connect();
    await client.query('SELECT NOW()');
    client.release();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

export default pool;
