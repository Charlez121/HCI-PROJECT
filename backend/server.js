// URBN backend: Express serves the website and a JSON API backed by MySQL.
// Start it from this folder with "npm start", then open http://localhost:3000
// Online, Vercel runs this same app through api/index.js (see vercel.json).
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { pool, databaseReady, resetProducts } = require("./db");
const { sizesFor, spreadStock } = require("./catalog");
const adminLogin = require("./admin-auth");

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const USER_COOKIE = "urbn_user";
const USER_SESSION_DAYS = 7;
const DELIVERY_FEE = 0; // keep the same as DELIVERY_FEE in frontend/js/store.js
const ORDER_STEPS = ["Pending", "Preparing", "Out for delivery", "Completed"];
const PAYMENT_METHODS = ["Cash on Delivery", "GCash"];
const CATEGORIES = ["tops", "bottoms", "outerwear"];
const DESIGN_DECISIONS = ["Reviewed", "Accepted", "Declined"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const app = express();
app.disable("x-powered-by");

// Request bodies are JSON of at most 100 KB. Product photos are bigger, so the admin's
// product routes read their own bodies (up to 3 MB) after checking the admin is signed in.
const jsonBody = express.json({ limit: "100kb" });
const photoBody = express.json({ limit: "3mb" });
app.use((req, res, next) => (req.path.startsWith("/api/admin/products") ? next() : jsonBody(req, res, next)));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// API requests wait until the database tables exist. That happens once, when the server
// starts (online: when Vercel wakes up a new copy of the site), and only takes a moment.
app.use("/api", (req, res, next) => {
  databaseReady().then(() => next(), (error) => {
    console.error("Could not reach the database:", error.message);
    res.status(503).json({ error: "The shop's database can't be reached right now. Please try again." });
  });
});

// ---------- Small helpers ----------
class InputError extends Error {}

// Trimmed text that must not be longer than max; required unless allowEmpty.
function text(value, max, label, allowEmpty = false) {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result && !allowEmpty) throw new InputError(`Please fill in ${label}.`);
  if (result.length > max) throw new InputError(`${label} is too long (${max} characters at most).`);
  return result;
}

function matching(value, pattern, message) {
  if (!pattern.test(value)) throw new InputError(message);
  return value;
}

const email = (value) => matching(text(value, 190, "your email").toLowerCase(),
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email address.");
const phone = (value, allowEmpty = false) => {
  const result = text(value, 11, "the contact number", allowEmpty);
  return result ? matching(result, /^09\d{9}$/, "Enter an 11-digit number starting with 09.") : result;
};

// Name, category, price and description from the admin's product form.
function readProductDetails(body = {}) {
  const name = text(body.name, 120, "the product name");
  if (!CATEGORIES.includes(body.category)) throw new InputError("Please choose a category.");
  const price = Number(body.price);
  if (!Number.isFinite(price) || price < 1 || price > 1000000) {
    throw new InputError("Enter a price from ₱1 to ₱1,000,000.");
  }
  return { name, category: body.category, price: Math.round(price * 100) / 100,
    description: text(body.description, 500, "the description") };
}

// One whole number of pieces for each size, in the same order as sizes.
function readSizeStock(sizes, sizeStock) {
  const counts = sizes.map((size) => Number(sizeStock?.[size]));
  if (counts.some((count) => !Number.isInteger(count) || count < 0 || count > 100000)) {
    throw new InputError("Stock must be a whole number greater than or equal to zero.");
  }
  return counts;
}

// The admin page makes each photo smaller and sends it as a JPEG data URL.
function readPhoto(value) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof value === "string" ? value : "");
  const photo = match ? Buffer.from(match[1], "base64") : null;
  // Every JPEG file starts with the bytes FF D8 FF.
  if (!photo || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) {
    throw new InputError("Please choose a photo (JPG, PNG or WebP).");
  }
  if (photo.length > MAX_PHOTO_BYTES) throw new InputError("That photo is too big. Please choose one under 2 MB.");
  return photo;
}

// Runs work(connection) as one transaction: all of it is saved, or none of it.
async function inTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Wraps a route so thrown errors become JSON answers instead of crashing the server.
const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error instanceof InputError) return res.status(400).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "Something went wrong on the server. Please try again." });
  }
};

// ---------- Customer sessions: a signed cookie "userId.expires.signature" ----------
const sign = (value) => crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("hex");
const isHttps = (req) => req.secure || req.headers["x-forwarded-proto"] === "https";

function setUserCookie(req, res, userId) {
  const maxAge = userId ? USER_SESSION_DAYS * 24 * 60 * 60 : 0;
  const value = userId ? `${userId}.${Date.now() + maxAge * 1000}` : "";
  res.setHeader("Set-Cookie", `${USER_COOKIE}=${value && `${value}.${sign(value)}`}; Path=/; Max-Age=${maxAge}; ` +
    `HttpOnly; SameSite=Lax${isHttps(req) ? "; Secure" : ""}`);
}

function sessionUserId(req) {
  const cookie = (req.headers.cookie || "").split(/;\s*/).find((part) => part.startsWith(`${USER_COOKIE}=`));
  const [userId, expires, signature] = (cookie || "").slice(USER_COOKIE.length + 1).split(".");
  if (!signature || Number(expires) < Date.now()) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`));
  const given = Buffer.from(signature);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected) ? Number(userId) : null;
}

async function currentUser(req) {
  const userId = sessionUserId(req);
  if (!userId) return null;
  const [[user]] = await pool.query(
    "SELECT id, email, first_name AS firstName, last_name AS lastName, phone FROM users WHERE id = ?", [userId]);
  return user || null;
}

const isAdmin = (req) => adminLogin.hasSession(req);

function requireAdmin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: "Your admin session has ended. Please log in again." });
}

// ---------- Reading data in the shape the pages already use ----------
async function loadProducts() {
  const [products] = await pool.query(
    `SELECT id, name, category, price, description, photo_version AS photoVersion,
       archived, archived_at AS archivedAt FROM products ORDER BY id`);
  const [sizes] = await pool.query("SELECT product_id, size, stock FROM product_sizes");
  return products.map(({ photoVersion, ...product }) => {
    const sizeStock = Object.fromEntries(sizesFor(product).map((size) => [size, 0]));
    sizes.filter((row) => row.product_id === product.id && row.size in sizeStock)
      .forEach((row) => { sizeStock[row.size] = row.stock; });
    return {
      ...product,
      archived: Boolean(product.archived),
      archivedAt: product.archivedAt ? product.archivedAt.toISOString() : undefined,
      // Only for photos uploaded on the admin page; ?v= changes whenever the photo does.
      image: photoVersion ? `api/product-images/${product.id}?v=${photoVersion}` : undefined,
      sizeStock,
      stock: Object.values(sizeStock).reduce((sum, count) => sum + count, 0)
    };
  });
}

async function loadOrders(userId) {
  const [orders] = await pool.query(
    `SELECT * FROM orders ${userId ? "WHERE user_id = ?" : ""} ORDER BY created_at DESC`, userId ? [userId] : []);
  if (orders.length === 0) return [];
  const [items] = await pool.query(
    "SELECT order_id, product_id AS id, name, price, qty, size FROM order_items WHERE order_id IN (?) ORDER BY id",
    [orders.map((order) => order.id)]);
  return orders.map((order) => ({
    id: order.id,
    date: order.created_at.toISOString(),
    customerName: order.customer_name,
    email: order.email,
    phone: order.phone,
    shipping: {
      fullName: order.customer_name,
      phone: order.phone,
      address: order.ship_address,
      barangay: order.ship_barangay,
      city: order.ship_city,
      province: order.ship_province,
      postalCode: order.ship_postal_code,
      notes: order.ship_notes
    },
    payment: { method: order.payment_method, reference: order.payment_ref },
    items: items.filter((item) => item.order_id === order.id).map(({ order_id, ...item }) => item),
    subtotal: order.subtotal,
    deliveryFee: order.delivery_fee,
    total: order.total,
    status: order.status,
    cancelReason: order.cancel_reason || "",
    cancelledAt: order.cancelled_at ? order.cancelled_at.toISOString() : null
  }));
}

async function loadAddresses(userId) {
  const [rows] = await pool.query(
    `SELECT id, full_name AS fullName, phone, address, barangay, city, province,
       postal_code AS postalCode, notes FROM addresses WHERE user_id = ? ORDER BY position`, [userId]);
  return rows;
}

async function loadReviews(limit = 200) {
  const [rows] = await pool.query(
    `SELECT r.id, r.product_id AS productId, p.name AS productName, r.name, r.rating, r.comment, r.created_at AS date
     FROM reviews r JOIN products p ON p.id = r.product_id ORDER BY r.created_at DESC, r.id DESC LIMIT ?`, [limit]);
  return rows.map((row) => ({ ...row, date: row.date.toISOString() }));
}

// Customer accounts with how much each one has ordered (cancelled orders not counted).
// Password hashes never leave the server.
async function loadCustomers() {
  const [rows] = await pool.query(
    `SELECT u.id, u.email, u.first_name AS firstName, u.last_name AS lastName, u.phone, u.created_at AS joinedAt,
       COUNT(o.id) AS orderCount, COALESCE(SUM(o.total), 0) AS totalSpent
     FROM users u LEFT JOIN orders o ON o.user_id = u.id AND o.status <> 'Cancelled'
     GROUP BY u.id ORDER BY u.created_at DESC, u.id DESC`);
  return rows.map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() }));
}

async function loadNewsletter() {
  const [rows] = await pool.query(
    "SELECT email, joined_at AS joinedAt FROM newsletter_signups ORDER BY joined_at DESC, email");
  return rows.map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() }));
}

async function loadDesignSubmissions() {
  const [rows] = await pool.query(
    `SELECT id, name, email, title, design_url AS designUrl, description, status, created_at AS submittedAt
     FROM design_submissions ORDER BY created_at DESC, id DESC`);
  return rows.map((row) => ({ ...row, submittedAt: row.submittedAt.toISOString() }));
}

// ---------- Page data ----------
// Every page loads this script before js/store.js, so the shop's data is ready
// as soon as the page's own scripts run, without changing them to wait for it.
app.get("/api/bootstrap.js", route(async (req, res) => {
  const user = await currentUser(req);
  const data = {
    online: true,
    products: await loadProducts(),
    reviews: await loadReviews(),
    user: user && { email: user.email, firstName: user.firstName, lastName: user.lastName, phone: user.phone },
    orders: user ? await loadOrders(user.id) : [],
    addresses: user ? await loadAddresses(user.id) : [],
    designSubmissions: []
  };
  res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.send(`window.URBN = ${JSON.stringify(data).replace(/</g, "\\u003c")};`);
}));

// Photos uploaded on the admin page. A new photo gets a new ?v= in its address,
// so browsers and Vercel may keep each one for as long as they like.
app.get("/api/product-images/:id", route(async (req, res) => {
  const productId = Number(req.params.id);
  const [[photo]] = Number.isInteger(productId)
    ? await pool.query("SELECT mime, data FROM product_images WHERE product_id = ?", [productId])
    : [[]];
  if (!photo) return res.status(404).json({ error: "That photo could not be found." });
  res.setHeader("Content-Type", photo.mime);
  res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
  res.send(photo.data);
}));

// ---------- Customer accounts ----------
const PASSWORD_RULES = [/.{8,}/, /[A-Z]/, /[a-z]/, /[0-9]/];
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);

app.post("/api/register", route(async (req, res) => {
  const body = req.body || {};
  const account = {
    email: email(body.email),
    firstName: text(body.firstName, 60, "your first name"),
    lastName: text(body.lastName, 60, "your last name"),
    phone: phone(body.phone, true)
  };
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length > 72 || !PASSWORD_RULES.every((rule) => rule.test(password))) {
    throw new InputError("Your password needs 8 or more characters, an uppercase letter, a lowercase letter and a number.");
  }

  try {
    const [result] = await pool.query(
      "INSERT INTO users (email, password_hash, first_name, last_name, phone) VALUES (?, ?, ?, ?, ?)",
      [account.email, await bcrypt.hash(password, 10), account.firstName, account.lastName, account.phone]);
    setUserCookie(req, res, result.insertId);
    res.status(201).json({ user: account });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "This email already has an account. Please log in." });
    }
    throw error;
  }
}));

app.post("/api/login", route(async (req, res) => {
  const given = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const [[user]] = await pool.query("SELECT * FROM users WHERE email = ?", [given]);
  // Unknown emails are checked against a dummy hash so both cases take the same time.
  const matches = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !matches) {
    return res.status(401).json({ error: "Wrong email or password." });
  }
  setUserCookie(req, res, user.id);
  res.json({ user: { email: user.email, firstName: user.first_name, lastName: user.last_name, phone: user.phone } });
}));

app.post("/api/logout", (req, res) => {
  setUserCookie(req, res, null);
  res.json({ ok: true });
});

async function requireUser(req, res) {
  const user = await currentUser(req);
  if (!user) res.status(401).json({ error: "Please log in again." });
  return user;
}

app.put("/api/me", route(async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const changes = {
    firstName: text(req.body?.firstName, 60, "your first name"),
    lastName: text(req.body?.lastName, 60, "your last name"),
    phone: phone(req.body?.phone, true)
  };
  await pool.query("UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?",
    [changes.firstName, changes.lastName, changes.phone, user.id]);
  res.json({ user: { email: user.email, ...changes } });
}));

// Orders are delivered within Quezon City only (the manuscript's scope).
function readShipping(value = {}, quezonCityOnly = false) {
  const city = text(value.city, 150, "the city");
  if (quezonCityOnly && city.toLowerCase() !== "quezon city") {
    throw new InputError("URBN delivers within Quezon City only. Please choose Quezon City as the city.");
  }
  return {
    fullName: text(value.fullName, 120, "the full name"),
    phone: phone(value.phone),
    address: text(value.address, 150, "the street address"),
    barangay: text(value.barangay, 150, "the barangay"),
    city: quezonCityOnly ? "Quezon City" : city,
    province: text(value.province, 150, "the province"),
    postalCode: matching(text(value.postalCode, 4, "the postal code"), /^\d{4}$/, "Enter a 4-digit postal code."),
    notes: text(value.notes, 150, "the delivery notes", true)
  };
}

// The whole list is sent each time, most recently used first (at most 5).
app.put("/api/me/addresses", route(async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const list = Array.isArray(req.body?.addresses) ? req.body.addresses.slice(0, 5) : [];
  const addresses = list.map((item) => ({ id: text(String(item?.id ?? ""), 20, "the address id"), ...readShipping(item) }));

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query("DELETE FROM addresses WHERE user_id = ?", [user.id]);
    for (const [position, item] of addresses.entries()) {
      await connection.query(
        `INSERT INTO addresses (user_id, id, position, full_name, phone, address, barangay, city, province, postal_code, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, item.id, position, item.fullName, item.phone, item.address, item.barangay,
          item.city, item.province, item.postalCode, item.notes]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ addresses });
}));

// ---------- Orders ----------
function newOrderId() {
  return String(crypto.randomInt(100000, 1000000));
}

// Prices and stock come from the database, never from the browser.
app.post("/api/orders", route(async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;

  const shipping = readShipping(req.body?.shipping, true);
  const method = req.body?.payment?.method;
  if (!PAYMENT_METHODS.includes(method)) throw new InputError("Please choose a payment method.");
  const reference = method === "GCash"
    ? matching(text(req.body?.payment?.reference, 20, "the GCash reference number"), /^[0-9 ]{8,20}$/,
      "Enter the 8 to 20 digit GCash reference number.")
    : "";

  const lines = Array.isArray(req.body?.items) ? req.body.items : [];
  if (lines.length === 0 || lines.length > 50) throw new InputError("Your cart is empty.");

  let orderId;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const items = [];
    for (const line of lines) {
      const qty = Number(line?.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new InputError("Please check the quantities in your cart.");
      // FOR UPDATE locks the stock rows so two shoppers cannot buy the same last item.
      const [[row]] = await connection.query(
        `SELECT p.id, p.name, p.price, p.archived, s.size, s.stock FROM products p
         JOIN product_sizes s ON s.product_id = p.id WHERE p.id = ? AND s.size = ? FOR UPDATE`,
        [Number(line?.id), String(line?.size || "")]);
      if (!row || row.archived) throw new InputError("An item in your cart is no longer available. Please remove it.");
      if (row.stock < qty) {
        throw new InputError(row.stock === 0
          ? `${row.name}: size ${row.size} is sold out. Choose another size.`
          : `${row.name}: only ${row.stock} left in size ${row.size}. Lower the quantity.`);
      }
      await connection.query("UPDATE product_sizes SET stock = stock - ? WHERE product_id = ? AND size = ?",
        [qty, row.id, row.size]);
      items.push({ id: row.id, name: row.name, price: row.price, qty, size: row.size });
    }

    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    for (let attempt = 0; ; attempt++) {
      orderId = newOrderId();
      try {
        await connection.query(
          `INSERT INTO orders (id, user_id, email, customer_name, phone, ship_address, ship_barangay, ship_city,
             ship_province, ship_postal_code, ship_notes, payment_method, payment_ref, subtotal, delivery_fee, total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [orderId, user.id, user.email, shipping.fullName, shipping.phone, shipping.address, shipping.barangay,
            shipping.city, shipping.province, shipping.postalCode, shipping.notes, method, reference,
            subtotal, DELIVERY_FEE, subtotal + DELIVERY_FEE]);
        break;
      } catch (error) {
        if (error.code !== "ER_DUP_ENTRY" || attempt > 5) throw error;
      }
    }
    for (const item of items) {
      await connection.query(
        "INSERT INTO order_items (order_id, product_id, name, price, qty, size) VALUES (?, ?, ?, ?, ?, ?)",
        [orderId, item.id, item.name, item.price, item.qty, item.size]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const order = (await loadOrders(user.id)).find((saved) => saved.id === orderId);
  res.status(201).json({ order, products: await loadProducts() });
}));

// A customer can cancel their own order, with a reason, while it is still Pending.
// The items go back into stock. Once the seller starts preparing it, it can no longer be cancelled here.
const NOT_CANCELLABLE = {
  Preparing: "already being prepared",
  "Out for delivery": "already out for delivery",
  Completed: "already completed"
};
app.post("/api/orders/:id/cancel", route(async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const reason = text(req.body?.reason, 200, "the reason for cancelling");
  const orderId = String(req.params.id);

  // A refusal is returned rather than thrown, so the answer can also carry the latest
  // orders and the account page can show the order's real status.
  const refusal = await inTransaction(async (connection) => {
    // FOR UPDATE: the seller cannot move this order to Preparing while it is being cancelled.
    const [[order]] = await connection.query(
      "SELECT status FROM orders WHERE id = ? AND user_id = ? FOR UPDATE", [orderId, user.id]);
    if (!order) return { status: 404, error: "That order could not be found." };
    if (order.status === "Cancelled") return { status: 400, error: "This order is already cancelled." };
    if (order.status !== "Pending") {
      return { status: 400, error: `This order is ${NOT_CANCELLABLE[order.status] || "already on its way"}, so it can no longer be cancelled.` };
    }
    const [items] = await connection.query(
      "SELECT product_id, size, qty FROM order_items WHERE order_id = ?", [orderId]);
    for (const item of items) {
      await connection.query("UPDATE product_sizes SET stock = stock + ? WHERE product_id = ? AND size = ?",
        [item.qty, item.product_id, item.size]);
    }
    await connection.query(
      "UPDATE orders SET status = 'Cancelled', cancel_reason = ?, cancelled_at = CURRENT_TIMESTAMP WHERE id = ?",
      [reason, orderId]);
    return null;
  });
  const orders = await loadOrders(user.id);
  if (refusal) return res.status(refusal.status).json({ error: refusal.error, orders });
  res.json({ orders, products: await loadProducts() });
}));

// ---------- Reviews, creator designs, newsletter ----------
app.post("/api/reviews", route(async (req, res) => {
  const user = await currentUser(req);
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new InputError("Please choose a star rating.");
  const name = text(req.body?.name, 60, "your name");
  const comment = text(req.body?.comment, 600, "your feedback");
  if (comment.length < 5) throw new InputError("Please write a short comment (at least 5 characters).");
  const [[product]] = await pool.query("SELECT id FROM products WHERE id = ? AND archived = FALSE",
    [Number(req.body?.productId)]);
  if (!product) throw new InputError("Please choose a product.");

  await pool.query("INSERT INTO reviews (product_id, user_id, name, rating, comment) VALUES (?, ?, ?, ?, ?)",
    [product.id, user?.id || null, name, rating, comment]);
  res.status(201).json({ reviews: await loadReviews() });
}));

app.post("/api/design-submissions", route(async (req, res) => {
  const body = req.body || {};
  const designUrl = text(body.designUrl, 300, "the design link", true);
  if (designUrl && !/^https?:\/\//i.test(designUrl)) throw new InputError("The design link must start with https://");
  await pool.query(
    "INSERT INTO design_submissions (name, email, title, design_url, description) VALUES (?, ?, ?, ?, ?)",
    [text(body.name, 80, "your name"), email(body.email), text(body.title, 100, "the design name"),
      designUrl, text(body.description, 1000, "the description")]);
  res.status(201).json({ ok: true });
}));

app.post("/api/newsletter", route(async (req, res) => {
  const [result] = await pool.query("INSERT IGNORE INTO newsletter_signups (email) VALUES (?)", [email(req.body?.email)]);
  res.status(result.affectedRows ? 201 : 200).json({ alreadyJoined: result.affectedRows === 0 });
}));

// ---------- Admin ----------
app.all("/api/admin", adminLogin);

app.get("/api/admin/data", requireAdmin, route(async (req, res) => {
  res.json({
    products: await loadProducts(),
    orders: await loadOrders(),
    designSubmissions: await loadDesignSubmissions(),
    customers: await loadCustomers(),
    reviews: await loadReviews(1000),
    newsletter: await loadNewsletter()
  });
}));

async function savePhoto(connection, productId, photo) {
  await connection.query(
    `INSERT INTO product_images (product_id, mime, data) VALUES (?, 'image/jpeg', ?)
     ON DUPLICATE KEY UPDATE mime = VALUES(mime), data = VALUES(data)`, [productId, photo]);
  // A new version gives the photo a new address, so no browser shows the old one from its cache.
  await connection.query("UPDATE products SET photo_version = ? WHERE id = ?", [Date.now(), productId]);
}

async function saveSizeStock(connection, productId, sizes, counts) {
  for (const [index, size] of sizes.entries()) {
    await connection.query(
      `INSERT INTO product_sizes (product_id, size, stock) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE stock = VALUES(stock)`, [productId, size, counts[index]]);
  }
}

// Adds a product from the admin's "Add product" form. It goes on sale straight away.
app.post("/api/admin/products", requireAdmin, photoBody, route(async (req, res) => {
  const details = readProductDetails(req.body);
  const photo = readPhoto(req.body?.photo);
  const sizes = sizesFor({ category: details.category });
  const counts = readSizeStock(sizes, req.body?.sizeStock);
  if (counts.every((count) => count === 0)) {
    throw new InputError("Add at least one piece of stock so the product can go on sale.");
  }

  const productId = await inTransaction(async (connection) => {
    // The next free id; if another product takes it at the same moment, try the one after.
    for (let attempt = 0; ; attempt++) {
      const [[{ nextId }]] = await connection.query("SELECT COALESCE(MAX(id), -1) + 1 AS nextId FROM products");
      try {
        await connection.query("INSERT INTO products (id, name, category, price, description) VALUES (?, ?, ?, ?, ?)",
          [nextId, details.name, details.category, details.price, details.description]);
      } catch (error) {
        if (error.code === "ER_DUP_ENTRY" && attempt < 5) continue;
        throw error;
      }
      await saveSizeStock(connection, nextId, sizes, counts);
      await savePhoto(connection, nextId, photo);
      return nextId;
    }
  });
  res.status(201).json({ productId, products: await loadProducts() });
}));

// Changes a product: its details and photo (the Edit form), its stock per size (Save),
// or whether it is on sale (Archive and Restore).
app.patch("/api/admin/products/:id", requireAdmin, photoBody, route(async (req, res) => {
  const productId = Number(req.params.id);
  const [[product]] = await pool.query("SELECT * FROM products WHERE id = ?", [productId]);
  if (!product) return res.status(404).json({ error: "That product could not be found." });

  const body = req.body || {};
  const details = body.name !== undefined ? readProductDetails(body) : null;
  const photo = body.photo !== undefined ? readPhoto(body.photo) : null;
  const sizes = sizesFor({ ...product, ...details });
  const counts = body.sizeStock ? readSizeStock(sizes, body.sizeStock) : null;

  await inTransaction(async (connection) => {
    let archived = typeof body.archived === "boolean" ? body.archived : Boolean(product.archived);
    if (details) {
      await connection.query("UPDATE products SET name = ?, category = ?, price = ?, description = ? WHERE id = ?",
        [details.name, details.category, details.price, details.description, productId]);
      // A new category can mean other sizes (outerwear has no XXL), so drop sizes it no longer has.
      await connection.query("DELETE FROM product_sizes WHERE product_id = ? AND size NOT IN (?)", [productId, sizes]);
    }
    if (photo) await savePhoto(connection, productId, photo);
    if (counts) {
      await saveSizeStock(connection, productId, sizes, counts);
      // Sold-out products leave the shop automatically.
      if (counts.every((count) => count === 0)) archived = true;
    }
    await connection.query(
      `UPDATE products SET archived = ?,
         archived_at = CASE WHEN ? THEN COALESCE(archived_at, NOW()) ELSE NULL END WHERE id = ?`,
      [archived, archived, productId]);
  });
  res.json({ products: await loadProducts() });
}));

app.patch("/api/admin/orders/:id", requireAdmin, route(async (req, res) => {
  const orderId = String(req.params.id);
  const [[order]] = await pool.query("SELECT status FROM orders WHERE id = ?", [orderId]);
  if (!order) return res.status(404).json({ error: "That order could not be found." });
  if (order.status === "Cancelled") throw new InputError("This order was cancelled by the customer.");
  const next = ORDER_STEPS[ORDER_STEPS.indexOf(order.status) + 1];
  if (!next) throw new InputError("That order is already completed.");
  // Only if nobody changed it in the meantime, for example the customer cancelling it a moment ago.
  const [result] = await pool.query("UPDATE orders SET status = ? WHERE id = ? AND status = ?",
    [next, orderId, order.status]);
  if (!result.affectedRows) throw new InputError("This order just changed. Reload the page to see its new status.");
  res.json({ status: next, orders: await loadOrders() });
}));

// The seller's decision on a creator's design: Accepted (URBN will buy and produce it) or Declined.
app.patch("/api/admin/design-submissions/:id", requireAdmin, route(async (req, res) => {
  const status = req.body?.status ?? "Reviewed";
  if (!DESIGN_DECISIONS.includes(status)) throw new InputError("Please choose Accept or Decline.");
  const [result] = await pool.query("UPDATE design_submissions SET status = ? WHERE id = ?",
    [status, Number(req.params.id)]);
  if (!result.affectedRows) return res.status(404).json({ error: "That design submission could not be found." });
  res.json({ designSubmissions: await loadDesignSubmissions() });
}));

app.delete("/api/admin/reviews/:id", requireAdmin, route(async (req, res) => {
  const [result] = await pool.query("DELETE FROM reviews WHERE id = ?", [Number(req.params.id)]);
  if (!result.affectedRows) return res.status(404).json({ error: "That review could not be found." });
  res.json({ reviews: await loadReviews(1000) });
}));

app.delete("/api/admin/newsletter/:email", requireAdmin, route(async (req, res) => {
  const [result] = await pool.query("DELETE FROM newsletter_signups WHERE email = ?", [String(req.params.email)]);
  if (!result.affectedRows) return res.status(404).json({ error: "That email is not on the list." });
  res.json({ newsletter: await loadNewsletter() });
}));

// 30 days of sample orders and example stock levels, for showing the dashboard.
app.post("/api/admin/demo", requireAdmin, route(async (req, res) => {
  const products = await loadProducts();
  const exampleStockLevels = [12, 7, 3, 0, 2];
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (let index = 0; index < 30; index++) {
      const product = products[index % products.length];
      const qty = (index % 3) + 1;
      const method = PAYMENT_METHODS[index % 2];
      const date = new Date();
      date.setDate(date.getDate() - (29 - index));
      date.setHours(12, 0, 0, 0);
      let orderId;
      do {
        orderId = newOrderId();
        const [[taken]] = await connection.query("SELECT id FROM orders WHERE id = ?", [orderId]);
        if (!taken) break;
      } while (true);
      await connection.query(
        `INSERT INTO orders (id, email, customer_name, phone, ship_address, ship_barangay, ship_city, ship_province,
           ship_postal_code, payment_method, payment_ref, subtotal, total, status, created_at)
         VALUES (?, 'demo-customer@example.test', ?, '09123456789', '123 Demo Street', 'Sample', 'Quezon City',
           'Metro Manila', '1100', ?, ?, ?, ?, ?, ?)`,
        [orderId, `Demo Customer ${index + 1}`, method,
          method === "GCash" ? `DEMO${String(index + 1).padStart(6, "0")}` : "",
          product.price * qty, product.price * qty, ORDER_STEPS[index % ORDER_STEPS.length], date]);
      await connection.query(
        "INSERT INTO order_items (order_id, product_id, name, price, qty, size) VALUES (?, ?, ?, ?, ?, ?)",
        [orderId, product.id, product.name, product.price, qty, sizesFor(product)[1]]);
    }
    for (const [index, product] of products.entries()) {
      const sizeStock = spreadStock(sizesFor(product), exampleStockLevels[index % exampleStockLevels.length]);
      for (const [size, stock] of Object.entries(sizeStock)) {
        await connection.query("UPDATE product_sizes SET stock = ? WHERE product_id = ? AND size = ?",
          [stock, product.id, size]);
      }
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ products: await loadProducts(), orders: await loadOrders(), customers: await loadCustomers() });
}));

// Clears orders and saved addresses and restores the starting products.
// Accounts, reviews, designs and products added on the admin page stay.
app.post("/api/admin/reset", requireAdmin, route(async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query("DELETE FROM order_items");
    await connection.query("DELETE FROM orders");
    await connection.query("DELETE FROM addresses");
    await resetProducts(connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ products: await loadProducts(), orders: [], customers: await loadCustomers() });
}));

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// Bodies that are too big or are not valid JSON get a clear answer instead of an error page.
app.use((error, req, res, next) => {
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "That is too much to send at once. Please choose a smaller photo." });
  }
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "The request could not be read." });
  next(error);
});

// ---------- The website: only the frontend folder is served ----------
const root = path.join(__dirname, "..", "frontend");
app.use((req, res, next) => {
  if (req.path.startsWith("/pages/admin")) res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use(express.static(root, { index: "index.html", dotfiles: "deny" }));

// "npm start" runs this file directly: set up the database, then start the web server.
// On Vercel, api/index.js loads this file instead, and Vercel sends it the requests.
if (require.main === module) {
  databaseReady()
    .then(() => app.listen(PORT, () => console.log(`URBN is running at http://localhost:${PORT}`)))
    .catch((error) => {
      console.error("Could not connect to MySQL. Check DB_USER and DB_PASSWORD in your .env file.");
      console.error(error.message);
      process.exit(1);
    });
}

module.exports = app;
