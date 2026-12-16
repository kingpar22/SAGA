const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const pool = require("../../config/database");
const { randomUUID } = require("node:crypto");
const { notify, revoke, notifyChanged } = require("../../services/sesiones/sessionService");
const { obtenerDispositivo, fijarCookie } = require("../../services/dispositivos/deviceService");

const formatearFechaUTC = (fecha) =>
  fecha.toISOString().slice(0, 19).replace("T", " ");

// ==========================================
// OBTENER ROLES ACTIVOS DE UN USUARIO
// ==========================================
const obtenerRolesUsuario = async (usuarioId) => {
  const [roles] = await pool.query(
    `SELECT
            r.id,
            r.codigo,
            r.nombre

         FROM roles r

         INNER JOIN usuario_roles ur
            ON ur.rol_id = r.id

         WHERE ur.usuario_id = ?
           AND r.activo = 1

         ORDER BY r.nombre`,
    [usuarioId],
  );

  return roles;
};

// ==========================================
// OBTENER PERMISOS EFECTIVOS DEL USUARIO
//
// Incluye:
// 1. Permisos provenientes de roles activos.
// 2. Permisos especiales vigentes.
// ==========================================
const obtenerPermisosEfectivos = async (usuarioId) => {
  const [permisosRows] = await pool.query(
    `SELECT DISTINCT codigo

         FROM
         (
             /* ==================================
                PERMISOS MEDIANTE ROLES
             ================================== */
             SELECT
                 p.codigo AS codigo

             FROM permisos p

             INNER JOIN rol_permisos rp
                ON rp.permiso_id = p.id

             INNER JOIN usuario_roles ur
                ON ur.rol_id = rp.rol_id

             INNER JOIN roles r
                ON r.id = ur.rol_id

             WHERE ur.usuario_id = ?
               AND p.activo = 1
               AND r.activo = 1


             UNION


             /* ==================================
                PERMISOS ESPECIALES
             ================================== */
             SELECT
                 p.codigo AS codigo

             FROM permisos p

             INNER JOIN usuario_permisos up
                ON up.permiso_id = p.id

             WHERE up.usuario_id = ?
               AND p.activo = 1
               AND up.revocado_at IS NULL
               AND up.fecha_inicio <= NOW()
               AND (
                    up.fecha_fin IS NULL
                    OR up.fecha_fin >= NOW()
               )

         ) AS permisos_efectivos

         ORDER BY codigo`,
    [usuarioId, usuarioId],
  );

  return permisosRows.map((permiso) => permiso.codigo);
};

// ==========================================
// CREAR ACCESS TOKEN
// ==========================================
const crearAccessToken = (usuarioId, username, roles, sessionId) => {
  const codigosRoles = roles.map((rol) => rol.codigo);

  return jwt.sign(
    {
      id: usuarioId,
      username,
      roles: codigosRoles,
      sid: sessionId,
    },

    process.env.JWT_SECRET,

    {
      expiresIn: process.env.JWT_EXPIRES_IN || "2h",
    },
  );
};

// ==========================================
// CONFIGURACIÓN COOKIE REFRESH
// ==========================================
const opcionesCookieRefresh = () => ({
  httpOnly: true,

  secure: process.env.NODE_ENV === "production",

  sameSite: "lax",

  path: "/",
});

// ==========================================
// INICIAR SESIÓN
// ==========================================
const login = async (req, res) => {
  try {
    const { username, password, mantenerSesion } = req.body;

    // ======================================
    // VALIDAR CAMPOS
    // ======================================
    if (!username || !password) {
      return res.status(400).json({
        ok: false,
        mensaje: "Usuario y contraseña son obligatorios",
      });
    }

    // ======================================
    // BUSCAR USUARIO
    // ======================================
    const [usuarios] = await pool.query(
      `SELECT
                id,
                username,
                password_hash,
                nombre_mostrar,
                estado,
                acceso_todas_zonas,
                empleado_id,permitir_sesiones_multiples,limite_sesiones

             FROM usuarios

             WHERE username = ?

             LIMIT 1`,
      [username],
    );

    if (usuarios.length === 0) {
      return res.status(401).json({
        ok: false,
        mensaje: "Usuario o contraseña incorrectos",
      });
    }

    const usuario = usuarios[0];

    // ======================================
    // COMPROBAR ESTADO
    // ======================================
    if (usuario.estado !== "ACTIVO") {
      return res.status(403).json({
        ok: false,
        mensaje: "El usuario no está activo",
      });
    }

    if (usuario.empleado_id !== null) {
      const [[emp]] = await pool.query(
        "SELECT estado FROM empleados WHERE id=?",
        [usuario.empleado_id],
      );
      if (!emp || emp.estado !== "ACTIVO")
        return res
          .status(403)
          .json({ ok: false, mensaje: "El empleado no está activo" });
    }

    // ======================================
    // COMPROBAR CONTRASEÑA
    // ======================================
    const passwordCorrecta = await bcrypt.compare(
      password,
      usuario.password_hash,
    );

    if (!passwordCorrecta) {
      await pool.query(
        `UPDATE usuarios
                 SET intentos_fallidos =
                     intentos_fallidos + 1
                 WHERE id = ?`,
        [usuario.id],
      );

      return res.status(401).json({
        ok: false,
        mensaje: "Usuario o contraseña incorrectos",
      });
    }

    // ======================================
    // OBTENER ROLES ACTIVOS
    // ======================================
    const roles = await obtenerRolesUsuario(usuario.id);

    // ======================================
    // OBTENER PERMISOS EFECTIVOS
    //
    // ROL + ACCESOS ESPECIALES VIGENTES
    // ======================================
    const permisos = await obtenerPermisosEfectivos(usuario.id);

    // Registrar TODAS las sesiones, incluso sin Recordarme.
    // Bloquear fila del usuario para serializar inicios simultáneos.
    const device = obtenerDispositivo(req);
    const sessionId = randomUUID();
    const sessionDuration =
      mantenerSesion === true ? 30 * 24 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
    const expires = new Date(Date.now() + sessionDuration);
    const expiresSql = formatearFechaUTC(expires);
    // Solo ADMINISTRADOR puede mantener sesiones simultáneas.
    // SUPERADMIN y empleados quedan limitados a una sesión.
    const esSuperadmin = roles.some((r) => r.codigo === "SUPERADMIN");
    const esAdministrador = roles.some((r) => r.codigo === "ADMINISTRADOR");
    const allowMultiple =
      !esSuperadmin && esAdministrador &&
      Number(usuario.permitir_sesiones_multiples) === 1 &&
      usuario.empleado_id === null;
    const maxSessions = allowMultiple
      ? Math.max(1, Number(usuario.limite_sesiones) || 1)
      : 1;
    const refreshToken =
      mantenerSesion === true ? crypto.randomBytes(64).toString("hex") : null;
    const tokenHash = refreshToken
      ? crypto.createHash("sha256").update(refreshToken).digest("hex")
      : null;
    let revokedIds = [];
    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
      const [[locked]] = await connection.query(
        "SELECT id,estado FROM usuarios WHERE id=? FOR UPDATE",
        [usuario.id],
      );
      if (!locked || locked.estado !== "ACTIVO") {
        await connection.rollback();
        return res.status(403).json({ ok: false, mensaje: "Cuenta inactiva" });
      }
      // Evita crear una sesión si el empleado fue dado de baja durante el login.
      if (usuario.empleado_id !== null) {
        const [[empleadoActual]] = await connection.query(
          "SELECT estado FROM empleados WHERE id=?", [usuario.empleado_id]
        );
        if (!empleadoActual || empleadoActual.estado !== "ACTIVO") {
          await connection.rollback();
          return res.status(403).json({ok:false,mensaje:"El empleado no está activo"});
        }
      }
      const [existing] = await connection.query(
        `SELECT id, sesion_id
     FROM sesiones_persistentes
     WHERE usuario_id = ?
       AND revocado_at IS NULL
       AND expira_at > NOW()
     ORDER BY id DESC
     FOR UPDATE`,
        [usuario.id],
      );
      const toRevoke = existing.slice(Math.max(0, maxSessions - 1));
      if (toRevoke.length) {
        const ids = toRevoke.map((x) => x.id);
        await connection.query(
          "UPDATE sesiones_persistentes SET revocado_at=NOW(),revocado_por=?,motivo_revocacion=? WHERE id IN (?)",
          [usuario.id, "Inicio de sesión desde otro dispositivo", ids],
        );
        revokedIds = toRevoke.map((x) => x.sesion_id).filter(Boolean);
      }
      // Persistencia por usuario y navegador: el nombre se conserva entre logins.
      await connection.query(`INSERT INTO dispositivos_reconocidos (usuario_id,dispositivo_hash,ultimo_uso_at)
        VALUES (?,?,NOW()) ON DUPLICATE KEY UPDATE ultimo_uso_at=NOW()`,[usuario.id,device.hash]);
      const [[dispositivoReconocido]]=await connection.query(
        'SELECT nombre_personalizado FROM dispositivos_reconocidos WHERE usuario_id=? AND dispositivo_hash=?',
        [usuario.id,device.hash]);
      await connection.query(
        `INSERT INTO sesiones_persistentes (usuario_id,sesion_id,token_hash,dispositivo,expira_at,ip,user_agent,ultima_actividad_at,dispositivo_hash,nombre_dispositivo) VALUES (?,?,?,?,?,?,?,NOW(),?,?)`,
        [
          usuario.id,
          sessionId,
          tokenHash,
          (req.get("user-agent") || "Dispositivo").slice(0, 150),
          expiresSql,
          req.ip || null,
          (req.get("user-agent") || "").slice(0, 500),
          device.hash,
          dispositivoReconocido?.nombre_personalizado || null,
        ],
      );
      await connection.commit();
    } catch (e) {
      if (connection) await connection.rollback();
      throw e;
    } finally {
      if (connection) connection.release();
    }
    fijarCookie(res,device);
    notify(revokedIds, "Se inició sesión desde otro dispositivo");
    notifyChanged();
    const token = crearAccessToken(
      usuario.id,
      usuario.username,
      roles,
      sessionId,
    );
    if (refreshToken)
      res.cookie("saga_refresh_token", refreshToken, {
        ...opcionesCookieRefresh(),
        maxAge: sessionDuration,
      });
    else res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

    // ======================================
    // REGISTRAR LOGIN EXITOSO
    // ======================================
    await pool.query(
      `UPDATE usuarios
             SET
                ultimo_login_at = NOW(),
                intentos_fallidos = 0
             WHERE id = ?`,
      [usuario.id],
    );

    // ======================================
    // RESPUESTA
    // ======================================
    return res.status(200).json({
      ok: true,

      mensaje: "Inicio de sesión correcto",

      token,

      usuario: {
        id: usuario.id,

        username: usuario.username,

        nombre: usuario.nombre_mostrar,

        accesoTodasZonas: Boolean(usuario.acceso_todas_zonas),

        roles,

        // Aquí ya vienen:
        // - permisos por rol
        // - permisos especiales vigentes
        permisos,
      },
    });
  } catch (error) {
    console.error("Error en login:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno del servidor",
    });
  }
};

// ==========================================
// RENOVAR ACCESS TOKEN
// ==========================================
const refresh = async (req, res) => {
  try {
    // ======================================
    // LEER REFRESH TOKEN
    // ======================================
    const refreshToken = req.cookies?.saga_refresh_token;

    if (!refreshToken) {
      return res.status(401).json({
        ok: false,
        mensaje: "No existe una sesión persistente",
      });
    }

    // ======================================
    // CREAR HASH
    // ======================================
    const tokenHash = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // ======================================
    // BUSCAR SESIÓN
    // ======================================
    const [sesiones] = await pool.query(
      `SELECT
                sp.id AS registro_id,
                sp.usuario_id,
                sp.sesion_id,
                sp.expira_at,
                sp.revocado_at,

                u.username,
                u.nombre_mostrar,
                u.estado,
                u.acceso_todas_zonas,
                u.empleado_id, e.estado AS empleado_estado

             FROM sesiones_persistentes sp

             INNER JOIN usuarios u
                ON u.id = sp.usuario_id
             LEFT JOIN empleados e ON e.id=u.empleado_id

             WHERE sp.token_hash = ?

             LIMIT 1`,
      [tokenHash],
    );

    // ======================================
    // SESIÓN NO ENCONTRADA
    // ======================================
    if (sesiones.length === 0) {
      res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

      return res.status(401).json({
        ok: false,
        mensaje: "Sesión persistente inválida",
      });
    }

    const sesion = sesiones[0];

    // ======================================
    // SESIÓN REVOCADA
    // ======================================
    if (sesion.revocado_at) {
      res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

      return res.status(401).json({
        ok: false,
        mensaje: "La sesión fue cerrada",
      });
    }

    // ======================================
    // SESIÓN EXPIRADA
    // ======================================
    if (new Date(sesion.expira_at).getTime() <= Date.now()) {
      await pool.query(
        `UPDATE sesiones_persistentes
                 SET revocado_at = NOW()
                 WHERE id = ?`,
        [sesion.registro_id],
      );

      res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

      return res.status(401).json({
        ok: false,
        mensaje: "La sesión persistente expiró",
      });
    }

    // ======================================
    // USUARIO INACTIVO/BLOQUEADO
    // ======================================
    if (
      sesion.estado !== "ACTIVO" ||
      (sesion.empleado_id !== null && sesion.empleado_estado !== "ACTIVO")
    ) {
      await pool.query(
        `UPDATE sesiones_persistentes
                 SET revocado_at = NOW()
                 WHERE id = ?`,
        [sesion.registro_id],
      );

      res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

      return res.status(403).json({
        ok: false,
        mensaje: "El usuario no está activo",
      });
    }

    // ======================================
    // OBTENER ROLES ACTUALES
    // ======================================
    const roles = await obtenerRolesUsuario(sesion.usuario_id);

    // ======================================
    // OBTENER PERMISOS EFECTIVOS ACTUALES
    //
    // IMPORTANTE:
    // Se vuelven a consultar en cada refresh.
    // Así se reflejan permisos otorgados,
    // expirados o revocados.
    // ======================================
    const permisos = await obtenerPermisosEfectivos(sesion.usuario_id);

    // ======================================
    // CREAR NUEVO ACCESS TOKEN
    // ======================================
    const nuevoToken = crearAccessToken(
      sesion.usuario_id,
      sesion.username,
      roles,
      sesion.sesion_id,
    );

    // ======================================
    // RESPUESTA
    // ======================================
    return res.status(200).json({
      ok: true,

      mensaje: "Sesión renovada",

      token: nuevoToken,

      usuario: {
        id: sesion.usuario_id,

        username: sesion.username,

        nombre: sesion.nombre_mostrar,

        accesoTodasZonas: Boolean(sesion.acceso_todas_zonas),

        roles,

        permisos,
      },
    });
  } catch (error) {
    console.error("Error renovando sesión:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno del servidor",
    });
  }
};

// ==========================================
// CERRAR SESIÓN
// ==========================================
const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies?.saga_refresh_token;

    // ======================================
    // REVOCAR SESIÓN PERSISTENTE
    // ======================================
    if (refreshToken) {
      const tokenHash = crypto
        .createHash("sha256")
        .update(refreshToken)
        .digest("hex");

      await pool.query(
        `UPDATE sesiones_persistentes
                 SET revocado_at = NOW()
                 WHERE token_hash = ?
                   AND revocado_at IS NULL`,
        [tokenHash],
      );
    }

    const bearer = (req.headers.authorization || "").split(" ");
    if (bearer[0] === "Bearer" && bearer[1]) {
      try {
        const data = jwt.verify(bearer[1], process.env.JWT_SECRET, {
          ignoreExpiration: true,
        });
        if (data.sid && data.id)
          await pool.query(
            "UPDATE sesiones_persistentes SET revocado_at=COALESCE(revocado_at,NOW()),motivo_revocacion=COALESCE(motivo_revocacion,'Cierre voluntario') WHERE sesion_id=? AND usuario_id=?",
            [data.sid, data.id],
          );
      } catch (e) {}
    }

    // ======================================
    // ELIMINAR COOKIE
    // ======================================
    res.clearCookie("saga_refresh_token", opcionesCookieRefresh());

    notifyChanged();
    return res.status(200).json({
      ok: true,
      mensaje: "Sesión cerrada correctamente",
    });
  } catch (error) {
    console.error("Error cerrando sesión:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno del servidor",
    });
  }
};

// ==========================================
// EXPORTAR CONTROLADORES
// ==========================================
module.exports = {
  login,
  refresh,
  logout,
  obtenerPermisosEfectivos,
};