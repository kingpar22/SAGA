const express = require("express");
const router = express.Router();
const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");
const c = require("../../controllers/empleados/empleadoController");
const vinculos = require("../../controllers/empleados/empleadoUsuarioController");
const historial = require("../../controllers/empleados/empleadoHistorialController");
router.get(
  "/",
  verificarToken,
  requerirPermiso("empleados.ver"),
  c.listarEmpleados,
);
router.get(
  "/catalogos",
  verificarToken,
  requerirPermiso("empleados.ver"),
  c.catalogos,
);
router.get(
  "/usuarios-disponibles",
  verificarToken,
  requerirPermiso("usuarios.editar"),
  vinculos.disponibles,
);
router.get(
  "/roles-disponibles",
  verificarToken,
  requerirPermiso("usuarios.crear"),
  vinculos.rolesDisponibles,
);
router.post(
  "/:id/vincular-usuario",
  verificarToken,
  requerirPermiso("usuarios.editar"),
  vinculos.vincular,
);
router.post(
  "/:id/crear-usuario",
  verificarToken,
  requerirPermiso("usuarios.crear"),
  vinculos.crearYVincular,
);
router.post(
  "/",
  verificarToken,
  requerirPermiso("empleados.crear"),
  (req, res, next) => {
    const tipo = req.body?.cuenta?.tipo || "ninguna";
    if (tipo === "crear")
      return requerirPermiso("usuarios.crear")(req, res, next);
    if (tipo === "existente")
      return requerirPermiso("usuarios.editar")(req, res, next);
    next();
  },
  c.crearEmpleado,
);
router.put(
  "/:id",
  verificarToken,
  requerirPermiso("empleados.editar"),
  c.editarEmpleado,
);
router.patch(
  "/:id/estado",
  verificarToken,
  requerirPermiso("empleados.estado"),
  c.cambiarEstadoEmpleado,
);
router.get(
  "/:id/historial",
  verificarToken,
  requerirPermiso("empleados.ver"),
  requerirPermiso("auditoria.ver"),
  historial.obtenerHistorialEmpleado
);
module.exports = router;
