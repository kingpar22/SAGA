const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");

const {
  listarPlanes,
  crearPlan,
  editarPlan,
  cambiarEstadoPlan,
  listarPlanesTv,
  crearPlanTv,
  editarPlanTv,
  cambiarEstadoPlanTv,
} = require("../../controllers/planes/planController");

// ==========================================
// PLANES DE TV (paquetes_tv)
// ==========================================
router.get(
  "/tv",
  verificarToken,
  requerirPermiso("planes.ver"),
  listarPlanesTv
);

router.post(
  "/tv",
  verificarToken,
  requerirPermiso("planes.crear"),
  crearPlanTv
);

router.put(
  "/tv/:id",
  verificarToken,
  requerirPermiso("planes.editar"),
  editarPlanTv
);

router.patch(
  "/tv/:id/estado",
  verificarToken,
  requerirPermiso("planes.estado"),
  cambiarEstadoPlanTv
);

// ==========================================
// PLANES DE INTERNET (planes_internet)
// ==========================================
router.get("/", verificarToken, requerirPermiso("planes.ver"), listarPlanes);

router.post("/", verificarToken, requerirPermiso("planes.crear"), crearPlan);

router.put("/:id", verificarToken, requerirPermiso("planes.editar"), editarPlan);

router.patch(
  "/:id/estado",
  verificarToken,
  requerirPermiso("planes.estado"),
  cambiarEstadoPlan
);

module.exports = router;