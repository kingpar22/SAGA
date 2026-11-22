const pool = require("../../config/database");
// ==========================================
// LISTAR ROLES ADMINISTRABLES
// SUPERADMIN NUNCA SE MUESTRA
// ==========================================
const listarRolesAdministrables = async (req, res) => {
    try {
        const [roles] = await pool.query(`
            SELECT
                id,
                codigo,
                nombre,
                descripcion,
                activo
            FROM roles
            WHERE activo = 1
              AND codigo <> 'SUPERADMIN'
            ORDER BY nombre ASC
        `);
        return res.status(200).json({
            ok: true,
            roles
        });
    } catch (error) {
        console.error(
            "Error al listar roles administrables:",
            error
        );
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al obtener los roles"
        });
    }
};
// ==========================================
// LISTAR TODOS LOS PERMISOS DEL SISTEMA
// ==========================================
const listarPermisos = async (req, res) => {
    try {
        const [permisos] = await pool.query(`
            SELECT
                id,
                codigo,
                modulo,
                descripcion
            FROM permisos
            ORDER BY modulo ASC, descripcion ASC
        `);
        // Agrupar por módulo
        const modulos = {};
        permisos.forEach((permiso) => {
            if (!modulos[permiso.modulo]) {
                modulos[permiso.modulo] = [];
            }
            modulos[permiso.modulo].push(permiso);
        });
        return res.status(200).json({
            ok: true,
            total: permisos.length,
            permisos,
            modulos
        });
    } catch (error) {
        console.error(
            "Error al listar permisos:",
            error
        );
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al obtener los permisos"
        });
    }
};
// ==========================================
// OBTENER PERMISOS DE UN ROL
// ==========================================
const obtenerPermisosRol = async (req, res) => {
    try {
        const rolId = Number(req.params.id);
        if (
            !Number.isInteger(rolId) ||
            rolId <= 0
        ) {
            return res.status(400).json({
                ok: false,
                mensaje: "ID de rol no válido"
            });
        }
        // ======================================
        // VERIFICAR ROL
        // ======================================
        const [roles] = await pool.query(
            `
            SELECT
                id,
                codigo,
                nombre,
                descripcion,
                activo
            FROM roles
            WHERE id = ?
            LIMIT 1
            `,
            [rolId]
        );
        if (roles.length === 0) {
            return res.status(404).json({
                ok: false,
                mensaje: "Rol no encontrado"
            });
        }
        // ======================================
        // PROTEGER SUPERADMIN
        // ======================================
        if (roles[0].codigo === "SUPERADMIN") {
            return res.status(403).json({
                ok: false,
                mensaje:
                    "Los permisos del Superadministrador no pueden administrarse"
            });
        }
        // ======================================
        // OBTENER PERMISOS ASIGNADOS
        // ======================================
        const [permisos] = await pool.query(
            `
            SELECT
                p.id,
                p.codigo,
                p.modulo,
                p.descripcion
            FROM permisos p
            INNER JOIN rol_permisos rp
                ON rp.permiso_id = p.id
            WHERE rp.rol_id = ?
            ORDER BY p.modulo ASC, p.descripcion ASC
            `,
            [rolId]
        );
        return res.status(200).json({
            ok: true,
            rol: roles[0],
            total: permisos.length,
            permisos
        });
    } catch (error) {
        console.error(
            "Error al obtener permisos del rol:",
            error
        );
        return res.status(500).json({
            ok: false,
            mensaje:
                "Error interno al obtener los permisos del rol"
        });
    }
};
// ==========================================
// ACTUALIZAR PERMISOS DE UN ROL
// ==========================================
const actualizarPermisosRol = async (req, res) => {
    let conexion;
    try {
        const rolId = Number(req.params.id);
        const permisosRecibidos =
            req.body?.permisos;
        // ======================================
        // VALIDAR ID DEL ROL
        // ======================================
        if (
            !Number.isInteger(rolId) ||
            rolId <= 0
        ) {
            return res.status(400).json({
                ok: false,
                mensaje: "ID de rol no válido"
            });
        }
        // ======================================
        // VALIDAR ARREGLO DE PERMISOS
        // ======================================
        if (!Array.isArray(permisosRecibidos)) {
            return res.status(400).json({
                ok: false,
                mensaje:
                    "Debes enviar un arreglo de permisos"
            });
        }
        // ======================================
        // NORMALIZAR IDs
        // ======================================
        const permisosIds = [
            ...new Set(
                permisosRecibidos
                    .map((id) => Number(id))
                    .filter(
                        (id) =>
                            Number.isInteger(id) &&
                            id > 0
                    )
            )
        ];
        // Detectar IDs inválidos o repetidos
        if (
            permisosIds.length !==
            permisosRecibidos.length
        ) {
            return res.status(400).json({
                ok: false,
                mensaje:
                    "La lista de permisos contiene valores no válidos o duplicados"
            });
        }
        // ======================================
        // OBTENER CONEXIÓN
        // ======================================
        conexion = await pool.getConnection();
        // ======================================
        // VERIFICAR QUE EL ROL EXISTA
        // ======================================
        const [roles] = await conexion.query(
            `
            SELECT
                id,
                codigo,
                nombre
            FROM roles
            WHERE id = ?
            LIMIT 1
            `,
            [rolId]
        );
        if (roles.length === 0) {
            conexion.release();
            conexion = null;
            return res.status(404).json({
                ok: false,
                mensaje: "Rol no encontrado"
            });
        }
        // ======================================
        // SUPERADMIN NO PUEDE MODIFICARSE
        // ======================================
        if (
            roles[0].codigo ===
            "SUPERADMIN"
        ) {
            conexion.release();
            conexion = null;
            return res.status(403).json({
                ok: false,
                mensaje:
                    "Los permisos del Superadministrador no pueden modificarse"
            });
        }
        // ======================================
        // PROTEGER roles.administrar
        // ======================================
        // Este permiso solamente puede
        // pertenecer al SUPERADMIN.
        // ======================================
        const [permisosReservados] =
            await conexion.query(
                `
                SELECT id
                FROM permisos
                WHERE codigo = 'roles.administrar'
                LIMIT 1
                `
            );
        if (
            permisosReservados.length > 0 &&
            permisosIds.includes(
                Number(
                    permisosReservados[0].id
                )
            )
        ) {
            conexion.release();
            conexion = null;
            return res.status(403).json({
                ok: false,
                mensaje:
                    "El permiso roles.administrar está reservado para el Superadministrador"
            });
        }
        // ======================================
        // VERIFICAR QUE TODOS LOS PERMISOS
        // EXISTAN
        // ======================================
        if (permisosIds.length > 0) {
            const placeholders =
                permisosIds
                    .map(() => "?")
                    .join(",");
            const [permisosExistentes] =
                await conexion.query(
                    `
                    SELECT id
                    FROM permisos
                    WHERE id IN (${placeholders})
                    `,
                    permisosIds
                );
            if (
                permisosExistentes.length !==
                permisosIds.length
            ) {
                conexion.release();
                conexion = null;
                return res.status(400).json({
                    ok: false,
                    mensaje:
                        "Uno o más permisos enviados no existen"
                });
            }
        }
        // ======================================
        // INICIAR TRANSACCIÓN
        // ======================================
        await conexion.beginTransaction();
        // ======================================
        // ELIMINAR PERMISOS ACTUALES
        // ======================================
        await conexion.query(
            `
            DELETE FROM rol_permisos
            WHERE rol_id = ?
            `,
            [rolId]
        );
        // ======================================
        // INSERTAR NUEVOS PERMISOS
        // ======================================
        if (permisosIds.length > 0) {
            const valores =
                permisosIds.map(
                    (permisoId) => [
                        rolId,
                        permisoId
                    ]
                );
            await conexion.query(
                `
                INSERT INTO rol_permisos
                    (rol_id, permiso_id)
                VALUES ?
                `,
                [valores]
            );
        }
        // ======================================
        // CONFIRMAR TRANSACCIÓN
        // ======================================
        await conexion.commit();
        return res.status(200).json({
            ok: true,
            mensaje:
                "Permisos del rol actualizados correctamente",
            rol: roles[0],
            total: permisosIds.length
        });
    } catch (error) {
        // ======================================
        // REVERTIR SI HUBO ERROR
        // ======================================
        if (conexion) {
            try {
                await conexion.rollback();
            } catch (rollbackError) {
                console.error(
                    "Error al revertir actualización de permisos:",
                    rollbackError
                );
            }
        }
        console.error(
            "Error al actualizar permisos del rol:",
            error
        );
        return res.status(500).json({
            ok: false,
            mensaje:
                "Error interno al actualizar los permisos del rol"
        });
    } finally {
        // ======================================
        // LIBERAR CONEXIÓN
        // ======================================
        if (conexion) {
            conexion.release();
        }
    }
};
// ==========================================
// EXPORTACIONES
// ==========================================
module.exports = {
    listarRolesAdministrables,
    listarPermisos,
    obtenerPermisosRol,
    actualizarPermisosRol
};