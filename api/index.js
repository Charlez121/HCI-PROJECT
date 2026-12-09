// Vercel runs this file as a serverless function. vercel.json sends every /api/... request
// here, and the Express app from backend/server.js answers it, the same as on localhost.
module.exports = require("../backend/server");
