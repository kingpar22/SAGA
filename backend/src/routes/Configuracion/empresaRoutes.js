
const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");

const {
  obtenerEmpresa,
  actualizarEmpresa,

} = require("../../controllers/Configuracion/empresaController");

const {
  subirLogoEmpresa,
  eliminarLogoEmpresa,
  obtenerLogoEmpresa,
} = require("../../controllers/Configuracion/empresaLogoController");

const {
  recibirLogo,
} = require("../../middleware/uploadLogoMiddleware");

// Todas las operaciones requieren autenticación.
router.use(verificarToken);
router.get(
  "/logo",
  requerirPermiso("configuracion.ver"),
  obtenerLogoEmpresa
);

// Consultar información de la empresa.
router.get(
  "/",
  requerirPermiso("configuracion.ver"),
  obtenerEmpresa
);

// Actualizar información de la empresa.
router.put(
  "/",
  requerirPermiso("configuracion.empresa"),
  actualizarEmpresa
);

// Subir o reemplazar el logotipo.
router.post(
  "/logo",
  requerirPermiso("configuracion.empresa"),
  recibirLogo,
  subirLogoEmpresa
);

// Eliminar el logotipo.
router.delete(
  "/logo",
  requerirPermiso("configuracion.empresa"),
  eliminarLogoEmpresa
);

module.exports = router;
