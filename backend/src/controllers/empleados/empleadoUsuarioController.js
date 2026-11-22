
const pool = require('../../config/database');
const bcrypt = require('bcrypt');
const { registrarAuditoria } = require('../../services/auditoria/auditoriaService');

const idVal = (x) =>
  Number.isSafeInteger(Number(x)) && Number(x) > 0
    ? Number(x)
    : null;

const fail = (res, status, mensaje) =>
  res.status(status).json({ ok: false, mensaje });

// Consultar cuentas SAGA que todavía no tienen empleado.
async function disponibles(req, res) {
  try {
    const [usuarios] = await pool.query(`
      SELECT
        u.id,
        u.username,
        u.nombre_mostrar,
        u.estado
      FROM usuarios u
      WHERE u.empleado_id IS NULL
        AND NOT EXISTS (
          SELECT 1
          FROM usuario_roles ur
          JOIN roles r ON r.id = ur.rol_id
          WHERE ur.usuario_id = u.id
            AND r.codigo = 'SUPERADMIN'
        )
      ORDER BY u.username
    `);

    return res.json({ ok: true, usuarios });
  } catch (e) {
    console.error('Usuarios disponibles:', e);

    return fail(
      res,
      500,
      'No se pudieron consultar las cuentas disponibles'
    );
  }
}

// Consultar roles activos, excluyendo SUPERADMIN.
async function rolesDisponibles(req, res) {
  try {
    const [roles] = await pool.query(`
      SELECT id, nombre, codigo
      FROM roles
      WHERE activo = 1
        AND codigo <> 'SUPERADMIN'
      ORDER BY nombre
    `);

    return res.json({ ok: true, roles });
  } catch (e) {
    console.error('Roles disponibles:', e);

    return fail(
      res,
      500,
      'No se pudieron consultar los roles'
    );
  }
}

// Vincular una cuenta existente a un empleado.
async function vincular(req, res) {
  const empleadoId = idVal(req.params.id);
  const usuarioId = idVal(req.body?.usuario_id);

  if (!empleadoId || !usuarioId) {
    return fail(res, 400, 'Empleado o usuario inválido');
  }

  let conn;

  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[empleado]] = await conn.query(
      'SELECT id,estado FROM empleados WHERE id=? FOR UPDATE',
      [empleadoId]
    );

    if (!empleado) {
      await conn.rollback();
      return fail(res, 404, 'Empleado no encontrado');
    }

    if (empleado.estado !== 'ACTIVO') {
      await conn.rollback();

      return fail(
        res,
        409,
        'Solo se pueden vincular cuentas a empleados activos'
      );
    }

    const [[usuario]] = await conn.query(
      `SELECT id,empleado_id,username,estado
       FROM usuarios
       WHERE id=?
       FOR UPDATE`,
      [usuarioId]
    );

    if (!usuario) {
      await conn.rollback();
      return fail(res, 404, 'Usuario no encontrado');
    }

    if (usuario.empleado_id !== null) {
      await conn.rollback();

      return fail(
        res,
        409,
        'El usuario ya está vinculado a un empleado'
      );
    }

    const [[ocupado]] = await conn.query(
      'SELECT id FROM usuarios WHERE empleado_id=? LIMIT 1',
      [empleadoId]
    );

    if (ocupado) {
      await conn.rollback();

      return fail(
        res,
        409,
        'Este empleado ya tiene una cuenta'
      );
    }

    const [[admin]] = await conn.query(
      `SELECT ur.usuario_id
       FROM usuario_roles ur
       JOIN roles r ON r.id=ur.rol_id
       WHERE ur.usuario_id=?
         AND r.codigo='SUPERADMIN'
       LIMIT 1`,
      [usuarioId]
    );

    if (admin) {
      await conn.rollback();

      return fail(
        res,
        403,
        'No se puede vincular una cuenta SUPERADMIN'
      );
    }

    await conn.query(
      'UPDATE usuarios SET empleado_id=? WHERE id=?',
      [empleadoId, usuarioId]
    );

    // Registrar la vinculación en la misma transacción.
    await registrarAuditoria(
      conn,
      {
        accion: 'EMPLEADO_VINCULAR_USUARIO',
        modulo: 'EMPLEADOS',
        entidad: 'usuarios',
        entidad_id: usuarioId,
        descripcion: 'Cuenta SAGA vinculada a un empleado existente',
        datos_anteriores: {
          empleado_id: null,
          estado: usuario.estado
        },
        datos_nuevos: {
          empleado_id: empleadoId,
          username: usuario.username,
          estado: usuario.estado
        }
      },
      req
    );

    await conn.commit();

    return res.json({
      ok: true,
      mensaje: 'Cuenta vinculada correctamente'
    });
  } catch (e) {
    if (conn) await conn.rollback();

    console.error('Vincular cuenta:', e);

    return fail(
      res,
      e.code === 'ER_DUP_ENTRY' ? 409 : 500,
      e.code === 'ER_DUP_ENTRY'
        ? 'El empleado ya tiene una cuenta vinculada'
        : 'Error al vincular la cuenta'
    );
  } finally {
    if (conn) conn.release();
  }
}

// Crear una cuenta SAGA para un empleado existente.
async function crearYVincular(req, res) {
  const empleadoId = idVal(req.params.id);

  const username =
    typeof req.body?.username === 'string'
      ? req.body.username.trim()
      : '';

  const password = req.body?.password;
  const rolId = idVal(req.body?.rol_id);

  if (
    !empleadoId ||
    username.length < 4 ||
    username.length > 80 ||
    typeof password !== 'string' ||
    password.length < 8 ||
    !rolId
  ) {
    return fail(
      res,
      400,
      'Indica un usuario válido (4 a 80 caracteres), contraseña (mínimo 8) y rol'
    );
  }

  let conn;

  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[empleado]] = await conn.query(
      `SELECT
         id,
         nombres,
         apellido_paterno,
         apellido_materno,
         email,
         estado
       FROM empleados
       WHERE id=?
       FOR UPDATE`,
      [empleadoId]
    );

    if (!empleado) {
      await conn.rollback();

      return fail(res, 404, 'Empleado no encontrado');
    }

    if (empleado.estado !== 'ACTIVO') {
      await conn.rollback();

      return fail(
        res,
        409,
        'Solo se pueden crear cuentas para empleados activos'
      );
    }

    const [[ocupado]] = await conn.query(
      'SELECT id FROM usuarios WHERE empleado_id=? LIMIT 1',
      [empleadoId]
    );

    if (ocupado) {
      await conn.rollback();

      return fail(
        res,
        409,
        'Este empleado ya tiene una cuenta'
      );
    }

    const [[rol]] = await conn.query(
      `SELECT id
       FROM roles
       WHERE id=?
         AND activo=1
         AND codigo<>'SUPERADMIN'
       LIMIT 1`,
      [rolId]
    );

    if (!rol) {
      await conn.rollback();

      return fail(
        res,
        400,
        'Rol no permitido o inactivo'
      );
    }

    const [[duplicado]] = await conn.query(
      'SELECT id FROM usuarios WHERE username=? LIMIT 1',
      [username]
    );

    if (duplicado) {
      await conn.rollback();

      return fail(
        res,
        409,
        'El nombre de usuario ya existe'
      );
    }

    const nombre = [
      empleado.nombres,
      empleado.apellido_paterno,
      empleado.apellido_materno
    ].filter(Boolean).join(' ');

    // La contraseña se guarda como hash bcrypt.
    // No se incluye en los registros de auditoría.
    const hash = await bcrypt.hash(password, 12);

    const [r] = await conn.query(
      `INSERT INTO usuarios
       (
         empleado_id,
         username,
         password_hash,
         nombre_mostrar,
         email,
         estado,
         password_changed_at
       )
       VALUES (?, ?, ?, ?, ?, 'ACTIVO', NOW())`,
      [
        empleadoId,
        username,
        hash,
        nombre,
        empleado.email
      ]
    );

    await conn.query(
      `INSERT INTO usuario_roles
       (usuario_id,rol_id)
       VALUES (?,?)`,
      [r.insertId, rolId]
    );

    // Registrar la creación y vinculación de la cuenta.
    await registrarAuditoria(
      conn,
      {
        accion: 'EMPLEADO_CREAR_USUARIO',
        modulo: 'EMPLEADOS',
        entidad: 'usuarios',
        entidad_id: r.insertId,
        descripcion: 'Cuenta SAGA creada y vinculada a empleado existente',
        datos_nuevos: {
          usuario_id: r.insertId,
          empleado_id: empleadoId,
          username,
          nombre_mostrar: nombre,
          rol_id: rolId,
          estado: 'ACTIVO'
        }
      },
      req
    );

    await conn.commit();

    return res.status(201).json({
      ok: true,
      mensaje: 'Usuario creado y vinculado correctamente',
      usuario_id: r.insertId
    });
  } catch (e) {
    if (conn) await conn.rollback();

    console.error('Crear y vincular:', e);

    return fail(
      res,
      e.code === 'ER_DUP_ENTRY' ? 409 : 500,
      e.code === 'ER_DUP_ENTRY'
        ? 'Usuario o vínculo duplicado'
        : 'Error al crear y vincular usuario'
    );
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  disponibles,
  rolesDisponibles,
  vincular,
  crearYVincular
};
