"use strict";

require("dotenv").config();

const http = require("http");
const os = require("os");
const app = require("./app");

const { setupSocket } = require("./src/services/sesiones/sessionService");

const {
  iniciarProgramadorCortes,
  detenerProgramadorCortes,
} = require("./src/jobs/simulacionCortesJob");

const {
  iniciarProgramadorVencimiento,
  detenerProgramadorVencimiento,
} = require("./src/services/PromesasPago/programadorVencimientoPromesas");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const origenesExtra = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

function esOrigenPermitido(origin) {
  if (!origin) return true;
  if (origenesExtra.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):5173$/.test(
    origin
  );
}

function obtenerIpLan() {
  const interfaces = os.networkInterfaces();
  for (const nombre of Object.keys(interfaces)) {
    for (const net of interfaces[nombre] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "127.0.0.1";
}

const server = http.createServer(app);

// ==========================================
// SOCKET.IO - SESIONES
// ==========================================
setupSocket(server, (origin, cb) => {
  if (esOrigenPermitido(origin)) {
    return cb(null, true);
  }
  return cb(new Error("Origen no permitido"));
});

// ==========================================
// INICIAR BACKEND
// ==========================================
server.listen(PORT, HOST, () => {
  const ipLan = obtenerIpLan();
  console.log("======================================");
  console.log("🚀 S.A.G.A. Backend iniciado");
  console.log(`💻 Local:  http://localhost:${PORT}`);
  console.log(`📱 Red:    http://${ipLan}:${PORT}`);
  console.log(`🔎 Health: http://${ipLan}:${PORT}/api/health`);
  console.log("======================================");

  iniciarProgramadorCortes();
  iniciarProgramadorVencimiento();
});

// ==========================================
// DETENER PROGRAMADORES AL CERRAR
// ==========================================
let cerrando = false;

async function cerrarServidor(senal = "SIGINT") {
  if (cerrando) return;
  cerrando = true;

  console.log(`\n[${senal}] Deteniendo programadores y cerrando servidor...`);

  const forzarSalida = setTimeout(() => {
    console.warn("Forzando cierre tras agotar tiempo de espera.");
    process.exit(1);
  }, 8000);
  forzarSalida.unref();

  try {
    detenerProgramadorCortes();
    await detenerProgramadorVencimiento();
  } catch (err) {
    console.error("Error deteniendo programadores:", err);
  }

  if (typeof server.closeAllConnections === "function") {
    server.closeAllConnections();
  }

  server.close(() => {
    clearTimeout(forzarSalida);
    console.log("Servidor cerrado correctamente.");
    process.exit(0);
  });
}

process.once("SIGINT", () => cerrarServidor("SIGINT"));
process.once("SIGTERM", () => cerrarServidor("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("Promesa rechazada no manejada:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Excepción no controlada:", err);
  cerrarServidor("uncaughtException");
});