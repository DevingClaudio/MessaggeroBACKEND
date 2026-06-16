const express = require("express");
const router = express.Router();
const db = require("../db/db");
const {
  hashPassword,
  verifyPassword,
  generateToken,
} = require("../utils/auth");

// Register
router.post("/register", async (req, res) => {
  let conn;
  try {
    const { email, username, password } = req.body;

    if (!email || !username || !password) {
      return res.status(400).json({
        success: false,
        error: "Email, username, and password are required",
      });
    }

    conn = await db.getConnection();

    // Check if user already exists
    const existingUser = await conn.query(
      "SELECT id FROM users WHERE email = ? OR username = ?",
      [email, username],
    );

    if (existingUser.length > 0) {
      return res.status(400).json({
        success: false,
        error: "Email or username already exists",
      });
    }

    // Hash password
    const passwordHash = hashPassword(password);

    // Insert user
    const result = await conn.query(
      "INSERT INTO users (email, username, password_hash) VALUES (?, ?, ?)",
      [email, username, passwordHash],
    );

    const userId = Number(result.insertId);
    const token = generateToken(userId, email);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      token,
      user: {
        id: userId,
        email,
        username,
      },
    });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).json({ success: false, error: "Registration failed" });
  } finally {
    if (conn) {
      try {
        conn.release();
      } catch (releaseErr) {
        console.error("Error releasing connection:", releaseErr);
      }
    }
  }
});

// Login
router.post("/login", async (req, res) => {
  let conn;
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: "Email and password are required",
      });
    }

    conn = await db.getConnection();

    const users = await conn.query(
      "SELECT id, email, username, password_hash FROM users WHERE email = ?",
      [email],
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        error: "Invalid credentials",
      });
    }

    const user = users[0];
    const validPassword = verifyPassword(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        error: "Invalid credentials",
      });
    }

    // Update user status
    await conn.query("UPDATE users SET status = 'online' WHERE id = ?", [
      user.id,
    ]);

    const userId = Number(user.id);
    const token = generateToken(userId, user.email);

    res.json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: userId,
        email: user.email,
        username: user.username,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, error: "Login failed" });
  } finally {
    if (conn) {
      try {
        conn.release();
      } catch (releaseErr) {
        console.error("Error releasing connection:", releaseErr);
      }
    }
  }
});

// Get current user
router.get("/me", async (req, res) => {
  let conn;
  try {
    conn = await db.getConnection();
    const user = await conn.query(
      "SELECT id, email, username, profile_picture, status FROM users WHERE id = ?",
      [req.userId],
    );

    if (user.length === 0) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const userData = {
      ...user[0],
      id: Number(user[0].id),
    };

    res.json({ success: true, user: userData });
  } catch (err) {
    console.error("Get user error:", err);
    res.status(500).json({ success: false, error: "Failed to get user" });
  } finally {
    if (conn) {
      try {
        conn.release();
      } catch (releaseErr) {
        console.error("Error releasing connection:", releaseErr);
      }
    }
  }
});

module.exports = router;
