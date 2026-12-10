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

// Puts the starting products back as they were (name, price, description, photo and stock)
// and brings them out of the archive. Products added on the admin page are left as they are.
async function resetProducts(connection = pool) {
  for (const product of defaultProducts) {
    await connection.query(
      `INSERT INTO products (id, name, category, price, description, photo_version, archived, archived_at)
       VALUES (?, ?, ?, ?, ?, NULL, FALSE, NULL)
       ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category), price = VALUES(price),
         description = VALUES(description), photo_version = NULL, archived = FALSE, archived_at = NULL`,
      [product.id, product.name, product.category, product.price, product.description]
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
  // Photos uploaded for the starting products are removed, so their original photos show again.
  await connection.query("DELETE FROM product_images WHERE product_id IN (?)", [defaultProducts.map((product) => product.id)]);
}

// CREATE TABLE IF NOT EXISTS leaves tables made by an older schema.sql as they were,
// so the columns added since then are added here, once.
async function upgradeTables(connection) {
  const [columns] = await connection.query(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?`, [database]);
  const column = (table, name) => columns.find((row) => row.tableName === table && row.columnName === name);
  const addColumn = async (sql) => {
    try {
      await connection.query(sql);
    } catch (error) {
      // Two copies of the site starting at the same moment: the other one added it first.
      if (error.code !== "ER_DUP_FIELDNAME") throw error;
    }
  };

  if (!column("products", "description")) {
    await addColumn("ALTER TABLE products ADD COLUMN description VARCHAR(500) NOT NULL DEFAULT '' AFTER price");
    for (const product of defaultProducts) {
      await connection.query("UPDATE products SET description = ? WHERE id = ? AND description = ''",
        [product.description, product.id]);
    }
  }
  if (!column("products", "photo_version")) {
    await addColumn("ALTER TABLE products ADD COLUMN photo_version BIGINT NULL AFTER description");
  }

  // Customers can cancel an order while it is Pending, giving a reason.
  if (!column("orders", "status")?.columnType.includes("'Cancelled'")) {
    await connection.query(`ALTER TABLE orders
      MODIFY status ENUM('Pending', 'Preparing', 'Out for delivery', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending'`);
  }
  if (!column("orders", "cancel_reason")) {
    await addColumn("ALTER TABLE orders ADD COLUMN cancel_reason VARCHAR(200) NOT NULL DEFAULT '' AFTER status");
  }
  if (!column("orders", "cancelled_at")) {
    await addColumn("ALTER TABLE orders ADD COLUMN cancelled_at DATETIME NULL AFTER cancel_reason");
  }

  if (!column("design_submissions", "status")?.columnType.includes("'Accepted'")) {
    await connection.query(`ALTER TABLE design_submissions
      MODIFY status ENUM('New', 'Reviewed', 'Accepted', 'Declined') NOT NULL DEFAULT 'New'`);
  }
}

async function setUpDatabase() {
  const setup = await mysql.createConnection({ ...settings, multipleStatements: true });
  await setup.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await setup.query(`USE \`${database}\``);
  await setup.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  await upgradeTables(setup);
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
