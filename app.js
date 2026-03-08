const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { testConnection } = require("./config/db");
const visitRoutes = require("./routes/visit.routes");

const app = express();

/* ---------- Middlewares ---------- */
app.use(cors());
app.use(express.json());

/* ---------- Health Route ---------- */
app.use("/visits", visitRoutes);
app.get("/", (req, res) => {
  res.send("ZeroWait API Running");
});

/* ---------- Start Server ---------- */
const PORT = process.env.PORT || 5000;

async function startServer() {
  await testConnection();

  app.listen(PORT, () => {
    console.log(`http://localhost:${PORT}`);
  });
}

startServer();
