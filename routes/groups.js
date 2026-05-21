const express = require("express");
const router = express.Router();
const db = require("../db/db");
const authMiddleware = require("../middleware/auth");

router.use(authMiddleware);

// Create group
router.post("/", async (req, res) => {
  try {
    const { name, description } = req.body;
    const userId = req.userId;

    console.log("[CREATE GROUP] Received request:", {
      name,
      description,
      userId,
    });

    if (!name) {
      return res.status(400).json({
        success: false,
        error: "Group name is required",
      });
    }

    const conn = await db.getConnection();
    console.log("[CREATE GROUP] Database connection acquired");

    // Create group
    const groupResult = await conn.query(
      "INSERT INTO groups (name, description, creator_id) VALUES (?, ?, ?)",
      [name, description || null, userId],
    );

    const groupId = Number(groupResult.insertId);
    console.log("[CREATE GROUP] Group created with ID:", groupId);

    // Add creator as admin member
    await conn.query(
      "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)",
      [groupId, userId, "admin"],
    );
    console.log("[CREATE GROUP] Creator added as admin member");

    conn.release();

    console.log("[CREATE GROUP] Success - returning group ID:", groupId);
    res.status(201).json({
      success: true,
      message: "Group created successfully",
      group: {
        id: groupId,
        name,
        description,
      },
    });
  } catch (err) {
    console.error("[CREATE GROUP] Error:", err);
    res.status(500).json({ success: false, error: "Failed to create group" });
  }
});

// Get all groups for user
router.get("/", async (req, res) => {
  try {
    const userId = req.userId;
    console.log(typeof req.userId);
    const conn = await db.getConnection();

    const groups = await conn.query(
      `SELECT g.id, g.name, g.description, g.creator_id, g.created_at,
        COUNT(gm.user_id) as memberCount
       FROM groups g
       JOIN group_members gm ON g.id = gm.group_id
       WHERE g.id IN (
         SELECT group_id FROM group_members WHERE user_id = ?
       )
       GROUP BY g.id
       ORDER BY g.created_at DESC`,
      [userId.toString()],
    );

    conn.release();

    res.json({ success: true, groups });
  } catch (err) {
    console.error("Get groups error:", err);
    res.status(500).json({ success: false, error: "Failed to get groups" });
  }
});

// Get group details
router.get("/:groupId", async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.userId;
    const conn = await db.getConnection();

    // Verify user is member
    const members = await conn.query(
      "SELECT user_id FROM group_members WHERE group_id = ? AND user_id = ?",
      [groupId, userId],
    );

    if (members.length === 0) {
      conn.release();
      return res.status(403).json({
        success: false,
        error: "Unauthorized to access this group",
      });
    }

    const groups = await conn.query("SELECT * FROM groups WHERE id = ?", [
      groupId,
    ]);

    const groupMembers = await conn.query(
      `SELECT u.id, u.username, u.profile_picture, u.status, gm.role, gm.joined_at
       FROM group_members gm
       JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = ?
       ORDER BY gm.joined_at ASC`,
      [groupId],
    );

    conn.release();

    res.json({
      success: true,
      group: groups[0],
      members: groupMembers,
    });
  } catch (err) {
    console.error("Get group error:", err);
    res.status(500).json({ success: false, error: "Failed to get group" });
  }
});

// Add member to group
router.post("/:groupId/members", async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId: newUserId } = req.body;
    const requesterId = req.userId;

    if (!newUserId) {
      return res.status(400).json({
        success: false,
        error: "userId is required",
      });
    }

    const conn = await db.getConnection();

    // Verify requester is admin
    const requester = await conn.query(
      "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
      [groupId, requesterId],
    );

    if (requester.length === 0 || requester[0].role !== "admin") {
      conn.release();
      return res.status(403).json({
        success: false,
        error: "Only admins can add members",
      });
    }

    // Check if user already member
    const existing = await conn.query(
      "SELECT id FROM group_members WHERE group_id = ? AND user_id = ?",
      [groupId, newUserId],
    );

    if (existing.length > 0) {
      conn.release();
      return res.status(400).json({
        success: false,
        error: "User is already a member",
      });
    }

    // Add member
    await conn.query(
      "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)",
      [groupId, newUserId, "member"],
    );

    conn.release();

    res.json({
      success: true,
      message: "Member added successfully",
    });
  } catch (err) {
    console.error("Add member error:", err);
    res.status(500).json({ success: false, error: "Failed to add member" });
  }
});

// Get group messages
router.get("/:groupId/messages", async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.userId;
    const conn = await db.getConnection();

    // Verify user is member
    const members = await conn.query(
      "SELECT user_id FROM group_members WHERE group_id = ? AND user_id = ?",
      [groupId, userId],
    );

    if (members.length === 0) {
      conn.release();
      return res.status(403).json({
        success: false,
        error: "Unauthorized to access this group",
      });
    }

    const messages = await conn.query(
      `SELECT m.id, m.sender_id, m.content, m.message_type, m.file_url, m.created_at, u.username
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.group_id = ?
       ORDER BY m.created_at ASC`,
      [groupId],
    );

    conn.release();

    res.json({ success: true, messages });
  } catch (err) {
    console.error("Get messages error:", err);
    res.status(500).json({ success: false, error: "Failed to get messages" });
  }
});

// Send message to group
router.post("/:groupId/messages", async (req, res) => {
  try {
    const { groupId } = req.params;
    const { content, messageType = "text", fileUrl } = req.body;
    const userId = req.userId;

    if (!content) {
      return res.status(400).json({
        success: false,
        error: "Message content is required",
      });
    }

    const conn = await db.getConnection();

    // Verify user is member
    const members = await conn.query(
      "SELECT user_id FROM group_members WHERE group_id = ? AND user_id = ?",
      [groupId, userId],
    );

    if (members.length === 0) {
      conn.release();
      return res.status(403).json({
        success: false,
        error: "Unauthorized to access this group",
      });
    }

    // Insert message
    const result = await conn.query(
      "INSERT INTO messages (sender_id, group_id, content, message_type, file_url) VALUES (?, ?, ?, ?, ?)",
      [userId, groupId, content, messageType, fileUrl || null],
    );

    // Update group timestamp
    await conn.query("UPDATE groups SET updated_at = NOW() WHERE id = ?", [
      groupId,
    ]);

    conn.release();

    res.status(201).json({
      success: true,
      message: "Message sent",
      messageId: result.insertId,
    });
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ success: false, error: "Failed to send message" });
  }
});

module.exports = router;
