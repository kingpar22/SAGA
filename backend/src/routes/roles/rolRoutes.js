const express = require("express");
const {
    verificarToken
} = require("../../middleware/authMiddleware");
const {
    requerirPermiso
} = require("../../middleware/permisoMiddleware");
const {
    listarRolesAdministrables,
    listarPermisos,
    obtenerPermisosRol,
    actualizarPermisosRol
} = require("../../controllers/roles/rolController");
const router = express.Router();
// ==========================================
// TODAS ESTAS RUTAS REQUIEREN
// roles.administrar
// ==========================================
// ==========================================
// LISTAR ROLES
// GET /api/roles
// ==========================================
router.get(
    "/",
    verificarToken,
    requerirPermiso("roles.administrar"),
    listarRolesAdministrables
);
// ==========================================
// LISTAR TODOS LOS PERMISOS
// GET /api/roles/permisos
// ==========================================
router.get(
    "/permisos",
    verificarToken,
    requerirPermiso("roles.administrar"),
    listarPermisos
);
// ==========================================
// OBTENER PERMISOS DE UN ROL
// GET /api/roles/:id/permisos
// ==========================================
router.get(
    "/:id/permisos",
    verificarToken,
    requerirPermiso("roles.administrar"),
    obtenerPermisosRol
);
// ==========================================
// ACTUALIZAR PERMISOS DE UN ROL
// PUT /api/roles/:id/permisos
// ==========================================
router.put(
    "/:id/permisos",
    verificarToken,
    requerirPermiso("roles.administrar"),
    actualizarPermisosRol
);
module.exports = router;