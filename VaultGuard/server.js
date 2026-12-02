require("dotenv").config();
const app = require("./src/app");
const connectDB = require("./src/config/db");

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`VaultGuard API listening on http://localhost:${port}`);
  connectDB().catch(error => {
    console.error("Initial database connection failed:", error.name || "Error");
    if (error.code === "MONGODB_URI_MISSING") {
      console.error("Set MONGODB_URI in .env to enable account and vault APIs.");
    } else {
      console.error("Check MongoDB Atlas Network Access and the configured connection string. The API will retry on requests.");
    }
  });
});

module.exports = server;