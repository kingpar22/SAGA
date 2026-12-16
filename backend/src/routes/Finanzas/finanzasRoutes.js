"use strict";

const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");

const {
  getContexto,
  getEstadoCuenta,
  postRegistrarPago,
  postReversarPago,
  getUltimosPagos,
  getResumenDashboard,
} = require("../../controllers/Finanzas/cobranzaController");

const {
  postCrearCargo,
  postGenerarMensualidades,
  patchCancelarCargo,
} = require("../../controllers/Finanzas/cargosController");

router.use(verificarToken);

// Catálogos y contexto
router.get(
  "/contexto",
  requerirPermiso("pagos.ver"),
  getContexto
);

// Resumen del dashboard financiero
router.get(
  "/resumen-dashboard",
  requerirPermiso("pagos.ver"),
  getResumenDashboard
);

// Estado de cuenta del cliente
router.get(
  "/estado-cuenta/:clienteId",
  requerirPermiso("cargos.ver"),
  getEstadoCuenta
);

// Cargos y mensualidades
router.post(
  "/cargos",
  requerirPermiso("cargos.crear"),
  postCrearCargo
);

router.post(
  "/cargos/generar-mensualidades",
  requerirPermiso("cargos.crear"),
  postGenerarMensualidades
);

router.patch(
  "/cargos/:id/cancelar",
  requerirPermiso("cargos.cancelar"),
  patchCancelarCargo
);

// Pagos y recibos
router.get(
  "/pagos",
  requerirPermiso("pagos.ver"),
  getUltimosPagos
);

router.post(
  "/pagos",
  requerirPermiso("pagos.registrar"),
  postRegistrarPago
);

router.post(
  "/pagos/:id/reversar",
  requerirPermiso("pagos.reversar"),
  postReversarPago
);

module.exports = router;  