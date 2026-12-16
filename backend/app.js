"use strict";

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const pool = require("./src/config/database");

const usuarioRoutes = require("./src/routes/usuarios/usuarioRoutes");
const authRoutes = require("./src/routes/auth/authRoutes");
const clienteRoutes = require("./src/routes/clientes/clienteRoutes");
const rolRoutes = require("./src/routes/roles/rolRoutes");
const planRoutes = require("./src/routes/planes/planRoutes");
const empleadoRoutes = require("./src/routes/empleados/empleadoRoutes");
const sesionRoutes = require("./src/routes/sesiones/sesionRoutes");
const empresaRoutes = require("./src/routes/Configuracion/empresaRoutes");
const configuracionGeneralRoutes = require("./src/routes/Configuracion/configuracionGeneralRoutes");
const promesaPagoRoutes = require("./src/routes/PromesasPago/promesaPagoRoutes");
const corteMasivoRoutes = require("./src/routes/Cortes/corteMasivoRoutes");
const finanzasRoutes = require("./src/routes/Finanzas/finanzasRoutes");
const inventarioRoutes = require("./src/routes/Inventario/inventarioRoutes");

const app = express();

// ==========================================
// CORS
// ==========================================
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        origin === "http://localhost:5173" ||
        /^http:\/\/127\.0\.0\.1:5173$/.test(origin) ||
        /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}:5173$/.test(origin) ||
        /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}:5173$/.test(origin) ||
        /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}:5173$/.test(
          origin
        )
      ) {
        return callback(null, true);
      }

      console.warn("❌ Origen CORS rechazado:", origin);
      return callback(new Error("Origen no permitido por CORS"));
    },
    credentials: true,
  })
);

// ==========================================
// MIDDLEWARES
// ==========================================
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// ==========================================
// RUTA PRINCIPAL Y HEALTH CHECK
// ==========================================
app.get("/", (req, res) => {
  res.json({
    ok: true,
    mensaje: "API de S.A.G.A. funcionando 🚀",
  });
});

app.get("/api/health", async (req, res) => {
  try {
    const [resultado] = await pool.query(
      "SELECT DATABASE() AS base_datos, VERSION() AS version, NOW() AS hora_bd, UTC_TIMESTAMP() AS hora_utc"
    );

    return res.status(200).json({
      ok: true,
      mensaje: "API de S.A.G.A. funcionando",
      database: "conectada",
      base_datos: resultado[0].base_datos,
      version: resultado[0].version,
      hora_bd: resultado[0].hora_bd,
      hora_utc: resultado[0].hora_utc,
    });
  } catch (error) {
    console.error("Error de base de datos:", error.message);
    return res.status(500).json({
      ok: false,
      mensaje: "La API funciona, pero no hay conexión con la base de datos",
    });
  }
});

// ==========================================
// RUTAS DE MÓDULOS
// ==========================================
app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuarioRoutes);
app.use("/api/planes", planRoutes);
app.use("/api/clientes", clienteRoutes);
app.use("/api/roles", rolRoutes);
app.use("/api/empleados", empleadoRoutes);
app.use("/api/sesiones", sesionRoutes);
app.use("/api/configuracion/empresa", empresaRoutes);
app.use("/api/configuracion/general", configuracionGeneralRoutes);
app.use("/api/promesas-pago", promesaPagoRoutes);
app.use("/api/cortes", corteMasivoRoutes);
app.use("/api/finanzas", finanzasRoutes);
app.use("/api/inventario", inventarioRoutes);

// ==========================================
// 404 Y MANEJO GLOBAL DE ERRORES
// ==========================================
app.use((req, res) => {
  return res.status(404).json({
    ok: false,
    mensaje: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
});

app.use((err, req, res, next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({
      ok: false,
      mensaje: "JSON mal formado en el cuerpo de la petición",
    });
  }

  console.error("Error no controlado en Express:", err);
  const status = Number.isInteger(err?.status) ? err.status : 500;
  return res.status(status).json({
    ok: false,
    mensaje: status < 500 ? err.message : "Error interno del servidor en S.A.G.A.",
  });
});

module.exports = app;