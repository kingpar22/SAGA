const express = require("express");

const {
    verificarToken
} = require("../../middleware/authMiddleware");

const {
    requerirPermiso
} = require("../../middleware/permisoMiddleware");

const {
    listarUsuarios,
    listarRoles,
    crearUsuario,
    editarUsuario,
    restablecerPassword,
    cambiarEstadoUsuario,
    obtenerMiPerfil,
    cambiarMiPassword
} = require("../../controllers/usuarios/usuarioController");

const {
    listarCatalogoPermisosEspeciales,
    listarPermisosEspeciales,
    otorgarPermisoEspecial,
    revocarPermisoEspecial
} = require("../../controllers/usuarios/accesoEspecialController");

const {
    obtenerHistorialUsuario
} = require("../../controllers/usuarios/usuarioHistorialController");

const router = express.Router();


// Estado actual de permisos (siempre calculado en la BD, sin confiar en el JWT).
router.get('/mis-permisos', verificarToken, async (req, res) => {
    try {
        const { obtenerPermisosEfectivos } = require('../../controllers/auth/authController');
        const permisos = await obtenerPermisosEfectivos(Number(req.usuario.id));
        const pool = require('../../config/database');
        const [roles] = await pool.query(`SELECT r.codigo FROM usuario_roles ur JOIN roles r ON r.id=ur.rol_id WHERE ur.usuario_id=? AND r.activo=1`, [req.usuario.id]);
        res.set('Cache-Control', 'no-store');
        return res.json({ok:true,permisos,roles:roles.map(r=>r.codigo)});
    } catch (error) {
        console.error('Consultando permisos actuales:',error);
        return res.status(503).json({ok:false,mensaje:'No se pudieron consultar los permisos'});
    }
});

// ==========================================
// MI PERFIL
// ==========================================
router.get(
    "/perfil",
    verificarToken,
    obtenerMiPerfil
);


// ==========================================
// CAMBIAR MI CONTRASEÑA
// ==========================================
router.put(
    "/perfil/password",
    verificarToken,
    cambiarMiPassword
);


// ==========================================
// LISTAR ROLES
// ==========================================
router.get(
    "/roles",
    verificarToken,
    requerirPermiso("usuarios.crear"),
    listarRoles
);


// ==========================================
// CREAR USUARIO
// ==========================================
router.post(
    "/",
    verificarToken,
    requerirPermiso("usuarios.crear"),
    crearUsuario
);

// ==========================================
// HISTORIAL DE AUDITORÍA DE UN USUARIO
// ==========================================
router.get(
    "/:id/historial",
    verificarToken,
    requerirPermiso("usuarios.ver"),
    requerirPermiso("auditoria.ver"),
    obtenerHistorialUsuario
);

// ==========================================
// CATÁLOGO PARA PERMISOS ESPECIALES
// ==========================================
router.get(
    "/permisos-especiales/catalogo",
    verificarToken,
    requerirPermiso("accesos_especiales.otorgar"),
    listarCatalogoPermisosEspeciales
);

// ==========================================
// LISTAR PERMISOS ESPECIALES DE UN USUARIO
// ==========================================
router.get(
    "/:id/permisos-especiales",
    verificarToken,
    requerirPermiso("accesos_especiales.ver"),
    listarPermisosEspeciales
);


// ==========================================
// OTORGAR PERMISO ESPECIAL
// ==========================================
router.post(
    "/:id/permisos-especiales",
    verificarToken,
    requerirPermiso("accesos_especiales.otorgar"),
    otorgarPermisoEspecial
);


// ==========================================
// REVOCAR PERMISO ESPECIAL
// ==========================================
router.patch(
    "/:id/permisos-especiales/:accesoId/revocar",
    verificarToken,
    requerirPermiso("accesos_especiales.revocar"),
    revocarPermisoEspecial
);


// ==========================================
// EDITAR USUARIO
// ==========================================
router.put(
    "/:id",
    verificarToken,
    requerirPermiso("usuarios.editar"),
    editarUsuario
);


// ==========================================
// RESTABLECER CONTRASEÑA
// ==========================================
router.put(
    "/:id/password",
    verificarToken,
    requerirPermiso("usuarios.password"),
    restablecerPassword
);


// ==========================================
// CAMBIAR ESTADO DE USUARIO
// ==========================================
router.put(
    "/:id/estado",
    verificarToken,
    requerirPermiso("usuarios.estado"),
    cambiarEstadoUsuario
);


// ==========================================
// LISTAR USUARIOS
// ==========================================
router.get(
    "/",
    verificarToken,
    requerirPermiso("usuarios.ver"),
    listarUsuarios
);


module.exports = router;