// MySQL connection pool, plus the first-run setup: create the database and tables
// and add the starting products. Settings come from the .env file on your computer,
// and from the Environment Variables in Vercel for the online site.
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const { defaultProducts, sizesFor, spreadStock } = require("./catalog");

const host = process.env.DB_HOST || "localhost";

// MySQL 8 logs in with caching_sha2_password. Without TLS, the first login after MySQL
// starts has to fetch the server's public key. That is only safe when MySQL runs on this
// same computer, so it is allowed for localhost and nowhere else.
const isLocalMySQL = ["localhost", "127.0.0.1", "::1"].includes(host);

// Online databases (TiDB Cloud) only accept encrypted connections: set DB_SSL=true for them.
const useTLS = process.env.DB_SSL === "true";

const settings = {
  host,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  allowPublicKeyRetrieval: isLocalMySQL,
  ssl: useTLS ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined
};
const database = process.env.DB_NAME || "urbn";

// Connections left unused for this long are closed. Vercel puts the site to sleep between
// visits, and a connection that is still open while it sleeps gets cut by the database.
const IDLE_MS = 5000;

const pool = mysql.createPool({
  ...settings,
  database,
  connectionLimit: 10,
  maxIdle: 1, // keep one connection ready; close the rest once they are idle
  idleTimeout: IDLE_MS,
  enableKeepAlive: true,
  decimalNumbers: true, // DECIMAL columns come back as numbers, not strings
  dateStrings: false
});

// On Vercel, keep the function awake just long enough for those idle connections to close.
// The helper reads the wait time from connectionConfig (mysql2 itself never sets it there);
// the pool's clean-up timer runs every IDLE_MS, so allow two rounds.
if (process.env.VERCEL) {
  pool.pool.config.connectionConfig.idleTimeout = IDLE_MS * 2;
  require("@vercel/functions").attachDatabasePool(pool.pool);
}

// Puts every product back to its starting stock and brings it out of the archive.
async function resetProducts(connection = pool) {
  for (const product of defaultProducts) {
    await connection.query(
      `INSERT INTO products (id, name, category, price, archived, archived_at)
       VALUES (?, ?, ?, ?, FALSE, NULL)
       ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category),
         price = VALUES(price), archived = FALSE, archived_at = NULL`,
      [product.id, product.name, product.category, product.price]
    );
    await connection.query("DELETE FROM product_sizes WHERE product_id = ?", [product.id]);
    const sizeStock = spreadStock(sizesFor(product), product.stock);
    for (const [size, stock] of Object.entries(sizeStock)) {
      await connection.query(
        "INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)",
        [product.id, size, stock]
      );
    }
  }
}

async function setUpDatabase() {
  const setup = await mysql.createConnection({ ...settings, multipleStatements: true });
  await setup.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await setup.query(`USE \`${database}\``);
  await setup.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  await setup.end();

  const [[{ count }]] = await pool.query("SELECT COUNT(*) AS count FROM products");
  if (count === 0) await resetProducts();
}

// Runs the setup once per server (on Vercel: once per running copy of the site).
// If it fails, for example because the database is unreachable, the next request tries again.
let ready;
function databaseReady() {
  if (!ready) ready = setUpDatabase().catch((error) => { ready = undefined; throw error; });
  return ready;
}

module.exports = { pool, databaseReady, resetProducts };
