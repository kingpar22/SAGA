const pool = require("../config/database");

// ==========================================
// VERIFICAR PERMISO
// ==========================================
const requerirPermiso = (codigoPermiso) => {

    return async (req, res, next) => {

        try {

            // ======================================
            // USUARIO AUTENTICADO
            // ======================================
            const usuarioId = Number(req.usuario?.id);

            if (
                !Number.isInteger(usuarioId) ||
                usuarioId <= 0
            ) {
                return res.status(401).json({
                    ok: false,
                    mensaje: "Usuario no autenticado"
                });
            }


            // ======================================
            // VERIFICAR QUE EL USUARIO SIGA ACTIVO
            // ======================================
            const [usuarios] = await pool.query(
                `SELECT
                    id,
                    estado
                 FROM usuarios
                 WHERE id = ?
                 LIMIT 1`,
                [usuarioId]
            );

            if (
                usuarios.length === 0 ||
                usuarios[0].estado !== "ACTIVO"
            ) {
                return res.status(403).json({
                    ok: false,
                    mensaje:
                        "El usuario no está activo"
                });
            }


            // ======================================
            // BUSCAR PERMISO EFECTIVO
            //
            // Puede provenir de:
            // 1. Rol del usuario
            // 2. Permiso especial/temporal
            // ======================================
            const [permisos] = await pool.query(
                `
                SELECT permiso_id
                FROM
                (
                    /* ==============================
                       PERMISOS POR ROL
                       ============================== */
                    SELECT p.id AS permiso_id

                    FROM permisos p

                    INNER JOIN rol_permisos rp
                        ON rp.permiso_id = p.id

                    INNER JOIN usuario_roles ur
                        ON ur.rol_id = rp.rol_id

                    INNER JOIN roles r
                        ON r.id = ur.rol_id

                    WHERE ur.usuario_id = ?
                      AND p.codigo = ?
                      AND p.activo = 1
                      AND r.activo = 1


                    UNION


                    /* ==============================
                       PERMISOS ESPECIALES/TEMPORALES
                       ============================== */
                    SELECT p.id AS permiso_id

                    FROM permisos p

                    INNER JOIN usuario_permisos up
                        ON up.permiso_id = p.id

                    WHERE up.usuario_id = ?
                      AND p.codigo = ?
                      AND p.activo = 1

                      /* NO REVOCADO */
                      AND up.revocado_at IS NULL

                      /* YA COMENZÓ O ES PERMANENTE */
                      AND (
                            up.fecha_inicio IS NULL
                            OR up.fecha_inicio <= NOW()
                      )

                      /* NO HA EXPIRADO */
                      AND (
                            up.fecha_fin IS NULL
                            OR up.fecha_fin >= NOW()
                      )

                ) AS permisos_efectivos

                LIMIT 1
                `,
                [
                    usuarioId,
                    codigoPermiso,
                    usuarioId,
                    codigoPermiso
                ]
            );


            // ======================================
            // NO TIENE PERMISO
            // ======================================
            if (permisos.length === 0) {

                return res.status(403).json({
                    ok: false,
                    mensaje:
                        "No tienes permiso para realizar esta acción"
                });
            }


            // ======================================
            // PERMISO CORRECTO
            // ======================================
            next();


        } catch (error) {

            console.error(
                "Error verificando permiso:",
                error
            );

            return res.status(500).json({
                ok: false,
                mensaje:
                    "Error interno verificando permisos"
            });
        }
    };
};


module.exports = {
    requerirPermiso
};