
"use strict";

const express = require("express");
const router = express.Router();

const {
  solicitarPromesa,
  listarPromesas,
  autorizarPromesa,
  rechazarPromesa,
  cancelarPromesa,
} = require("../../controllers/PromesasPago/promesaPagoController");

const {
  verificarToken,
} = require("../../middleware/authMiddleware");

const {
  requerirPermiso,
} = require("../../middleware/permisoMiddleware");

// ======================================================
// AUTENTICACIÓN
// ======================================================

// Todas las rutas requieren autenticación.
router.use(verificarToken);

// ======================================================
// CONSULTAR PROMESAS
// ======================================================

router.get(
  "/",
  requerirPermiso("promesas.ver"),
  listarPromesas
);

// ======================================================
// SOLICITAR PROMESA
// ======================================================

router.post(
  "/",
  requerirPermiso("promesas.crear"),
  solicitarPromesa
);

// ======================================================
// AUTORIZAR PROMESA
// ======================================================

router.patch(
  "/:id/autorizar",
  requerirPermiso("promesas.autorizar"),
  autorizarPromesa
);

// ======================================================
// RECHAZAR PROMESA
// ======================================================

router.patch(
  "/:id/rechazar",
  requerirPermiso("promesas.autorizar"),
  rechazarPromesa
);

// ======================================================
// CANCELAR PROMESA VIGENTE
// ======================================================

router.patch(
  "/:id/cancelar",
  requerirPermiso("promesas.cancelar"),
  cancelarPromesa
);

// ======================================================
// EXPORTACIONES
// ======================================================

module.exports = router;
