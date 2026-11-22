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
} = require("../../controllers/Configuracion/configuracionGeneralController");

router.use(verificarToken);

router.get(
  "/",
  requerirPermiso("configuracion.ver"),
  obtenerConfiguracionGeneral
);

router.put(
  "/",
  requerirPermiso("configuracion.catalogos"),
  actualizarConfiguracionGeneral
);

module.exports = router;