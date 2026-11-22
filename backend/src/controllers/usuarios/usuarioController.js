const pool = require("../../config/database");
const bcrypt = require("bcrypt");
const {
  notify,
  notifyPermissions,
  revoke,
} = require("../../services/sesiones/sessionService");
const { registrarAuditoria } = require("../../services/auditoria/auditoriaService");
// ==========================================
// FUNCIÓN AUXILIAR:
// VERIFICAR SI UN USUARIO ES SUPERADMIN
// ==========================================
const usuarioEsSuperadmin = async (conexion, usuarioId) => {
  const [roles] = await conexion.query(
    `SELECT r.id
         FROM roles r
         INNER JOIN usuario_roles ur
            ON ur.rol_id = r.id
         WHERE ur.usuario_id = ?
           AND r.codigo = 'SUPERADMIN'
         LIMIT 1`,
    [usuarioId],
  );

  return roles.length > 0;
};

// ==========================================
// LISTAR USUARIOS
// ==========================================
const listarUsuarios = async (req, res) => {
  try {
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
            LEFT JOIN empleados e
                ON e.id = u.empleado_id
            LEFT JOIN usuario_roles ur
                ON ur.usuario_id = u.id
            LEFT JOIN roles r
                ON r.id = ur.rol_id
                AND r.activo = 1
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

    return res.status(200).json({
      ok: true,
      total: usuarios.length,
      usuarios,
    });
  } catch (error) {
    console.error("Error al listar usuarios:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener los usuarios",
    });
  }
};

// ==========================================
// LISTAR ROLES ACTIVOS
// SUPERADMIN NO SE MUESTRA EN EL SELECTOR
// ==========================================
const listarRoles = async (req, res) => {
  try {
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

    return res.status(200).json({
      ok: true,
      roles,
    });
  } catch (error) {
    console.error("Error al obtener roles:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener los roles",
    });
  }
};

// ==========================================
// CREAR USUARIO
// ==========================================
const crearUsuario = async (req, res) => {
  let conexion;

  try {
    const {
      username,
      password,
      nombre_mostrar,
      email,
      rol_id,
      estado = "ACTIVO",
    } = req.body;

    if (!username || !password || !nombre_mostrar || !rol_id) {
      return res.status(400).json({
        ok: false,
        mensaje: "Usuario, nombre, contraseña y rol son obligatorios",
      });
    }

    const usernameLimpio = username.trim();
    const nombreLimpio = nombre_mostrar.trim();
    const emailLimpio = email?.trim() || null;

    if (usernameLimpio.length < 4) {
      return res.status(400).json({
        ok: false,
        mensaje: "El nombre de usuario debe tener al menos 4 caracteres",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        ok: false,
        mensaje: "La contraseña debe tener al menos 8 caracteres",
      });
    }

    const estadosPermitidos = ["ACTIVO", "INACTIVO", "BLOQUEADO"];

    if (!estadosPermitidos.includes(estado)) {
      return res.status(400).json({
        ok: false,
        mensaje: "El estado seleccionado no es válido",
      });
    }

    conexion = await pool.getConnection();
    await conexion.beginTransaction();

    const [usuarioExistente] = await conexion.query(
      `SELECT id
                 FROM usuarios
                 WHERE username = ?
                 LIMIT 1`,
      [usernameLimpio],
    );

    if (usuarioExistente.length > 0) {
      await conexion.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: "El nombre de usuario ya está registrado",
      });
    }

    const [roles] = await conexion.query(
      `SELECT
                    id,
                    codigo,
                    nombre
                 FROM roles
                 WHERE id = ?
                   AND activo = 1
                 LIMIT 1`,
      [rol_id],
    );

    if (roles.length === 0) {
      await conexion.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: "El rol seleccionado no existe o está inactivo",
      });
    }

    if (roles[0].codigo === "SUPERADMIN") {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje: "No está permitido crear otro Superadministrador",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [resultado] = await conexion.query(
      `INSERT INTO usuarios
                (
                    username,
                    password_hash,
                    nombre_mostrar,
                    email,
                    estado,
                    password_changed_at
                )
                VALUES (?, ?, ?, ?, ?, NOW())`,
      [usernameLimpio, passwordHash, nombreLimpio, emailLimpio, estado],
    );

    const usuarioId = resultado.insertId;

    await conexion.query(
      `INSERT INTO usuario_roles
            (
                usuario_id,
                rol_id
            )
            VALUES (?, ?)`,
      [usuarioId, rol_id],
    );
    await registrarAuditoria(
      conexion,
      {
        accion: "CREAR_USUARIO",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se creó el usuario ${usernameLimpio}`,
        datos_anteriores: null,
        datos_nuevos: {
          id: usuarioId,
          username: usernameLimpio,
          nombre_mostrar: nombreLimpio,
          email: emailLimpio,
          estado,
          rol_id: Number(rol_id),
          rol: roles[0].nombre,
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();

    return res.status(201).json({
      ok: true,
      mensaje: "Usuario creado correctamente",
      usuario: {
        id: usuarioId,
        username: usernameLimpio,
        nombre_mostrar: nombreLimpio,
        email: emailLimpio,
        estado,
        rol: roles[0],
      },
    });
  } catch (error) {
    if (conexion) {
      await conexion.rollback();
    }

    console.error("Error al crear usuario:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al crear el usuario",
    });
  } finally {
    if (conexion) {
      conexion.release();
    }
  }
};

// ==========================================
// EDITAR USUARIO
// ==========================================
const editarUsuario = async (req, res) => {
  let conexion;

  try {
    const usuarioId = Number(req.params.id);

    const { username, nombre_mostrar, email, rol_id, estado } = req.body;

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: "ID de usuario no válido",
      });
    }

    if (!username || !nombre_mostrar || !rol_id || !estado) {
      return res.status(400).json({
        ok: false,
        mensaje: "Usuario, nombre, rol y estado son obligatorios",
      });
    }

    const usernameLimpio = username.trim();
    const nombreLimpio = nombre_mostrar.trim();
    const emailLimpio = email?.trim() || null;

    if (usernameLimpio.length < 4) {
      return res.status(400).json({
        ok: false,
        mensaje: "El nombre de usuario debe tener al menos 4 caracteres",
      });
    }

    const estadosPermitidos = ["ACTIVO", "INACTIVO", "BLOQUEADO"];

    if (!estadosPermitidos.includes(estado)) {
      return res.status(400).json({
        ok: false,
        mensaje: "El estado seleccionado no es válido",
      });
    }

    conexion = await pool.getConnection();
    await conexion.beginTransaction();

    const [usuarios] = await conexion.query(
      `SELECT
            id,
            empleado_id,
            username,
            nombre_mostrar,
            email,
            estado
         FROM usuarios
         WHERE id = ?
         LIMIT 1 FOR UPDATE`,
      [usuarioId],
    );
    const [rolesAnteriores] = await conexion.query(
      `SELECT
        r.id,
        r.nombre
     FROM usuario_roles ur
     INNER JOIN roles r ON r.id = ur.rol_id
     WHERE ur.usuario_id = ?`,
      [usuarioId],
    );

    if (usuarios.length === 0) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "Usuario no encontrado",
      });
    }

    const esSuperadmin = await usuarioEsSuperadmin(conexion, usuarioId);

    if (esSuperadmin) {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje:
          "El Superadministrador no puede modificarse desde la administración de usuarios",
      });
    }

    const [usuarioDuplicado] = await conexion.query(
      `SELECT id
                 FROM usuarios
                 WHERE username = ?
                   AND id <> ?
                 LIMIT 1`,
      [usernameLimpio, usuarioId],
    );

    if (usuarioDuplicado.length > 0) {
      await conexion.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: "El nombre de usuario ya está registrado",
      });
    }

    const [roles] = await conexion.query(
      `SELECT
                    id,
                    codigo,
                    nombre
                 FROM roles
                 WHERE id = ?
                   AND activo = 1
                 LIMIT 1`,
      [rol_id],
    );

    if (roles.length === 0) {
      await conexion.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: "El rol seleccionado no existe o está inactivo",
      });
    }

    if (roles[0].codigo === "SUPERADMIN") {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje: "No está permitido asignar el rol Superadministrador",
      });
    }

    // No permitir activar una cuenta cuyo empleado esté inactivo o de baja.
    if (estado === "ACTIVO" && usuarios[0].empleado_id !== null) {
      const [[empleado]] = await conexion.query(
        "SELECT estado FROM empleados WHERE id=?",
        [usuarios[0].empleado_id],
      );
      if (!empleado || empleado.estado !== "ACTIVO") {
        await conexion.rollback();
        return res.status(409).json({
          ok: false,
          mensaje: "Activa primero al empleado antes de habilitar su cuenta",
        });
      }
    }
    let sesionesRevocadas = [];
    if (estado !== "ACTIVO") {
      sesionesRevocadas = await revoke(
        conexion,
        usuarioId,
        req.usuario?.id || null,
        "Cuenta desactivada desde Usuarios",
      );
    }

    await conexion.query(
      `UPDATE usuarios
             SET
                username = ?,
                nombre_mostrar = ?,
                email = ?,
                estado = ?
             WHERE id = ?`,
      [usernameLimpio, nombreLimpio, emailLimpio, estado, usuarioId],
    );

    await conexion.query(
      `DELETE FROM usuario_roles
             WHERE usuario_id = ?`,
      [usuarioId],
    );

    await conexion.query(
      `INSERT INTO usuario_roles
            (
                usuario_id,
                rol_id
            )
            VALUES (?, ?)`,
      [usuarioId, rol_id],
    );
    await registrarAuditoria(
      conexion,
      {
        accion: "EDITAR_USUARIO",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se actualizaron los datos del usuario ${usernameLimpio}`,
        datos_anteriores: {
          username: usuarios[0].username,
          nombre_mostrar: usuarios[0].nombre_mostrar,
          email: usuarios[0].email,
          estado: usuarios[0].estado,
          roles: rolesAnteriores.map((r) => r.nombre),
        },
        datos_nuevos: {
          username: usernameLimpio,
          nombre_mostrar: nombreLimpio,
          email: emailLimpio,
          estado,
          roles: [roles[0].nombre],
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();
    notify(sesionesRevocadas, "Tu cuenta fue desactivada");
    if (estado === "ACTIVO") notifyPermissions(usuarioId);

    return res.status(200).json({
      ok: true,
      mensaje: "Usuario actualizado correctamente",
      usuario: {
        id: usuarioId,
        username: usernameLimpio,
        nombre_mostrar: nombreLimpio,
        email: emailLimpio,
        estado,
        rol: roles[0],
      },
    });
  } catch (error) {
    if (conexion) {
      await conexion.rollback();
    }

    console.error("Error al editar usuario:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al actualizar el usuario",
    });
  } finally {
    if (conexion) {
      conexion.release();
    }
  }
};

// ==========================================
// RESTABLECER CONTRASEÑA
// ==========================================
const restablecerPassword = async (req, res) => {
  const usuarioId = Number(req.params.id);
  const { password } = req.body || {};
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0)
    return res
      .status(400)
      .json({ ok: false, mensaje: "ID de usuario no válido" });
  if (typeof password !== "string" || password.length < 8)
    return res.status(400).json({
      ok: false,
      mensaje: "La nueva contraseña debe tener al menos 8 caracteres",
    });
  let conexion;
  try {
    const hash = await bcrypt.hash(password, 12);
    conexion = await pool.getConnection();
    await conexion.beginTransaction();
    const [[usuario]] = await conexion.query(
      "SELECT id FROM usuarios WHERE id=? FOR UPDATE",
      [usuarioId],
    );
    if (!usuario) {
      await conexion.rollback();
      return res
        .status(404)
        .json({ ok: false, mensaje: "Usuario no encontrado" });
    }
    if (await usuarioEsSuperadmin(conexion, usuarioId)) {
      await conexion.rollback();
      return res.status(403).json({
        ok: false,
        mensaje:
          "No se puede restablecer la contraseña de SUPERADMIN desde este módulo",
      });
    }
    await conexion.query(
      "UPDATE usuarios SET password_hash=?,password_changed_at=NOW(),intentos_fallidos=0 WHERE id=?",
      [hash, usuarioId],
    );
  const ids = await revoke(
    conexion,
    usuarioId,
    req.usuario?.id || null,
    "Contraseña restablecida"
);

// Registrar el restablecimiento sin almacenar contraseñas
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
            sesiones_revocadas: true
        },
        resultado: "EXITOSO"
    },
    req
);

await conexion.commit();
    notify(ids, "Tu contraseña fue restablecida");
    return res.json({
      ok: true,
      mensaje: "Contraseña restablecida y sesiones revocadas",
    });
  } catch (error) {
    if (conexion) await conexion.rollback();
    console.error("Restablecer contraseña:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error al restablecer contraseña" });
  } finally {
    if (conexion) conexion.release();
  }
};

// ==========================================
// CAMBIAR ESTADO DE USUARIO
// ==========================================
const cambiarEstadoUsuario = async (req, res) => {
  const usuarioId = Number(req.params.id);
  const estado = req.body?.estado;
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0)
    return res
      .status(400)
      .json({ ok: false, mensaje: "ID de usuario no válido" });
  if (!["ACTIVO", "INACTIVO"].includes(estado))
    return res
      .status(400)
      .json({ ok: false, mensaje: "Estado de usuario no válido" });
  let conexion;
  try {
    conexion = await pool.getConnection();
    await conexion.beginTransaction();
    const [[usuario]] = await conexion.query(
      `SELECT id, username, empleado_id, estado
     FROM usuarios
     WHERE id = ?
     FOR UPDATE`,
      [usuarioId],
    );
    if (!usuario) {
      await conexion.rollback();
      return res
        .status(404)
        .json({ ok: false, mensaje: "Usuario no encontrado" });
    }
    if (await usuarioEsSuperadmin(conexion, usuarioId)) {
      await conexion.rollback();
      return res.status(403).json({
        ok: false,
        mensaje: "No se puede modificar el estado de SUPERADMIN",
      });
    }
    if (estado === "ACTIVO" && usuario.empleado_id !== null) {
      const [[empleado]] = await conexion.query(
        "SELECT estado FROM empleados WHERE id=?",
        [usuario.empleado_id],
      );
      if (!empleado || empleado.estado !== "ACTIVO") {
        await conexion.rollback();
        return res.status(409).json({
          ok: false,
          mensaje:
            "El empleado está inactivo o de baja. Actívalo antes de reactivar la cuenta",
        });
      }
    }
    await conexion.query("UPDATE usuarios SET estado=? WHERE id=?", [
      estado,
      usuarioId,
    ]);
    const ids =
      estado === "INACTIVO"
        ? await revoke(
            conexion,
            usuarioId,
            req.usuario?.id || null,
            "Cuenta desactivada",
          )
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
          datos_anteriores: {
            estado: usuario.estado,
          },
          datos_nuevos: {
            estado,
          },
          resultado: "EXITOSO",
        },
        req,
      );
    }

    await conexion.commit();
    notify(ids, "Tu cuenta fue desactivada");
    return res.json({
      ok: true,
      mensaje:
        estado === "ACTIVO"
          ? "Usuario activado correctamente"
          : "Usuario desactivado y sesiones revocadas",
      usuario: { id: usuarioId, estado },
    });
  } catch (error) {
    if (conexion) await conexion.rollback();
    console.error("Cambiar estado de usuario:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error al cambiar el estado del usuario" });
  } finally {
    if (conexion) conexion.release();
  }
};

// ==========================================
// OBTENER MI PERFIL
// ==========================================
const obtenerMiPerfil = async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(401).json({
        ok: false,
        mensaje: "Sesión de usuario no válida",
      });
    }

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
             LEFT JOIN empleados e
                ON e.id = u.empleado_id
             LEFT JOIN usuario_roles ur
                ON ur.usuario_id = u.id
             LEFT JOIN roles r
                ON r.id = ur.rol_id
                AND r.activo = 1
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
      return res.status(404).json({
        ok: false,
        mensaje: "Usuario no encontrado",
      });
    }

    return res.status(200).json({
      ok: true,
      usuario: usuarios[0],
    });
  } catch (error) {
    console.error("Error al obtener mi perfil:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener el perfil",
    });
  }
};

// ==========================================
// CAMBIAR MI CONTRASEÑA
// ==========================================
// Esta función SÍ funciona para SUPERADMIN.
// Es el propio usuario quien cambia su
// contraseña utilizando la contraseña actual.
// ==========================================
const cambiarMiPassword = async (req, res) => {
  try {
    const usuarioId = Number(req.usuario.id);

    const { password_actual, password_nueva } = req.body;

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(401).json({
        ok: false,
        mensaje: "Sesión de usuario no válida",
      });
    }

    if (typeof password_actual !== "string" || password_actual.length === 0) {
      return res.status(400).json({
        ok: false,
        mensaje: "La contraseña actual es obligatoria",
      });
    }

    if (typeof password_nueva !== "string" || password_nueva.length < 8) {
      return res.status(400).json({
        ok: false,
        mensaje: "La nueva contraseña debe tener al menos 8 caracteres",
      });
    }

    if (password_actual === password_nueva) {
      return res.status(400).json({
        ok: false,
        mensaje: "La nueva contraseña debe ser diferente a la actual",
      });
    }

    const [usuarios] = await pool.query(
      `SELECT
                id,
                password_hash,
                estado
             FROM usuarios
             WHERE id = ?
             LIMIT 1`,
      [usuarioId],
    );

    if (usuarios.length === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: "Usuario no encontrado",
      });
    }

    const usuario = usuarios[0];

    if (usuario.estado !== "ACTIVO") {
      return res.status(403).json({
        ok: false,
        mensaje: "La cuenta no está activa",
      });
    }

    const passwordCorrecta = await bcrypt.compare(
      password_actual,
      usuario.password_hash,
    );

    if (!passwordCorrecta) {
      return res.status(400).json({
        ok: false,
        mensaje: "La contraseña actual es incorrecta",
      });
    }

    const passwordHash = await bcrypt.hash(password_nueva, 12);

  // Actualizar contraseña y registrar auditoría
// dentro de una misma transacción.

const conexion = await pool.getConnection();

try {
    await conexion.beginTransaction();

    await conexion.query(
        `UPDATE usuarios
         SET
             password_hash = ?,
             password_changed_at = NOW(),
             intentos_fallidos = 0
         WHERE id = ?`,
        [
            passwordHash,
            usuarioId
        ]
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
                metodo: "CONTRASEÑA_ACTUAL_VERIFICADA"
            },
            resultado: "EXITOSO"
        },
        req
    );

    await conexion.commit();

} catch (error) {
    await conexion.rollback();
    throw error;

} finally {
    conexion.release();
}
    return res.status(200).json({
      ok: true,
      mensaje: "Contraseña actualizada correctamente",
    });
  } catch (error) {
    console.error("Error al cambiar mi contraseña:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al cambiar la contraseña",
    });
  }
};

// ==========================================
// EXPORTAR CONTROLADORES
// ==========================================
module.exports = {
  listarUsuarios,
  listarRoles,
  crearUsuario,
  editarUsuario,
  restablecerPassword,
  cambiarEstadoUsuario,
  obtenerMiPerfil,
  cambiarMiPassword,
};
