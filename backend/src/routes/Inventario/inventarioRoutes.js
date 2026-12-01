"use strict";

const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");
const { validarRequest } = require("../../middleware/validarRequest");
const {
  validarCrearItem,
  validarMovimientoItem,
} = require("../../validators/Inventario/inventarioValidator");

const {
  getItems,
  postItem,
  postMovimiento,
  getMovimientos,
} = require("../../controllers/Inventario/inventarioController");

router.use(verificarToken);

router.get("/items", requerirPermiso("inventario.ver"), getItems);
router.post(
  "/items",
  requerirPermiso("inventario.modificar"),
  validarRequest(validarCrearItem),
  postItem
);

router.post(
  "/items/:id/movimientos",
  requerirPermiso("inventario.modificar"),
  validarRequest(validarMovimientoItem),
  postMovimiento
);
router.get("/movimientos", requerirPermiso("inventario.ver"), getMovimientos);

module.exports = router;