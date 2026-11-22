
const pool = require('../../config/database');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcrypt');
const { notify, revoke } = require('../../services/sesiones/sessionService');
const { registrarAuditoria } = require('../../services/auditoria/auditoriaService');

const clean = (v) => typeof v === 'string' ? v.trim() : '';

const validId = (v) =>
  Number.isSafeInteger(Number(v)) && Number(v) > 0
    ? Number(v)
    : null;

const validDate = (v) =>
  !v || /^\d{4}-\d{2}-\d{2}$/.test(v);

const estados = ['ACTIVO', 'INACTIVO', 'BAJA'];

function validar(body) {
  const nombres = clean(body.nombres);
  const apellido_paterno = clean(body.apellido_paterno);
  const apellido_materno = clean(body.apellido_materno);
  const telefono = clean(body.telefono);
  const email = clean(body.email);
  const observaciones = clean(body.observaciones);
  const fecha_ingreso = clean(body.fecha_ingreso);

  const puesto_id = body.puesto_id
    ? validId(body.puesto_id)
    : null;

  if (!nombres || nombres.length > 120)
    return { error: 'El nombre es obligatorio (máximo 120 caracteres)' };

  const nombreValido = /^[\p{L}][\p{L}\p{M} .'-]*$/u;

  if (nombres.length < 2 || !nombreValido.test(nombres))
    return {
      error: 'Los nombres deben tener al menos 2 letras y no incluir números'
    };

  if (
    (apellido_paterno && !nombreValido.test(apellido_paterno)) ||
    (apellido_materno && !nombreValido.test(apellido_materno))
  )
    return {
      error: 'Los apellidos solo pueden contener letras y separadores válidos'
    };

  if (telefono && !/^\d{10}$/.test(telefono))
    return { error: 'El teléfono debe tener 10 dígitos numéricos' };

  if (
    apellido_paterno.length > 100 ||
    apellido_materno.length > 100 ||
    telefono.length > 30 ||
    email.length > 150
  )
    return { error: 'Uno de los campos supera la longitud permitida' };

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { error: 'Correo electrónico inválido' };

  if (body.puesto_id && !puesto_id)
    return { error: 'Puesto inválido' };

  if (!validDate(fecha_ingreso))
    return { error: 'Fecha de ingreso inválida' };

  if (fecha_ingreso) {
    const fecha = new Date(`${fecha_ingreso}T12:00:00Z`);

    if (
      Number.isNaN(fecha.getTime()) ||
      fecha.toISOString().slice(0, 10) !== fecha_ingreso
    )
      return { error: 'Fecha de ingreso inválida' };
  }

  if (!Array.isArray(body.zonas))
    return { error: 'Las zonas deben enviarse como lista' };

  const zonas = body.zonas.map(validId);

  if (
    zonas.some((v) => !v) ||
    new Set(zonas).size !== zonas.length
  )
    return { error: 'Zonas inválidas o repetidas' };

  const zona_principal = body.zona_principal
    ? validId(body.zona_principal)
    : null;

  if (zona_principal && !zonas.includes(zona_principal))
    return { error: 'La zona principal debe estar asignada' };

  return {
    nombres,
    apellido_paterno: apellido_paterno || null,
    apellido_materno: apellido_materno || null,
    telefono: telefono || null,
    email: email || null,
    observaciones: observaciones || null,
    fecha_ingreso: fecha_ingreso || null,
    puesto_id,
    zonas,
    zona_principal
  };
}

async function validarCatalogos(conn, v) {
  if (v.puesto_id) {
    const [[p]] = await conn.query(
      'SELECT id FROM puestos WHERE id=? AND activo=1',
      [v.puesto_id]
    );

    if (!p) return 'El puesto no está activo';
  }

  if (v.zonas.length) {
    const [rows] = await conn.query(
      "SELECT id FROM zonas WHERE id IN (?) AND estado='ACTIVA'",
      [v.zonas]
    );

    if (rows.length !== v.zonas.length)
      return 'Una zona no existe o está inactiva';
  }

  return null;
}

async function guardarZonas(conn, id, v) {
  await conn.query(
    'DELETE FROM empleados_zonas WHERE empleado_id=?',
    [id]
  );

  for (const zona of v.zonas) {
    await conn.query(
      `INSERT INTO empleados_zonas
       (empleado_id, zona_id, es_principal, activo)
       VALUES (?, ?, ?, 1)`,
      [id, zona, zona === v.zona_principal ? 1 : 0]
    );
  }
}

async function listarEmpleados(req, res) {
  try {
    const [empleados] = await pool.query(`
      SELECT
        e.*,
        p.nombre AS puesto_nombre,
        u.id AS usuario_id,
        u.username,
        u.nombre_mostrar AS usuario_nombre,
        u.estado AS usuario_estado
      FROM empleados e
      LEFT JOIN puestos p ON p.id = e.puesto_id
      LEFT JOIN usuarios u ON u.empleado_id = e.id
      ORDER BY e.created_at DESC, e.id DESC
    `);

    const [asignaciones] = await pool.query(`
      SELECT
        ez.empleado_id,
        ez.zona_id,
        ez.es_principal,
        z.nombre AS zona_nombre
      FROM empleados_zonas ez
      JOIN zonas z ON z.id = ez.zona_id
      WHERE ez.activo = 1
    `);

    const map = new Map();

    for (const a of asignaciones) {
      if (!map.has(a.empleado_id))
        map.set(a.empleado_id, []);

      map.get(a.empleado_id).push(a);
    }

    return res.json({
      ok: true,
      empleados: empleados.map((e) => ({
        ...e,
        zonas: map.get(e.id) || []
      }))
    });
  } catch (err) {
    console.error('Listar empleados:', err);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al consultar empleados'
    });
  }
}

async function catalogos(req, res) {
  try {
    const [puestos] = await pool.query(
      'SELECT id,nombre FROM puestos WHERE activo=1 ORDER BY nombre'
    );

    const [zonas] = await pool.query(
      "SELECT id,codigo,nombre FROM zonas WHERE estado='ACTIVA' ORDER BY nombre"
    );

    return res.json({ ok: true, puestos, zonas });
  } catch (err) {
    console.error('Catálogos empleados:', err);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al consultar catálogos'
    });
  }
}

async function crearEmpleado(req, res) {
  const v = validar(req.body || {});

  if (v.error)
    return res.status(400).json({
      ok: false,
      mensaje: v.error
    });

  const cuenta = req.body?.cuenta || { tipo: 'ninguna' };

  if (!['ninguna', 'crear', 'existente'].includes(cuenta.tipo))
    return res.status(400).json({
      ok: false,
      mensaje: 'Tipo de cuenta no válido'
    });

  const username = clean(cuenta.username);
  const rolId = validId(cuenta.rol_id);
  const usuarioId = validId(cuenta.usuario_id);

  if (
    cuenta.tipo === 'crear' &&
    (
      username.length < 4 ||
      username.length > 80 ||
      typeof cuenta.password !== 'string' ||
      cuenta.password.length < 8 ||
      !rolId
    )
  )
    return res.status(400).json({
      ok: false,
      mensaje: 'Usuario, contraseña o rol inválidos'
    });

  if (cuenta.tipo === 'existente' && !usuarioId)
    return res.status(400).json({
      ok: false,
      mensaje: 'Selecciona un usuario existente'
    });

  let conn;

  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const err = await validarCatalogos(conn, v);

    if (err) {
      await conn.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: err
      });
    }

    const folio =
      `EMP_${randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`;

    const [r] = await conn.query(
      `INSERT INTO empleados
       (
         folio, puesto_id, nombres, apellido_paterno,
         apellido_materno, telefono, email, fecha_ingreso,
         estado, observaciones
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVO', ?)`,
      [
        folio,
        v.puesto_id,
        v.nombres,
        v.apellido_paterno,
        v.apellido_materno,
        v.telefono,
        v.email,
        v.fecha_ingreso,
        v.observaciones
      ]
    );

    await guardarZonas(conn, r.insertId, v);

    let cuentaAuditada = null;

    if (cuenta.tipo === 'crear') {
      const [[rol]] = await conn.query(
        `SELECT id FROM roles
         WHERE id=? AND activo=1 AND codigo<>'SUPERADMIN'
         LIMIT 1`,
        [rolId]
      );

      if (!rol) {
        await conn.rollback();

        return res.status(400).json({
          ok: false,
          mensaje: 'Rol inactivo o no permitido'
        });
      }

      const [[existe]] = await conn.query(
        'SELECT id FROM usuarios WHERE username=? LIMIT 1',
        [username]
      );

      if (existe) {
        await conn.rollback();

        return res.status(409).json({
          ok: false,
          mensaje: 'El usuario ya existe'
        });
      }

      const hash = await bcrypt.hash(cuenta.password, 12);

      const nombre = [
        v.nombres,
        v.apellido_paterno,
        v.apellido_materno
      ].filter(Boolean).join(' ');

      const [u] = await conn.query(
        `INSERT INTO usuarios
         (
           empleado_id, username, password_hash,
           nombre_mostrar, email, estado, password_changed_at
         )
         VALUES (?, ?, ?, ?, ?, 'ACTIVO', NOW())`,
        [r.insertId, username, hash, nombre, v.email]
      );

      await conn.query(
        'INSERT INTO usuario_roles (usuario_id,rol_id) VALUES (?,?)',
        [u.insertId, rolId]
      );

      cuentaAuditada = {
        tipo: 'crear',
        usuario_id: u.insertId,
        username,
        rol_id: rolId,
        estado: 'ACTIVO'
      };
    } else if (cuenta.tipo === 'existente') {
      const [[u]] = await conn.query(
        `SELECT id,empleado_id,estado
         FROM usuarios WHERE id=? FOR UPDATE`,
        [usuarioId]
      );

      if (!u || u.empleado_id !== null) {
        await conn.rollback();

        return res.status(409).json({
          ok: false,
          mensaje: 'Usuario inexistente o ya vinculado'
        });
      }

      const [[admin]] = await conn.query(
        `SELECT ur.usuario_id
         FROM usuario_roles ur
         JOIN roles r ON r.id=ur.rol_id
         WHERE ur.usuario_id=? AND r.codigo='SUPERADMIN'
         LIMIT 1`,
        [usuarioId]
      );

      if (admin) {
        await conn.rollback();

        return res.status(403).json({
          ok: false,
          mensaje: 'No se puede vincular SUPERADMIN'
        });
      }

      await conn.query(
        'UPDATE usuarios SET empleado_id=? WHERE id=?',
        [r.insertId, usuarioId]
      );

      cuentaAuditada = {
        tipo: 'existente',
        usuario_id: usuarioId,
        estado: u.estado
      };
    }

    await registrarAuditoria(
      conn,
      {
        accion: 'EMPLEADO_CREAR',
        modulo: 'EMPLEADOS',
        entidad: 'empleados',
        entidad_id: r.insertId,
        descripcion: 'Empleado registrado',
        datos_nuevos: {
          ...v,
          folio,
          estado: 'ACTIVO'
        }
      },
      req
    );

    if (cuentaAuditada) {
      await registrarAuditoria(
        conn,
        {
          accion: cuentaAuditada.tipo === 'crear'
            ? 'EMPLEADO_CREAR_USUARIO'
            : 'EMPLEADO_VINCULAR_USUARIO',
          modulo: 'EMPLEADOS',
          entidad: 'usuarios',
          entidad_id: cuentaAuditada.usuario_id,
          descripcion: cuentaAuditada.tipo === 'crear'
            ? 'Cuenta SAGA creada al registrar empleado'
            : 'Cuenta SAGA existente vinculada al empleado',
          datos_nuevos: {
            empleado_id: r.insertId,
            ...cuentaAuditada
          }
        },
        req
      );
    }

    await conn.commit();

    return res.status(201).json({
      ok: true,
      mensaje: cuenta.tipo === 'ninguna'
        ? 'Empleado registrado correctamente'
        : 'Empleado y cuenta registrados correctamente',
      id: r.insertId,
      folio
    });
  } catch (err) {
    if (conn) await conn.rollback();

    console.error('Crear empleado:', err);

    return res.status(err.code === 'ER_DUP_ENTRY' ? 409 : 500).json({
      ok: false,
      mensaje: err.code === 'ER_DUP_ENTRY'
        ? 'Cuenta o vínculo duplicado'
        : 'Error al crear empleado'
    });
  } finally {
    if (conn) conn.release();
  }
}


async function editarEmpleado(req, res) {
  const id = validId(req.params.id);

  if (!id)
    return res.status(400).json({
      ok: false,
      mensaje: 'ID inválido'
    });

  const v = validar(req.body || {});

  if (v.error)
    return res.status(400).json({
      ok: false,
      mensaje: v.error
    });

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[e]] = await conn.query(
      'SELECT * FROM empleados WHERE id=? FOR UPDATE',
      [id]
    );

    if (!e) {
      await conn.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: 'Empleado no encontrado'
      });
    }

    const [zonasPrevias] = await conn.query(
      `SELECT zona_id,es_principal
       FROM empleados_zonas
       WHERE empleado_id=? AND activo=1
       ORDER BY zona_id`,
      [id]
    );

    const err = await validarCatalogos(conn, v);

    if (err) {
      await conn.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: err
      });
    }

    await conn.query(
      `UPDATE empleados SET
         puesto_id=?,
         nombres=?,
         apellido_paterno=?,
         apellido_materno=?,
         telefono=?,
         email=?,
         fecha_ingreso=?,
         observaciones=?
       WHERE id=?`,
      [
        v.puesto_id,
        v.nombres,
        v.apellido_paterno,
        v.apellido_materno,
        v.telefono,
        v.email,
        v.fecha_ingreso,
        v.observaciones,
        id
      ]
    );

    await guardarZonas(conn, id, v);

    await registrarAuditoria(
      conn,
      {
        accion: 'EMPLEADO_EDITAR',
        modulo: 'EMPLEADOS',
        entidad: 'empleados',
        entidad_id: id,
        descripcion: 'Datos del empleado actualizados',
        datos_anteriores: {
          puesto_id: e.puesto_id,
          nombres: e.nombres,
          apellido_paterno: e.apellido_paterno,
          apellido_materno: e.apellido_materno,
          telefono: e.telefono,
          email: e.email,
          fecha_ingreso: e.fecha_ingreso,
          observaciones: e.observaciones,
          zonas: zonasPrevias
        },
        datos_nuevos: v
      },
      req
    );

    await conn.commit();

    return res.json({
      ok: true,
      mensaje: 'Empleado actualizado correctamente'
    });
  } catch (err) {
    await conn.rollback();
    console.error('Editar empleado:', err);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al editar empleado'
    });
  } finally {
    conn.release();
  }
}

async function cambiarEstadoEmpleado(req, res) {
  const id = validId(req.params.id);
  const estado = clean(req.body?.estado).toUpperCase();

  if (!id || !estados.includes(estado))
    return res.status(400).json({
      ok: false,
      mensaje: 'Estado inválido'
    });

  let conn;
  let ids = [];

  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [[e]] = await conn.query(
      'SELECT id,estado FROM empleados WHERE id=? FOR UPDATE',
      [id]
    );

    if (!e) {
      await conn.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: 'Empleado no encontrado'
      });
    }

    const [[u]] = await conn.query(
      'SELECT id,estado FROM usuarios WHERE empleado_id=? FOR UPDATE',
      [id]
    );

    if (u && estado !== 'ACTIVO') {
      const [[p]] = await conn.query(
        `SELECT EXISTS(
          SELECT 1
          FROM usuario_roles ur
          JOIN roles r ON r.id=ur.rol_id
          WHERE ur.usuario_id=?
            AND r.codigo='SUPERADMIN'
        ) AS protegido`,
        [u.id]
      );

      if (p.protegido) {
        await conn.rollback();

        return res.status(403).json({
          ok: false,
          mensaje: 'No puedes inactivar al empleado de SUPERADMIN desde este módulo'
        });
      }

      await conn.query(
        "UPDATE usuarios SET estado='INACTIVO' WHERE id=?",
        [u.id]
      );

      // Los permisos especiales permanentes no se restauran.
      // Los temporales conservan su vencimiento original.
      await conn.query(
        `UPDATE usuario_permisos
         SET
           revocado_at=NOW(),
           revocado_por=?,
           motivo_revocacion='Revocación por desactivación o baja del empleado'
         WHERE usuario_id=?
           AND revocado_at IS NULL
           AND fecha_fin IS NULL`,
        [req.usuario?.id || null, u.id]
      );

      ids = await revoke(
        conn,
        u.id,
        req.usuario?.id || null,
        'Empleado inactivo o dado de baja'
      );
    }

    await conn.query(
      'UPDATE empleados SET estado=? WHERE id=?',
      [estado, id]
    );

    await registrarAuditoria(
      conn,
      {
        accion: 'EMPLEADO_CAMBIAR_ESTADO',
        modulo: 'EMPLEADOS',
        entidad: 'empleados',
        entidad_id: id,
        descripcion: 'Cambio de estado laboral',
        datos_anteriores: {
          estado: e.estado,
          usuario_estado: u?.estado ?? null
        },
        datos_nuevos: {
          estado,
          usuario_estado: u && estado !== 'ACTIVO'
            ? 'INACTIVO'
            : u?.estado ?? null,
          usuario_id: u?.id ?? null,
          sesiones_revocadas: ids.length
        }
      },
      req
    );

    await conn.commit();

    if (ids.length) {
      notify(ids, 'Tu cuenta fue desactivada');
    }

    return res.json({
      ok: true,
      mensaje: estado === 'ACTIVO'
        ? 'Empleado reactivado; su cuenta SAGA requiere activación manual'
        : `Empleado ${estado.toLowerCase()}; acceso SAGA revocado`
    });
  } catch (err) {
    if (conn) await conn.rollback();

    console.error('Estado empleado:', err);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al cambiar estado'
    });
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  listarEmpleados,
  catalogos,
  crearEmpleado,
  editarEmpleado,
  cambiarEstadoEmpleado
};
