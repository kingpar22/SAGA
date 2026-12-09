"use strict";

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const usarSsl = String(process.env.DB_SSL || "").toLowerCase() === "true";

let sslConfig;
if (usarSsl) {
  const rutaCa = process.env.DB_SSL_CA
    ? path.resolve(process.cwd(), process.env.DB_SSL_CA)
    : path.resolve(__dirname, "../../certs/skysql_chain.pem");

  sslConfig = fs.existsSync(rutaCa)
    ? {
        ca: fs.readFileSync(rutaCa, "utf8"),
        rejectUnauthorized: true,
      }
    : {
        rejectUnauthorized: true,
      };
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "sagav3",
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 15000,
  ...(sslConfig ? { ssl: sslConfig } : {}),
});

module.exports = pool;