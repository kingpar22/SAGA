const { notifyPermissions } = require("../../services/sesiones/sessionService");
const { registrarAuditoria } = require("../../services/auditoria/auditoriaService");
const pool = require("../../config/database");

// ==========================================
// AUXILIAR: VERIFICAR SUPERADMIN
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
// LISTAR PERMISOS ESPECIALES
// ==========================================
const listarPermisosEspeciales = async (req, res) => {
  try {
    const usuarioId = Number(req.params.id);

    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: "ID de usuario no válido",
      });
    }

    // ======================================
    // VERIFICAR USUARIO
    // ======================================
    const [usuarios] = await pool.query(
      `SELECT
                id,
                username,
                nombre_mostrar,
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

    // ======================================
    // LISTAR HISTORIAL COMPLETO
    // ======================================
    const [permisos] = await pool.query(
      `SELECT
                up.id,
                up.usuario_id,
                up.permiso_id,

                p.codigo,
                p.modulo,
                p.descripcion,

                up.fecha_inicio,
                up.fecha_fin,
                up.motivo,

                up.otorgado_por,
                otorgante.username
                    AS otorgado_por_username,
                otorgante.nombre_mostrar
                    AS otorgado_por_nombre,

                up.revocado_at,
                up.revocado_por,
                revocador.username
                    AS revocado_por_username,
                revocador.nombre_mostrar
                    AS revocado_por_nombre,

                up.motivo_revocacion,
                up.created_at,
                up.updated_at,

                CASE
                    WHEN up.revocado_at IS NOT NULL
                        THEN 'REVOCADO'

                    WHEN up.fecha_inicio > NOW()
                        THEN 'PROGRAMADO'

                    WHEN up.fecha_fin IS NOT NULL
                         AND up.fecha_fin < NOW()
                        THEN 'EXPIRADO'

                    ELSE 'ACTIVO'
                END AS estado_acceso,

                CASE
                    WHEN up.fecha_fin IS NULL
                        THEN 'PERMANENTE'
                    ELSE 'TEMPORAL'
                END AS tipo_acceso

             FROM usuario_permisos up

             INNER JOIN permisos p
                ON p.id = up.permiso_id

             LEFT JOIN usuarios otorgante
                ON otorgante.id = up.otorgado_por

             LEFT JOIN usuarios revocador
                ON revocador.id = up.revocado_por

             WHERE up.usuario_id = ?

             ORDER BY
                up.created_at DESC,
                up.id DESC`,
      [usuarioId],
    );

    return res.status(200).json({
      ok: true,
      usuario: usuarios[0],
      total: permisos.length,
      permisos,
    });
  } catch (error) {
    console.error("Error al listar permisos especiales:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener los permisos especiales",
    });
  }
};

// ==========================================
// OTORGAR PERMISO ESPECIAL
// ==========================================
const otorgarPermisoEspecial = async (req, res) => {
  let conexion;

  try {
    const usuarioId = Number(req.params.id);

    const usuarioSesionId = Number(req.usuario?.id);

    const {
      permiso_id,
      tipo = "PERMANENTE",
      fecha_inicio,
      fecha_fin,
      motivo,
    } = req.body;

    // ======================================
    // VALIDAR USUARIO DESTINO
    // ======================================
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: "ID de usuario no válido",
      });
    }

    // ======================================
    // VALIDAR USUARIO DE SESIÓN
    // ======================================
    if (!Number.isInteger(usuarioSesionId) || usuarioSesionId <= 0) {
      return res.status(401).json({
        ok: false,
        mensaje: "Sesión de usuario no válida",
      });
    }

    // ======================================
    // VALIDAR PERMISO
    // ======================================
    const permisoId = Number(permiso_id);

    if (!Number.isInteger(permisoId) || permisoId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: "Debes seleccionar un permiso válido",
      });
    }

    // ======================================
    // VALIDAR TIPO
    // ======================================
    const tipoLimpio = String(tipo).trim().toUpperCase();

    const tiposPermitidos = ["PERMANENTE", "TEMPORAL"];

    if (!tiposPermitidos.includes(tipoLimpio)) {
      return res.status(400).json({
        ok: false,
        mensaje: "El tipo de acceso no es válido",
      });
    }

    // ======================================
    // VALIDAR MOTIVO
    // ======================================
    const motivoLimpio = typeof motivo === "string" ? motivo.trim() : "";

    if (motivoLimpio.length < 3) {
      return res.status(400).json({
        ok: false,
        mensaje: "Debes indicar el motivo del permiso especial",
      });
    }

    if (motivoLimpio.length > 255) {
      return res.status(400).json({
        ok: false,
        mensaje: "El motivo no puede superar los 255 caracteres",
      });
    }

    // ======================================
    // VALIDAR FECHAS
    // ======================================
    let fechaInicioFinal = null;
    let fechaFinFinal = null;

    if (fecha_inicio) {
      const inicio = new Date(fecha_inicio);

      if (Number.isNaN(inicio.getTime())) {
        return res.status(400).json({
          ok: false,
          mensaje: "La fecha de inicio no es válida",
        });
      }

      fechaInicioFinal = fecha_inicio;
    }

    if (tipoLimpio === "TEMPORAL") {
      if (!fecha_fin) {
        return res.status(400).json({
          ok: false,
          mensaje:
            "Debes indicar la fecha de finalización del permiso temporal",
        });
      }

      const fin = new Date(fecha_fin);

      if (Number.isNaN(fin.getTime())) {
        return res.status(400).json({
          ok: false,
          mensaje: "La fecha de finalización no es válida",
        });
      }

      const inicioComparacion = fecha_inicio
        ? new Date(fecha_inicio)
        : new Date();

      if (fin.getTime() <= inicioComparacion.getTime()) {
        return res.status(400).json({
          ok: false,
          mensaje:
            "La fecha de finalización debe ser posterior a la fecha de inicio",
        });
      }

      fechaFinFinal = fecha_fin;
    }

    // ======================================
    // INICIAR TRANSACCIÓN
    // ======================================
    conexion = await pool.getConnection();

    await conexion.beginTransaction();

    // ======================================
    // VERIFICAR USUARIO DESTINO
    // ======================================
    const [usuarios] = await conexion.query(
      `SELECT
                    id,
                    username,
                    nombre_mostrar,
                    estado
                 FROM usuarios
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
      [usuarioId],
    );

    if (usuarios.length === 0) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "Usuario no encontrado",
      });
    }

    if (usuarios[0].estado !== "ACTIVO") {
      await conexion.rollback();

      return res.status(400).json({
        ok: false,
        mensaje:
          "Solo se pueden otorgar permisos especiales a usuarios activos",
      });
    }

    // ======================================
    // PROTEGER SUPERADMIN
    // ======================================
    const esSuperadmin = await usuarioEsSuperadmin(conexion, usuarioId);

    if (esSuperadmin) {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje: "No se administran permisos especiales del Superadministrador",
      });
    }

    // ======================================
    // VERIFICAR PERMISO
    // ======================================
    const [permisos] = await conexion.query(
      `SELECT
                    id,
                    codigo,
                    modulo,
                    descripcion,
                    activo
                 FROM permisos
                 WHERE id = ?
                 LIMIT 1`,
      [permisoId],
    );

    if (permisos.length === 0) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "El permiso seleccionado no existe",
      });
    }

    if (!permisos[0].activo) {
      await conexion.rollback();

      return res.status(400).json({
        ok: false,
        mensaje: "El permiso seleccionado está inactivo",
      });
    }

    // ======================================
    // PERMISOS RESERVADOS
    // ======================================
    const permisosReservados = [
      "accesos_especiales.otorgar",
      "accesos_especiales.revocar",
    ];

    if (permisosReservados.includes(permisos[0].codigo)) {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje:
          "Este permiso debe asignarse mediante un rol y no como acceso especial",
      });
    }

    // ======================================
    // VERIFICAR SI YA LO TIENE POR ROL
    // ======================================
    const [permisoPorRol] = await conexion.query(
      `SELECT p.id
                 FROM permisos p

                 INNER JOIN rol_permisos rp
                    ON rp.permiso_id = p.id

                 INNER JOIN usuario_roles ur
                    ON ur.rol_id = rp.rol_id

                 INNER JOIN roles r
                    ON r.id = ur.rol_id

                 WHERE ur.usuario_id = ?
                   AND p.id = ?
                   AND p.activo = 1
                   AND r.activo = 1

                 LIMIT 1`,
      [usuarioId, permisoId],
    );

    if (permisoPorRol.length > 0) {
      await conexion.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: "El usuario ya posee este permiso mediante uno de sus roles",
      });
    }

    // ======================================
    // VERIFICAR ACCESO EXISTENTE
    // ======================================
    const [accesosExistentes] = await conexion.query(
      `SELECT
                    id,
                    fecha_inicio,
                    fecha_fin
                 FROM usuario_permisos
                 WHERE usuario_id = ?
                   AND permiso_id = ?
                   AND revocado_at IS NULL
                   AND (
                        fecha_fin IS NULL
                        OR fecha_fin >= NOW()
                   )
                 LIMIT 1`,
      [usuarioId, permisoId],
    );

    if (accesosExistentes.length > 0) {
      await conexion.rollback();

      return res.status(409).json({
        ok: false,
        mensaje:
          "El usuario ya tiene este permiso especial activo, programado o vigente",
      });
    }

    // ======================================
    // CREAR ACCESO
    // ======================================
    let resultado;

    if (fechaInicioFinal) {
      [resultado] = await conexion.query(
        `INSERT INTO usuario_permisos
                    (
                        usuario_id,
                        permiso_id,
                        fecha_inicio,
                        fecha_fin,
                        otorgado_por,
                        motivo
                    )
                    VALUES (?, ?, ?, ?, ?, ?)`,
        [
          usuarioId,
          permisoId,
          fechaInicioFinal,
          fechaFinFinal,
          usuarioSesionId,
          motivoLimpio,
        ],
      );
    } else {
      [resultado] = await conexion.query(
        `INSERT INTO usuario_permisos
                    (
                        usuario_id,
                        permiso_id,
                        fecha_inicio,
                        fecha_fin,
                        otorgado_por,
                        motivo
                    )
                    VALUES (?, ?, NOW(), ?, ?, ?)`,
        [usuarioId, permisoId, fechaFinFinal, usuarioSesionId, motivoLimpio],
      );
    }

    // Obtener las fechas reales del acceso creado
    const [[accesoCreado]] = await conexion.query(
      `SELECT fecha_inicio, fecha_fin
     FROM usuario_permisos
     WHERE id = ?`,
      [resultado.insertId],
    );

    // Registrar otorgamiento del permiso
    await registrarAuditoria(
      conexion,
      {
        accion: "OTORGAR_PERMISO_ESPECIAL",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se otorgó el permiso ${permisos[0].codigo} al usuario ${usuarios[0].username}`,
        motivo: motivoLimpio,
        datos_anteriores: null,
        datos_nuevos: {
          acceso_id: resultado.insertId,
          permiso_id: permisoId,
          permiso_codigo: permisos[0].codigo,
          tipo: tipoLimpio,
          fecha_inicio: accesoCreado.fecha_inicio,
          fecha_fin: accesoCreado.fecha_fin,
          estado: "OTORGADO",
          otorgado_por: usuarioSesionId,
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();
    notifyPermissions(usuarioId);

    return res.status(201).json({
      ok: true,
      mensaje:
        tipoLimpio === "TEMPORAL"
          ? "Permiso temporal otorgado correctamente"
          : "Permiso especial permanente otorgado correctamente",

      acceso: {
        id: resultado.insertId,
        usuario_id: usuarioId,
        permiso_id: permisoId,
        permiso_codigo: permisos[0].codigo,
        modulo: permisos[0].modulo,
        descripcion: permisos[0].descripcion,
        tipo: tipoLimpio,
        fecha_inicio: fechaInicioFinal || "AHORA",
        fecha_fin: fechaFinFinal,
        motivo: motivoLimpio,
        otorgado_por: usuarioSesionId,
      },
    });
  } catch (error) {
    if (conexion) {
      await conexion.rollback();
    }

    console.error("Error al otorgar permiso especial:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al otorgar el permiso especial",
    });
  } finally {
    if (conexion) {
      conexion.release();
    }
  }
};
// ==========================================
// REVOCAR PERMISO ESPECIAL
// ==========================================
const revocarPermisoEspecial = async (req, res) => {
  let conexion;

  try {
    const usuarioId = Number(req.params.id);

    const accesoId = Number(req.params.accesoId);

    const usuarioSesionId = Number(req.usuario?.id);

    const { motivo_revocacion } = req.body;

    // ======================================
    // VALIDAR IDS
    // ======================================
    if (
      !Number.isInteger(usuarioId) ||
      usuarioId <= 0 ||
      !Number.isInteger(accesoId) ||
      accesoId <= 0
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: "Los identificadores proporcionados no son válidos",
      });
    }

    if (!Number.isInteger(usuarioSesionId) || usuarioSesionId <= 0) {
      return res.status(401).json({
        ok: false,
        mensaje: "Sesión de usuario no válida",
      });
    }

    // ======================================
    // VALIDAR MOTIVO
    // ======================================
    const motivoLimpio =
      typeof motivo_revocacion === "string" ? motivo_revocacion.trim() : "";

    if (motivoLimpio.length < 3) {
      return res.status(400).json({
        ok: false,
        mensaje: "Debes indicar el motivo de la revocación",
      });
    }

    if (motivoLimpio.length > 255) {
      return res.status(400).json({
        ok: false,
        mensaje: "El motivo de revocación no puede superar los 255 caracteres",
      });
    }

    // ======================================
    // INICIAR TRANSACCIÓN
    // ======================================
    conexion = await pool.getConnection();

    await conexion.beginTransaction();

    // ======================================
    // VERIFICAR USUARIO
    // ======================================
    const [usuarios] = await conexion.query(
      `SELECT
                    id,
                    username,
                    nombre_mostrar
                 FROM usuarios
                 WHERE id = ?
                 LIMIT 1
                 FOR UPDATE`,
      [usuarioId],
    );

    if (usuarios.length === 0) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "Usuario no encontrado",
      });
    }

    // ======================================
    // PROTEGER SUPERADMIN
    // ======================================
    const esSuperadmin = await usuarioEsSuperadmin(conexion, usuarioId);

    if (esSuperadmin) {
      await conexion.rollback();

      return res.status(403).json({
        ok: false,
        mensaje: "No se administran permisos especiales del Superadministrador",
      });
    }

    // ======================================
    // BUSCAR ACCESO
    // ======================================
    const [accesos] = await conexion.query(
      `SELECT
                    up.id,
                    up.usuario_id,
                    up.permiso_id,
                    up.fecha_inicio,
                    up.fecha_fin,
                    up.revocado_at,

                    p.codigo,
                    p.modulo,
                    p.descripcion

                 FROM usuario_permisos up

                 INNER JOIN permisos p
                    ON p.id = up.permiso_id

                 WHERE up.id = ?
                   AND up.usuario_id = ?

                 LIMIT 1
                 FOR UPDATE`,
      [accesoId, usuarioId],
    );

    if (accesos.length === 0) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "El permiso especial no fue encontrado",
      });
    }

    // ======================================
    // VERIFICAR SI YA FUE REVOCADO
    // ======================================
    if (accesos[0].revocado_at) {
      await conexion.rollback();

      return res.status(409).json({
        ok: false,
        mensaje: "Este permiso especial ya fue revocado",
      });
    }

    // ======================================
    // REVOCAR
    // NO SE ELIMINA EL REGISTRO
    // ======================================
    await conexion.query(
      `UPDATE usuario_permisos
             SET
                revocado_at = NOW(),
                revocado_por = ?,
                motivo_revocacion = ?
             WHERE id = ?
               AND usuario_id = ?`,
      [usuarioSesionId, motivoLimpio, accesoId, usuarioId],
    );
    // Registrar revocación del permiso
    await registrarAuditoria(
      conexion,
      {
        accion: "REVOCAR_PERMISO_ESPECIAL",
        modulo: "USUARIOS",
        entidad: "usuarios",
        entidad_id: usuarioId,
        descripcion: `Se revocó el permiso ${accesos[0].codigo} del usuario ${usuarios[0].username}`,
        motivo: motivoLimpio,
        datos_anteriores: {
          acceso_id: accesoId,
          permiso_id: accesos[0].permiso_id,
          permiso_codigo: accesos[0].codigo,
          fecha_inicio: accesos[0].fecha_inicio,
          fecha_fin: accesos[0].fecha_fin,
          estado: "NO_REVOCADO",
        },
        datos_nuevos: {
          acceso_id: accesoId,
          permiso_id: accesos[0].permiso_id,
          permiso_codigo: accesos[0].codigo,
          estado: "REVOCADO",
          revocado_por: usuarioSesionId,
          motivo_revocacion: motivoLimpio,
        },
        resultado: "EXITOSO",
      },
      req,
    );

    await conexion.commit();
    notifyPermissions(usuarioId);

    return res.status(200).json({
      ok: true,
      mensaje: "Permiso especial revocado correctamente",

      acceso: {
        id: accesoId,
        usuario_id: usuarioId,
        permiso_id: accesos[0].permiso_id,
        permiso_codigo: accesos[0].codigo,
        modulo: accesos[0].modulo,
        descripcion: accesos[0].descripcion,
        revocado_por: usuarioSesionId,
        motivo_revocacion: motivoLimpio,
      },
    });
  } catch (error) {
    if (conexion) {
      await conexion.rollback();
    }

    console.error("Error al revocar permiso especial:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al revocar el permiso especial",
    });
  } finally {
    if (conexion) {
      conexion.release();
    }
  }
};

// ==========================================
// LISTAR CATÁLOGO DE PERMISOS ESPECIALES
// ==========================================
const listarCatalogoPermisosEspeciales = async (req, res) => {
  try {
    const [permisos] = await pool.query(
      `
            SELECT
                id,
                codigo,
                modulo,
                descripcion
            FROM permisos
            WHERE activo = 1
              AND codigo NOT IN (
                  'roles.administrar',
                  'accesos_especiales.otorgar',
                  'accesos_especiales.revocar'
              )
            ORDER BY
                modulo ASC,
                descripcion ASC,
                codigo ASC
            `,
    );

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
      modulos,
    });
  } catch (error) {
    console.error("Error al listar catálogo de permisos especiales:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener el catálogo de permisos",
    });
  }
};

// ==========================================
// EXPORTAR CONTROLADORES
// ==========================================
module.exports = {
  listarCatalogoPermisosEspeciales,
  listarPermisosEspeciales,
  otorgarPermisoEspecial,
  revocarPermisoEspecial,
};
