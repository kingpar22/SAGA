const express = require("express");
const router = express.Router();

const {
  verificarToken,
} = require("../../middleware/authMiddleware");

const {
  requerirPermiso,
} = require("../../middleware/permisoMiddleware");

const {
  obtenerConfiguracionGeneral,
  actualizarConfiguracionGeneral,
  obtenerHistorialConfiguracion,
} = require("../../controllers/Configuracion/configuracionGeneralController");

router.use(verificarToken);

router.get(
  "/",
  requerirPermiso("configuracion.ver"),
  obtenerConfiguracionGeneral
);

router.get(
  "/historial",
  requerirPermiso("configuracion.ver"),
  obtenerHistorialConfiguracion
);

router.put(
  "/",
  requerirPermiso("configuracion.catalogos"),
  actualizarConfiguracionGeneral
);

module.exports = router;