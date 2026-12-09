// Admin sign-in, checked on the server so the password is never sent to visitors.
// The password is ADMIN_PASSWORD in backend/.env. Mounted at /api/admin by server.js:
//   GET    -> is this browser signed in?
//   POST   -> sign in with { password }
//   DELETE -> sign out
const crypto = require("crypto");

const COOKIE = "urbn_admin";
const SESSION_SECONDS = 2 * 60 * 60;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
// Kept in memory, so it slows guessing down but resets when the server restarts.
const attempts = new Map();

const sign = (value, secret) => crypto.createHmac("sha256", secret).update(value).digest("hex");
const matches = (left, right) => crypto.timingSafeEqual(
  crypto.createHash("sha256").update(left).digest(),
  crypto.createHash("sha256").update(right).digest()
);

function hasSession(req, secret) {
  const token = (req.headers.cookie || "").split("; ").find((part) => part.startsWith(`${COOKIE}=`));
  if (!token) return false;
  const [expires, signature] = token.slice(COOKIE.length + 1).split(".");
  return Number(expires) > Date.now() && matches(signature || "", sign(expires, secret));
}

// "Secure" only over HTTPS, so signing in also works on http://localhost.
function setCookie(req, res, value, maxAge) {
  const secure = req.headers["x-forwarded-proto"] === "https" || req.socket?.encrypted ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/api; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`);
}

const handler = async (req, res) => {
  const send = (status, body) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };

  const password = process.env.ADMIN_PASSWORD;
  if (!password) return send(503, { error: "Admin sign-in is not set up yet." });

  if (req.method === "GET") return send(200, { signedIn: hasSession(req, password) });

  if (req.method === "DELETE") {
    setCookie(req, res, "", 0);
    return send(200, { signedIn: false });
  }

  if (req.method !== "POST") return send(405, { error: "Method not allowed." });

  const visitor = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0];
  const record = attempts.get(visitor);
  const recent = record && Date.now() - record.since < LOCK_MS ? record : { count: 0, since: Date.now() };
  if (recent.count >= MAX_ATTEMPTS) {
    return send(429, { error: "Too many attempts. Please wait 15 minutes and try again." });
  }

  let given = "";
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    given = String(body?.password || "");
  } catch {
    return send(400, { error: "Please enter your password." });
  }

  if (!matches(given, password)) {
    recent.count += 1;
    attempts.set(visitor, recent);
    await new Promise((resolve) => setTimeout(resolve, 600));
    const left = MAX_ATTEMPTS - recent.count;
    return send(401, {
      error: left > 0
        ? `Incorrect password. ${left} ${left === 1 ? "try" : "tries"} left.`
        : "Too many attempts. Please wait 15 minutes and try again."
    });
  }

  attempts.delete(visitor);
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  setCookie(req, res, `${expires}.${sign(expires, password)}`, SESSION_SECONDS);
  return send(200, { signedIn: true });
};

module.exports = handler;
// Used by server.js to protect the admin API routes.
module.exports.hasSession = (req) => Boolean(process.env.ADMIN_PASSWORD) && hasSession(req, process.env.ADMIN_PASSWORD);
