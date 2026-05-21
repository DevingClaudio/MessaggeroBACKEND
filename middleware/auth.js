const { verifyToken } = require("../utils/auth");

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];

  if (!token) {
    return res.status(401).json({ success: false, error: "Missing token" });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ success: false, error: "Invalid token" });
  }

  req.userId = decoded.userId;
  req.email = decoded.email;
  next();
}

module.exports = authMiddleware;
