"use strict";

const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");

const {
  getItems,
  postItem,
  postMovimiento,
  getMovimientos,
} = require("../../controllers/Inventario/inventarioController");

const validarIdPositivo = (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: "ID de artículo no válido",
    });
  }
  return next();
};

router.use(verificarToken);

// Consulta y registro de artículos
router.get("/items", requerirPermiso("inventario.ver"), getItems);
router.post("/items", requerirPermiso("inventario.modificar"), postItem);

// Registro e historial de movimientos
router.post(
  "/items/:id/movimientos",
  requerirPermiso("inventario.modificar"),
  validarIdPositivo,
  postMovimiento
);
router.get("/movimientos", requerirPermiso("inventario.ver"), getMovimientos);

module.exports = router;