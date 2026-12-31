const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: "A valid bearer token is required" });
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) return res.status(503).json({ error: "Authentication is not configured securely" });
  try {
    req.user = jwt.verify(match[1], secret, { issuer: "cat-cpn-cloud", audience: "cat-cpn-cloud-users" });
    next();
  } catch (_error) {
    res.status(401).json({ error: "Token is invalid or expired" });
  }
}

module.exports = { requireAuth };
