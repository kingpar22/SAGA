const pool = require('../../config/database');
const { notify, revoke, notifyChanged } = require('../../services/sesiones/sessionService');

const isAdmin = async (id) => {
  const [[r]] = await pool.query(
    `SELECT EXISTS(
      SELECT 1
      FROM usuario_roles ur
      JOIN roles r ON r.id = ur.rol_id
      WHERE ur.usuario_id = ? AND r.activo = 1 AND r.codigo IN ('ADMINISTRADOR','SUPERADMIN')
    ) AS permitido`,
    [id]
  );
  return !!r.permitido;
};

async function listar(req, res) {
  try {
    if (!(await isAdmin(req.usuario.id))) {
      return res.status(403).json({ ok: false, mensaje: 'Acceso exclusivo de administradores' });
    }

    const [sesiones] = await pool.query(
      `SELECT
        s.id,
        s.sesion_id,
        s.usuario_id,
        u.username,
        u.nombre_mostrar,
        s.dispositivo,
        s.nombre_dispositivo,
        s.dispositivo_hash,
        s.ip,
        s.user_agent,
        s.created_at,
        s.ultima_actividad_at,
        s.expira_at,
        s.revocado_at,
        s.revocado_por,
        s.motivo_revocacion,
        EXISTS(
          SELECT 1
          FROM usuario_roles ur
          JOIN roles r ON r.id = ur.rol_id
          WHERE ur.usuario_id = s.usuario_id AND r.activo = 1 AND r.codigo = 'SUPERADMIN'
        ) AS es_superadmin
      FROM sesiones_persistentes s
      JOIN usuarios u ON u.id = s.usuario_id
      ORDER BY s.created_at DESC
      LIMIT 300`
    );

    const normalizadas = sesiones.map((row) => ({
      ...row,
      es_superadmin: Boolean(row.es_superadmin),
    }));

    return res.json({ ok: true, sesiones: normalizadas });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, mensaje: 'No se pudieron listar sesiones' });
  }
}

async function revocar(req, res) {
  let conn;
  try {
    if (!(await isAdmin(req.usuario.id))) {
      return res.status(403).json({ ok: false, mensaje: 'Acceso exclusivo de administradores' });
    }

    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ ok: false, mensaje: 'ID inválido' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[s]] = await conn.query(
      'SELECT id, sesion_id, usuario_id, revocado_at FROM sesiones_persistentes WHERE id = ? FOR UPDATE',
      [id]
    );

    if (!s) {
      await conn.rollback();
      return res.status(404).json({ ok: false, mensaje: 'Sesión no encontrada' });
    }

    if (s.usuario_id === req.usuario.id) {
      await conn.rollback();
      return res.status(403).json({ ok: false, mensaje: 'Para cerrar tu sesión utiliza Cerrar sesión' });
    }

    const [[protect]] = await conn.query(
      `SELECT EXISTS(
        SELECT 1
        FROM usuario_roles ur
        JOIN roles r ON r.id = ur.rol_id
        WHERE ur.usuario_id = ? AND r.codigo = 'SUPERADMIN'
      ) AS protegido`,
      [s.usuario_id]
    );

    if (protect.protegido) {
      await conn.rollback();
      return res.status(403).json({ ok: false, mensaje: 'No se permite revocar sesiones SUPERADMIN desde este panel' });
    }

    await conn.query(
      `UPDATE sesiones_persistentes
       SET revocado_at = COALESCE(revocado_at, NOW()),
           revocado_por = ?,
           motivo_revocacion = COALESCE(motivo_revocacion, 'Revocación administrativa')
       WHERE id = ?`,
      [req.usuario.id, id]
    );

    await conn.commit();
    notify([s.sesion_id]);
    return res.json({ ok: true, mensaje: 'Sesión revocada' });
  } catch (e) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    console.error(e);
    return res.status(500).json({ ok: false, mensaje: 'No se pudo revocar' });
  } finally {
    if (conn) conn.release();
  }
}

async function revocarTodas(req, res) {
  let conn;
  try {
    if (!(await isAdmin(req.usuario.id))) {
      return res.status(403).json({ ok: false, mensaje: 'Acceso exclusivo de administradores' });
    }

    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ ok: false, mensaje: 'ID inválido' });
    }

    if (id === req.usuario.id) {
      return res.status(403).json({ ok: false, mensaje: 'No puedes revocar tu propia cuenta desde este panel' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[u]] = await conn.query('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [id]);
    if (!u) {
      await conn.rollback();
      return res.status(404).json({ ok: false, mensaje: 'Usuario no encontrado' });
    }

    const [[p]] = await conn.query(
      `SELECT EXISTS(
        SELECT 1
        FROM usuario_roles ur
        JOIN roles r ON r.id = ur.rol_id
        WHERE ur.usuario_id = ? AND r.codigo = 'SUPERADMIN'
      ) AS protegido`,
      [id]
    );

    if (p.protegido) {
      await conn.rollback();
      return res.status(403).json({ ok: false, mensaje: 'SUPERADMIN protegido' });
    }

    const ids = await revoke(conn, id, req.usuario.id, 'Revocación administrativa de todas las sesiones');
    await conn.commit();
    notify(ids);
    return res.json({ ok: true, mensaje: `${ids.length} sesiones revocadas` });
  } catch (e) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    console.error(e);
    return res.status(500).json({ ok: false, mensaje: 'Error al revocar sesiones' });
  } finally {
    if (conn) conn.release();
  }
}

async function renombrar(req, res) {
  let conn;
  try {
    if (!(await isAdmin(req.usuario.id))) {
      return res.status(403).json({ ok: false, mensaje: 'Acceso exclusivo de administradores' });
    }

    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ ok: false, mensaje: 'ID inválido' });
    }

    const nombre = typeof req.body?.nombre === 'string' ? req.body.nombre.trim() : '';
    if (!nombre || nombre.length > 80) {
      return res.status(400).json({ ok: false, mensaje: 'El nombre debe tener entre 1 y 80 caracteres' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[sesion]] = await conn.query(
      'SELECT usuario_id, dispositivo_hash FROM sesiones_persistentes WHERE id = ? FOR UPDATE',
      [id]
    );

    if (!sesion) {
      await conn.rollback();
      return res.status(404).json({ ok: false, mensaje: 'Sesión no encontrada' });
    }

    await conn.query('UPDATE sesiones_persistentes SET nombre_dispositivo = ? WHERE id = ?', [nombre, id]);

    if (sesion.dispositivo_hash) {
      await conn.query(
        `INSERT INTO dispositivos_reconocidos (usuario_id, dispositivo_hash, nombre_personalizado)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE nombre_personalizado = VALUES(nombre_personalizado)`,
        [sesion.usuario_id, sesion.dispositivo_hash, nombre]
      );
      await conn.query(
        'UPDATE sesiones_persistentes SET nombre_dispositivo = ? WHERE usuario_id = ? AND dispositivo_hash = ?',
        [nombre, sesion.usuario_id, sesion.dispositivo_hash]
      );
    }

    await conn.commit();
    notifyChanged();
    return res.json({ ok: true, mensaje: 'Nombre del dispositivo actualizado', nombre_dispositivo: nombre });
  } catch (e) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    console.error('Error al renombrar dispositivo:', e);
    return res.status(500).json({
      ok: false,
      mensaje: 'No se pudo guardar el nombre. Revisa la migración de dispositivos y el registro del servidor.',
    });
  } finally {
    if (conn) conn.release();
  }
}

module.exports = { listar, revocar, revocarTodas, renombrar };