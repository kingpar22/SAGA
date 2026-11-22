
"use strict";

// ==========================================
// SAGA V3 - RUTAS DE CORTES MASIVOS
// SOLO SIMULACIÓN - SIN MIKROTIK
// ==========================================

const express = require("express");

const {
  verificarToken,
} = require("../../middleware/authMiddleware");

const {
  requerirPermiso,
} = require("../../middleware/permisoMiddleware");

const {
  consultarSimulacionCortes,
} = require("../../controllers/Cortes/corteMasivoController");

const router = express.Router();

// ==========================================
// CONSULTAR SIMULACIÓN DE CORTES
// GET /api/cortes/simulacion
// ==========================================

router.get(
  "/simulacion",
  verificarToken,
  requerirPermiso("cortes.simular"),
  consultarSimulacionCortes
);

module.exports = router;
