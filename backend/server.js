"use strict";

require("dotenv").config();

const http = require("http");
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

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";

const server = http.createServer(app);

// ==========================================
// SOCKET.IO - SESIONES
// ==========================================

setupSocket(server, (origin, cb) => {
  if (
    !origin ||
    /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):5173$/.test(
      origin
    )
  ) {
    return cb(null, true);
  }

  cb(new Error("Origen no permitido"));
});

// ==========================================
// INICIAR BACKEND
// ==========================================

server.listen(PORT, HOST, () => {
  console.log("======================================");
  console.log("🚀 S.A.G.A. Backend iniciado");
  console.log(`💻 Local: http://localhost:${PORT}`);
  console.log(`📱 Red:   http://192.168.1.74:${PORT}`);
  console.log(`🔎 Health: http://192.168.1.74:${PORT}/api/health`);
  console.log("======================================");

  // Automatizaciones en segundo plano
  iniciarProgramadorCortes();
  iniciarProgramadorVencimiento();
});

// ==========================================
// DETENER PROGRAMADORES AL CERRAR
// ==========================================

async function cerrarServidor() {
  console.log("\nDeteniendo programadores y cerrando servidor...");
  detenerProgramadorCortes();
  await detenerProgramadorVencimiento();

  server.close(() => {
    console.log("Servidor cerrado correctamente.");
    process.exit(0);
  });
}

process.once("SIGINT", cerrarServidor);
process.once("SIGTERM", cerrarServidor);