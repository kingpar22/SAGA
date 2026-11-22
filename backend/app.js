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


const app = express();

// ==========================================
// CORS
// ==========================================
app.use(
  cors({
    origin: (origin, callback) => {
      // Permitir peticiones sin Origin
      // y frontend de desarrollo de SAGA
      if (
        !origin ||
        origin === "http://localhost:5173" ||
        /^http:\/\/127\.0\.0\.1:5173$/.test(origin) ||
        /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}:5173$/.test(origin) ||
        /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}:5173$/.test(origin) ||
        /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}:5173$/.test(
          origin,
        )
      ) {
        return callback(null, true);
      }

      console.log("❌ Origen CORS rechazado:", origin);

      return callback(new Error("Origen no permitido por CORS"));
    },

    credentials: true,
  }),
);

// ==========================================
// MIDDLEWARES
// ==========================================
app.use(express.json());
app.use(cookieParser());

// ==========================================
// RUTA PRINCIPAL
// ==========================================
app.get("/", (req, res) => {
  res.json({
    ok: true,
    mensaje: "API de S.A.G.A. funcionando 🚀",
  });
});

// ==========================================
// ESTADO DE LA API Y BASE DE DATOS
// ==========================================
app.get("/api/health", async (req, res) => {
  try {
    const [resultado] = await pool.query(
      "SELECT DATABASE() AS base_datos, VERSION() AS version",
    );

    res.status(200).json({
      ok: true,

      mensaje: "API de S.A.G.A. funcionando",

      database: "conectada",

      base_datos: resultado[0].base_datos,

      version: resultado[0].version,
    });
  } catch (error) {
    console.error("Error de base de datos:", error.message);

    res.status(500).json({
      ok: false,

      mensaje: "La API funciona, pero no hay conexión con la base de datos",
    });
  }
});

// ==========================================
// RUTAS DE AUTENTICACIÓN
// ==========================================
app.use("/api/auth", authRoutes);

// ==========================================
// RUTAS DE USUARIOS
// ==========================================
app.use("/api/usuarios", usuarioRoutes);

// ==========================================
// RUTAS DE Planes
// ==========================================
app.use("/api/planes", planRoutes);
// ==========================================
// RUTAS DE CLIENTES
// ==========================================
app.use("/api/clientes", clienteRoutes);
// ==========================================
// RUTAS DE ROLES Y PERMISOS
// ==========================================
app.use("/api/roles", rolRoutes);

app.use("/api/empleados", empleadoRoutes);

// ==========================================
// confuguración de la empresa
// ==========================================

app.use("/api/configuracion/empresa", empresaRoutes);

app.use("/api/sesiones", sesionRoutes);
app.use(
  "/api/configuracion/general",
  configuracionGeneralRoutes
);


// ==========================================
// promesas de pago
// ==========================================
app.use("/api/promesas-pago", promesaPagoRoutes);

// ==========================================
// SIMULACIÓN DE CORTES MASIVOS
// SOLO LECTURA - SIN MIKROTIK
// ==========================================
app.use("/api/cortes", corteMasivoRoutes);

// PRUEBA TEMPORAL DE RUTAS
app.get("/api/prueba-cortes", (req, res) => {
  res.json({
    ok: true,
    mensaje: "Este es el backend de SAGA que estamos modificando",
  });
});   
module.exports = app;
