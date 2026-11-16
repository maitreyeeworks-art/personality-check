require("dotenv").config({ path: require("node:path").resolve(__dirname, "../.env") });
const path = require("node:path");
const { createApp } = require("./app.cjs");
const { openDatabase, seedAdmin } = require("./database.cjs");

const jwtSecret = process.env.JWT_SECRET;
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set in the project .env file.");
}
const databasePath = process.env.DATABASE_PATH
  ? path.resolve(__dirname, "..", process.env.DATABASE_PATH)
  : path.join(__dirname, "data", "assessment.sqlite");
const db = openDatabase(databasePath);
seedAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
const app = createApp({
  db, jwtSecret, clientOrigin, production: process.env.NODE_ENV === "production"
});
const port = Number(process.env.PORT || 3001);
app.listen(port, "0.0.0.0", () => console.log(`Assessment API listening on http://localhost:${port}`));
