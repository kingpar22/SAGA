const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");

const {
    listarPlanes,
    crearPlan,
    editarPlan,
    cambiarEstadoPlan
} = require("../../controllers/planes/planController");


// ==========================================
// CONSULTAR PLANES
// ==========================================
router.get(
    "/",
    verificarToken,
    requerirPermiso("planes.ver"),
    listarPlanes
);


// ==========================================
// CREAR PLAN
// ==========================================
router.post(
    "/",
    verificarToken,
    requerirPermiso("planes.crear"),
    crearPlan
);


// ==========================================
// EDITAR PLAN
// ==========================================
router.put(
    "/:id",
    verificarToken,
    requerirPermiso("planes.editar"),
    editarPlan
);


// ==========================================
// ACTIVAR / INACTIVAR PLAN
// ==========================================
router.patch(
    "/:id/estado",
    verificarToken,
    requerirPermiso("planes.estado"),
    cambiarEstadoPlan
);


module.exports = router;
