
'use strict';

const pool = require('../../config/database');

async function obtenerHistorialUsuario(req, res) {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
        return res.status(400).json({
            ok: false,
            mensaje: 'ID de usuario inválido'
        });
    }

    const paginaSolicitada = Number.parseInt(req.query.pagina, 10);
    const pagina = Number.isSafeInteger(paginaSolicitada)
        ? Math.max(1, Math.min(100000, paginaSolicitada))
        : 1;

    const limite = 10;

    // Solo movimientos relacionados con el usuario afectado.
    const filtro = `
        a.modulo = 'USUARIOS'
        AND a.entidad = 'usuarios'
        AND a.entidad_id = ?
    `;

    try {
        const [[usuario]] = await pool.query(
            `SELECT id, username, nombre_mostrar, estado
             FROM usuarios
             WHERE id = ?
             LIMIT 1`,
            [id]
        );

        if (!usuario) {
            return res.status(404).json({
                ok: false,
                mensaje: 'Usuario no encontrado'
            });
        }

        const [[conteo]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM auditoria a
             WHERE ${filtro}`,
            [id]
        );

        const total = Number(conteo.total);
        const paginas = Math.max(1, Math.ceil(total / limite));
        const actual = Math.min(pagina, paginas);

        const [historial] = await pool.query(
            `SELECT
                a.id,
                a.accion,
                a.descripcion,
                a.motivo,
                a.resultado,
                a.created_at,
                a.datos_anteriores,
                a.datos_nuevos,
                COALESCE(
                    NULLIF(u.nombre_mostrar, ''),
                    u.username,
                    'Sistema'
                ) AS responsable
             FROM auditoria a
             LEFT JOIN usuarios u
                ON u.id = a.usuario_id
             WHERE ${filtro}
             ORDER BY a.created_at DESC, a.id DESC
             LIMIT ? OFFSET ?`,
            [id, limite, (actual - 1) * limite]
        );

        return res.status(200).json({
            ok: true,
            usuario,
            historial,
            total,
            pagina: actual,
            paginas,
            limite
        });

    } catch (error) {
        console.error('Historial de usuario:', error);

        return res.status(500).json({
            ok: false,
            mensaje: 'No se pudo consultar el historial del usuario'
        });
    }
}

module.exports = { obtenerHistorialUsuario };
