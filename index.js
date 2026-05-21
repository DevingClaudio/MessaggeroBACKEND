//const mariadb = require("mariadb");
const express = require("express");
//const db = require("./db/db");
const app = express();
const port = 3001;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS middleware
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.header(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization",
  );
  if (req.method === "OPTIONS") {
    res.sendStatus(200);
  } else {
    next();
  }
});

// Routes
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const privateChatRoutes = require("./routes/privateChats");
const groupRoutes = require("./routes/groups");

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/private-chats", privateChatRoutes);
app.use("/api/groups", groupRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
