"use strict";

const bcrypt = require("bcrypt");
const pool = require("../../config/database");
const { revoke } = require("../sesiones/sessionService");
const { registrarAuditoria } = require("../auditoria/auditoriaService");

const crearErrorHttp = (mensaje, status = 400) => {
  const err = new Error(mensaje);
  err.status = status;
  return err;
};

const usuarioEsSuperadmin = async (conexion, usuarioId) => {
  const [roles] = await conexion.query(
    `SELECT r.id
     FROM roles r
     INNER JOIN usuario_roles ur ON ur.rol_id = r.id
     WHERE ur.usuario_id = ?
       AND r.codigo = 'SUPERADMIN'
     LIMIT 1`,
    [usuarioId],
  );
  return roles.length > 0;
};

const obtenerRolActivoNoSuperadmin = async (conexion, rolId, mensajeSuperadmin) => {
  const [roles] = await conexion.query(
    `SELECT id, codigo, nombre
     FROM roles
     WHERE id = ?
       AND activo = 1
     LIMIT 1`,
    [rolId],
  );

  if (roles.length === 0) {
    throw crearErrorHttp("El rol seleccionado no existe o está inactivo", 400);
  }

  if (roles[0].codigo === "SUPERADMIN") {
    throw crearErrorHttp(mensajeSuperadmin, 403);
  }

  return roles[0];
};

const validarEmpleadoActivoParaCuenta = async (conexion, empleadoId, mensaje) => {
  if (empleadoId === null || empleadoId === undefined) return;
  const [[empleado]] = await conexion.query(
    "SELECT estado FROM empleados WHERE id = ?",
    [empleadoId],
  );
  if (!empleado || empleado.estado !== "ACTIVO") {
    throw crearErrorHttp(mensaje, 409);
  }
};

const listarUsuarios = async () => {
  const [usuarios] = await pool.query(`
    SELECT
      u.id,
      u.empleado_id,
      u.username,
      u.nombre_mostrar,
      u.email,
      u.estado,
      u.acceso_todas_zonas,
      u.ultimo_login_at,
      u.created_at,
      MIN(r.id) AS rol_id,
      e.folio,
      e.nombres,
      e.apellido_paterno,
      e.apellido_materno,
      e.telefono,
      GROUP_CONCAT(
        DISTINCT r.nombre
        ORDER BY r.nombre
        SEPARATOR ', '
      ) AS roles
    FROM usuarios u
    LEFT JOIN empleados e ON e.id = u.empleado_id
    LEFT JOIN usuario_roles ur ON ur.usuario_id = u.id
    LEFT JOIN roles r ON r.id = ur.rol_id AND r.activo = 1
    GROUP BY
      u.id,
      u.empleado_id,
      u.username,
      u.nombre_mostrar,
      u.email,
      u.estado,
      u.acceso_todas_zonas,
      u.ultimo_login_at,
      u.created_at,
      e.folio,
      e.nombres,
      e.apellido_paterno,
      e.apellido_materno,
      e.telefono
    ORDER BY u.created_at DESC
  `);

  return usuarios;
};

const listarRolesActivos = async () => {
  const [roles] = await pool.query(
    `SELECT
      id,
      codigo,
      nombre,
      descripcion
     FROM roles
     WHERE activo = 1
       AND codigo <> 'SUPERADMIN'
     ORDER BY nombre ASC`,
  );
  return roles;
};

const crearUsuario = async (datos, actorId, req) => {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [duplicados] = await conexion.query(
      "SELECT id FROM usuarios WHERE username = ? LIMIT 1",
      [datos.username],
    );
    if (duplicados.length > 0) {
      throw crearErrorHttp("El nombre de usuario ya está registrado", 409);
    }

    const rol = await obtenerRolActivoNoSuperadmin(
      conexion,
      datos.rol_id,
      "No está permitido crear otro Superadministrador",
    );

    const passwordHash = await bcrypt.hash(datos.password, 12);
    const [resultado] = await conexion.query(
      `INSERT INTO usuarios
        (username, password_hash, nombre_mostrar, email, estado, password_changed_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [datos.username, passwordHash, datos.nombre_mostrar, datos.email, datos.estado],
    );

    const usuarioId = resultado.insertId;
    await conexion.query(
      "INSERT INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)",
      [usuarioId, datos.rol_id],
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "CREAR_USUARIO",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se creó el usuario ${datos.username}`,
        datos_anteriores: null,
        datos_nuevos: {
          id: usuarioId,
          username: datos.username,
          nombre_mostrar: datos.nombre_mostrar,
          email: datos.email,
          estado: datos.estado,
          rol_id: datos.rol_id,
          rol: rol.nombre,
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();

    return {
      id: usuarioId,
      username: datos.username,
      nombre_mostrar: datos.nombre_mostrar,
      email: datos.email,
      estado: datos.estado,
      rol,
    };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

const editarUsuario = async (usuarioId, datos, actorId, req) => {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [[usuarioActual]] = await conexion.query(
      `SELECT id, empleado_id, username, nombre_mostrar, email, estado
       FROM usuarios
       WHERE id = ?
       LIMIT 1 FOR UPDATE`,
      [usuarioId],
    );
    if (!usuarioActual) {
      throw crearErrorHttp("Usuario no encontrado", 404);
    }

    if (await usuarioEsSuperadmin(conexion, usuarioId)) {
      throw crearErrorHttp(
        "El Superadministrador no puede modificarse desde la administración de usuarios",
        403,
      );
    }

    const [rolesAnteriores] = await conexion.query(
      `SELECT r.id, r.nombre
       FROM usuario_roles ur
       INNER JOIN roles r ON r.id = ur.rol_id
       WHERE ur.usuario_id = ?`,
      [usuarioId],
    );

    const [duplicados] = await conexion.query(
      "SELECT id FROM usuarios WHERE username = ? AND id <> ? LIMIT 1",
      [datos.username, usuarioId],
    );
    if (duplicados.length > 0) {
      throw crearErrorHttp("El nombre de usuario ya está registrado", 409);
    }

    const rol = await obtenerRolActivoNoSuperadmin(
      conexion,
      datos.rol_id,
      "No está permitido asignar el rol Superadministrador",
    );

    if (datos.estado === "ACTIVO") {
      await validarEmpleadoActivoParaCuenta(
        conexion,
        usuarioActual.empleado_id,
        "Activa primero al empleado antes de habilitar su cuenta",
      );
    }

    const sesionesRevocadas =
      datos.estado !== "ACTIVO"
        ? await revoke(conexion, usuarioId, actorId, "Cuenta desactivada desde Usuarios")
        : [];

    await conexion.query(
      `UPDATE usuarios
       SET username = ?, nombre_mostrar = ?, email = ?, estado = ?
       WHERE id = ?`,
      [datos.username, datos.nombre_mostrar, datos.email, datos.estado, usuarioId],
    );

    await conexion.query("DELETE FROM usuario_roles WHERE usuario_id = ?", [usuarioId]);
    await conexion.query(
      "INSERT INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)",
      [usuarioId, datos.rol_id],
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "EDITAR_USUARIO",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se actualizaron los datos del usuario ${datos.username}`,
        datos_anteriores: {
          username: usuarioActual.username,
          nombre_mostrar: usuarioActual.nombre_mostrar,
          email: usuarioActual.email,
          estado: usuarioActual.estado,
          roles: rolesAnteriores.map((r) => r.nombre),
        },
        datos_nuevos: {
          username: datos.username,
          nombre_mostrar: datos.nombre_mostrar,
          email: datos.email,
          estado: datos.estado,
          roles: [rol.nombre],
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();

    return {
      usuario: {
        id: usuarioId,
        username: datos.username,
        nombre_mostrar: datos.nombre_mostrar,
        email: datos.email,
        estado: datos.estado,
        rol,
      },
      sesionesRevocadas,
      debeNotificarPermisos: datos.estado === "ACTIVO",
    };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

const restablecerPassword = async (usuarioId, password, actorId, req) => {
  const hash = await bcrypt.hash(password, 12);
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [[usuario]] = await conexion.query(
      "SELECT id FROM usuarios WHERE id = ? FOR UPDATE",
      [usuarioId],
    );
    if (!usuario) {
      throw crearErrorHttp("Usuario no encontrado", 404);
    }

    if (await usuarioEsSuperadmin(conexion, usuarioId)) {
      throw crearErrorHttp(
        "No se puede restablecer la contraseña de SUPERADMIN desde este módulo",
        403,
      );
    }

    await conexion.query(
      `UPDATE usuarios
       SET password_hash = ?, password_changed_at = NOW(), intentos_fallidos = 0
       WHERE id = ?`,
      [hash, usuarioId],
    );

    const sesionesRevocadas = await revoke(
      conexion,
      usuarioId,
      actorId,
      "Contraseña restablecida",
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "RESTABLECER_PASSWORD_USUARIO",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: "Un administrador restableció la contraseña del usuario",
        datos_anteriores: null,
        datos_nuevos: {
          password_restablecida: true,
          sesiones_revocadas: true,
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();
    return { sesionesRevocadas };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

const cambiarEstadoUsuario = async (usuarioId, estado, actorId, req) => {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [[usuario]] = await conexion.query(
      `SELECT id, username, empleado_id, estado
       FROM usuarios
       WHERE id = ?
       FOR UPDATE`,
      [usuarioId],
    );
    if (!usuario) {
      throw crearErrorHttp("Usuario no encontrado", 404);
    }

    if (await usuarioEsSuperadmin(conexion, usuarioId)) {
      throw crearErrorHttp("No se puede modificar el estado de SUPERADMIN", 403);
    }

    if (estado === "ACTIVO") {
      await validarEmpleadoActivoParaCuenta(
        conexion,
        usuario.empleado_id,
        "El empleado está inactivo o de baja. Actívalo antes de reactivar la cuenta",
      );
    }

    await conexion.query("UPDATE usuarios SET estado = ? WHERE id = ?", [
      estado,
      usuarioId,
    ]);

    const sesionesRevocadas =
      estado === "INACTIVO"
        ? await revoke(conexion, usuarioId, actorId, "Cuenta desactivada")
        : [];

    if (usuario.estado !== estado) {
      await registrarAuditoria(
        conexion,
        {
          accion: "CAMBIAR_ESTADO_USUARIO",
          modulo: "USUARIOS",
          entidad: "usuarios",
          entidad_id: usuarioId,
          descripcion: `Estado de ${usuario.username}: ${usuario.estado} → ${estado}`,
          datos_anteriores: { estado: usuario.estado },
          datos_nuevos: { estado },
          resultado: "EXITOSO",
        },
        req,
      );
    }

    await conexion.commit();
    return { usuario: { id: usuarioId, estado }, sesionesRevocadas };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

const obtenerPerfilPorId = async (usuarioId) => {
  const [usuarios] = await pool.query(
    `SELECT
      u.id,
      u.empleado_id,
      u.username,
      u.nombre_mostrar,
      u.email,
      u.estado,
      u.acceso_todas_zonas,
      u.ultimo_login_at,
      u.created_at,
      e.folio,
      e.nombres,
      e.apellido_paterno,
      e.apellido_materno,
      e.telefono,
      GROUP_CONCAT(
        DISTINCT r.nombre
        ORDER BY r.nombre
        SEPARATOR ', '
      ) AS roles
     FROM usuarios u
     LEFT JOIN empleados e ON e.id = u.empleado_id
     LEFT JOIN usuario_roles ur ON ur.usuario_id = u.id
     LEFT JOIN roles r ON r.id = ur.rol_id AND r.activo = 1
     WHERE u.id = ?
     GROUP BY
      u.id,
      u.empleado_id,
      u.username,
      u.nombre_mostrar,
      u.email,
      u.estado,
      u.acceso_todas_zonas,
      u.ultimo_login_at,
      u.created_at,
      e.folio,
      e.nombres,
      e.apellido_paterno,
      e.apellido_materno,
      e.telefono
     LIMIT 1`,
    [usuarioId],
  );

  if (usuarios.length === 0) {
    throw crearErrorHttp("Usuario no encontrado", 404);
  }

  return usuarios[0];
};

const cambiarMiPassword = async (usuarioId, passwordActual, passwordNueva, req) => {
  const [[usuario]] = await pool.query(
    "SELECT id, password_hash, estado FROM usuarios WHERE id = ? LIMIT 1",
    [usuarioId],
  );

  if (!usuario) {
    throw crearErrorHttp("Usuario no encontrado", 404);
  }

  if (usuario.estado !== "ACTIVO") {
    throw crearErrorHttp("La cuenta no está activa", 403);
  }

  const passwordCorrecta = await bcrypt.compare(passwordActual, usuario.password_hash);
  if (!passwordCorrecta) {
    throw crearErrorHttp("La contraseña actual es incorrecta", 400);
  }

  const passwordHash = await bcrypt.hash(passwordNueva, 12);
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    await conexion.query(
      `UPDATE usuarios
       SET password_hash = ?, password_changed_at = NOW(), intentos_fallidos = 0
       WHERE id = ?`,
      [passwordHash, usuarioId],
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "CAMBIAR_MI_PASSWORD",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: "El usuario cambió su propia contraseña desde Mi Perfil",
        datos_anteriores: null,
        datos_nuevos: {
          password_actualizada: true,
          metodo: "CONTRASEÑA_ACTUAL_VERIFICADA",
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

module.exports = {
  listarUsuarios,
  listarRolesActivos,
  crearUsuario,
  editarUsuario,
  restablecerPassword,
  cambiarEstadoUsuario,
  obtenerPerfilPorId,
  cambiarMiPassword,
};