const express = require("express");
const router = express.Router();
const db = require("../db/db");
const authMiddleware = require("../middleware/auth");

// Search users (public route)
router.get("/search", async (req, res) => {
  let conn;
  try {
    const { query } = req.query;

    if (!query || query.length < 2) {
      return res.status(400).json({
        success: false,
        error: "Search query must be at least 2 characters",
      });
    }

    conn = await db.getConnection();

    const users = await conn.query(
      "SELECT id, username, profile_picture, status FROM users WHERE username LIKE ? LIMIT 20",
      [`%${query}%`],
    );

    res.json({ success: true, users });
  } catch (err) {
    console.error("Search users error:", err);
    res.status(500).json({ success: false, error: "Failed to search users" });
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

// Get user profile
router.get("/:userId", async (req, res) => {
  let conn;
  try {
    const { userId } = req.params;
    conn = await db.getConnection();

    const users = await conn.query(
      "SELECT id, username, profile_picture, status FROM users WHERE id = ?",
      [userId],
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    res.json({ success: true, user: users[0] });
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

// Update user profile (protected)
router.put("/:userId", authMiddleware, async (req, res) => {
  let conn;
  try {
    const { userId } = req.params;
    const { username, profilePicture } = req.body;
    const requesterId = req.userId;

    // Users can only update their own profile
    if (parseInt(userId) !== requesterId) {
      return res.status(403).json({
        success: false,
        error: "Unauthorized",
      });
    }

    conn = await db.getConnection();

    if (username) {
      const existing = await conn.query(
        "SELECT id FROM users WHERE username = ? AND id != ?",
        [username, userId],
      );

      if (existing.length > 0) {
        return res.status(400).json({
          success: false,
          error: "Username already taken",
        });
      }
    }

    const updates = [];
    const values = [];

    if (username) {
      updates.push("username = ?");
      values.push(username);
    }

    if (profilePicture) {
      updates.push("profile_picture = ?");
      values.push(profilePicture);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: "No fields to update",
      });
    }

    values.push(userId);

    await conn.query(
      `UPDATE users SET ${updates.join(", ")} WHERE id = ?`,
      values,
    );

    const user = await conn.query(
      "SELECT id, username, profile_picture, email, status FROM users WHERE id = ?",
      [userId],
    );

    res.json({
      success: true,
      message: "Profile updated",
      user: user[0],
    });
  } catch (err) {
    console.error("Update user error:", err);
    res.status(500).json({ success: false, error: "Failed to update user" });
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
