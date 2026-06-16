const express = require("express");
const router = express.Router();
const db = require("../db/db");
const authMiddleware = require("../middleware/auth");

router.use(authMiddleware);

// Get or create private chat
router.post("/", async (req, res) => {
  let conn;
  try {
    const { otherUserId } = req.body;
    const userId = req.userId;

    if (!otherUserId) {
      return res.status(400).json({
        success: false,
        error: "otherUserId is required",
      });
    }

    if (otherUserId === userId) {
      return res.status(400).json({
        success: false,
        error: "Cannot create chat with yourself",
      });
    }

    conn = await db.getConnection();

    // Check if both users exist
    const users = await conn.query("SELECT id FROM users WHERE id IN (?, ?)", [
      userId,
      otherUserId,
    ]);

    if (users.length !== 2) {
      return res.status(404).json({
        success: false,
        error: "One or both users not found",
      });
    }

    // Find or create chat
    const [user1, user2] = [userId, otherUserId].sort();
    const chats = await conn.query(
      "SELECT id FROM private_chats WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)",
      [user1, user2, user2, user1],
    );

    let chatId;
    if (chats.length > 0) {
      chatId = chats[0].id;
    } else {
      const result = await conn.query(
        "INSERT INTO private_chats (user1_id, user2_id) VALUES (?, ?)",
        [user1, user2],
      );
      chatId = result.insertId;
    }

    res.json({
      success: true,
      message: "Chat retrieved or created",
      chatId,
    });
  } catch (err) {
    console.error("Create/get chat error:", err);
    res
      .status(500)
      .json({ success: false, error: "Failed to create/get chat" });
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

// Get all private chats for user
router.get("/", async (req, res) => {
  let conn;
  try {
    const userId = req.userId;
    conn = await db.getConnection();

    const chats = await conn.query(
      `SELECT 
        pc.id, 
        pc.created_at, 
        pc.updated_at,
        CASE 
          WHEN pc.user1_id = ? THEN u2.id 
          ELSE u1.id 
        END as otherUserId,
        CASE 
          WHEN pc.user1_id = ? THEN u2.username 
          ELSE u1.username 
        END as otherUsername,
        CASE 
          WHEN pc.user1_id = ? THEN u2.profile_picture 
          ELSE u1.profile_picture 
        END as otherUserProfilePicture,
        CASE 
          WHEN pc.user1_id = ? THEN u2.status 
          ELSE u1.status 
        END as otherUserStatus
      FROM private_chats pc
      JOIN users u1 ON pc.user1_id = u1.id
      JOIN users u2 ON pc.user2_id = u2.id
      WHERE pc.user1_id = ? OR pc.user2_id = ?
      ORDER BY pc.updated_at DESC`,
      [userId, userId, userId, userId, userId, userId],
    );

    res.json({ success: true, chats });
  } catch (err) {
    console.error("Get chats error:", err);
    res.status(500).json({ success: false, error: "Failed to get chats" });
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

// Get messages from private chat
router.get("/:chatId/messages", async (req, res) => {
  let conn;
  try {
    const { chatId } = req.params;
    const userId = req.userId;
    conn = await db.getConnection();

    // Verify user is part of chat
    const chats = await conn.query(
      "SELECT id FROM private_chats WHERE id = ? AND (user1_id = ? OR user2_id = ?)",
      [chatId, userId, userId],
    );

    if (chats.length === 0) {
      return res.status(403).json({
        success: false,
        error: "Unauthorized to access this chat",
      });
    }

    const messages = await conn.query(
      `SELECT m.id, m.sender_id, m.content, m.message_type, m.file_url, m.created_at, u.username
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.private_chat_id = ?
       ORDER BY m.created_at ASC`,
      [chatId],
    );

    res.json({ success: true, messages });
  } catch (err) {
    console.error("Get messages error:", err);
    res.status(500).json({ success: false, error: "Failed to get messages" });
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

// Send message to private chat
router.post("/:chatId/messages", async (req, res) => {
  let conn;
  try {
    const { chatId } = req.params;
    const { content, messageType = "text", fileUrl } = req.body;
    const userId = req.userId;

    if (!content) {
      return res.status(400).json({
        success: false,
        error: "Message content is required",
      });
    }

    conn = await db.getConnection();

    // Verify user is part of chat
    const chats = await conn.query(
      "SELECT id FROM private_chats WHERE id = ? AND (user1_id = ? OR user2_id = ?)",
      [chatId, userId, userId],
    );

    if (chats.length === 0) {
      return res.status(403).json({
        success: false,
        error: "Unauthorized to access this chat",
      });
    }

    // Insert message
    const result = await conn.query(
      "INSERT INTO messages (sender_id, private_chat_id, content, message_type, file_url) VALUES (?, ?, ?, ?, ?)",
      [userId, chatId, content, messageType, fileUrl || null],
    );

    // Update chat timestamp
    await conn.query(
      "UPDATE private_chats SET updated_at = NOW() WHERE id = ?",
      [chatId],
    );

    res.status(201).json({
      success: true,
      message: "Message sent",
      messageId: result.insertId,
    });
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ success: false, error: "Failed to send message" });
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
