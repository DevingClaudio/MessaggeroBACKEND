const mariadb = require("mariadb");
const express = require("express");
const app = express();
const port = 3001;

app.get("/retrieve-data", async (req, res) => {
  try {
    const sql = "SELECT * FROM ;";
    const result = await db.pool.query(sql);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database error" });
  }
});

app.listen(port, () => {
  console.log("Server attivo sulla porta 3001");
});
