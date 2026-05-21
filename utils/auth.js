const crypto = require("crypto");

// Hash password with salt
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, "sha512")
    .toString("hex");
  return salt + ":" + hash;
}

// Verify password
function verifyPassword(password, hashedPassword) {
  const parts = hashedPassword.split(":");
  const salt = parts[0];
  const hash = parts[1];
  const verifyHash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, "sha512")
    .toString("hex");
  return hash === verifyHash;
}

// Generate JWT token (simple implementation)
function generateToken(userId, email) {
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64");
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      email,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60, // 7 days
    }),
  ).toString("base64");

  const signature = crypto
    .createHmac("sha256", process.env.JWT_SECRET || "your-secret-key")
    .update(`${header}.${payload}`)
    .digest("base64");

  return `${header}.${payload}.${signature}`;
}

// Verify JWT token
function verifyToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header = parts[0];
    const payload = parts[1];
    const signature = parts[2];

    const verifySignature = crypto
      .createHmac("sha256", process.env.JWT_SECRET || "your-secret-key")
      .update(`${header}.${payload}`)
      .digest("base64");

    if (signature !== verifySignature) return null;

    const decodedPayload = JSON.parse(
      Buffer.from(payload, "base64").toString(),
    );
    if (decodedPayload.exp < Math.floor(Date.now() / 1000)) return null;

    return decodedPayload;
  } catch (err) {
    return null;
  }
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
};
