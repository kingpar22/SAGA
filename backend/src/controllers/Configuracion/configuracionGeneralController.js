const pool = require("../../config/database");
const { registrarAuditoria } = require("../../services/auditoria/auditoriaService");
const {
  CONFIGURACIONES,
  validarConfiguracionGeneral,
} = require("../../validators/Configuracion/configuracionGeneralValidator");

function convertirValor(valor, tipo) {
  if (valor === null) return null;
  if (tipo === "BOOLEAN") return valor === "true";
  if (tipo === "INTEGER") return Number(valor);
  return valor;
}

async function obtenerRolesUsuario(conexion, usuarioId) {
  const [filas] = await conexion.query(
    `SELECT r.codigo
     FROM roles r
     INNER JOIN usuario_roles ur ON ur.rol_id = r.id
     WHERE ur.usuario_id = ? AND r.activo = 1`,
    [usuarioId]
  );
  return filas.map((f) => String(f.codigo).toUpperCase());
}

// ==========================================
// CONSULTAR CONFIGURACIONES GLOBALES
// ==========================================
const obtenerConfiguracionGeneral = async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT id, clave, valor, tipo, descripcion,
              zona_id, actualizado_por, updated_at
       FROM configuraciones_sistema
       WHERE zona_id IS NULL
       ORDER BY id ASC`
    );

    const configuraciones = {};

    for (const fila of filas) {
      if (!Object.hasOwn(CONFIGURACIONES, fila.clave)) continue;

      const regla = CONFIGURACIONES[fila.clave];

      configuraciones[fila.clave] = {
        valor: convertirValor(fila.valor, fila.tipo),
        tipo: fila.tipo,
        seccion: regla.seccion,
        criticidad: regla.criticidad,
        etiqueta: regla.etiqueta,
        minimo: regla.minimo ?? null,
        maximo: regla.maximo ?? null,
        descripcion: fila.descripcion,
        editable: regla.editable,
        updated_at: fila.updated_at,
      };
    }

    return res.json({
      ok: true,
      configuraciones,
    });
  } catch (error) {
    console.error("Error consultando configuración:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar la configuración",
    });
  }
};

// ==========================================
// ACTUALIZAR CONFIGURACIONES GLOBALES
// ==========================================
const actualizarConfiguracionGeneral = async (req, res) => {
  const validacion = validarConfiguracionGeneral(req.body);

  if (!validacion.ok) {
    return res.status(400).json({
      ok: false,
      requiereConfirmacion: Boolean(validacion.requiereConfirmacion),
      mensaje: validacion.mensaje,
    });
  }

  const { valores, requiereSuperadmin, requiereAdmin, motivo } = validacion;
  const claves = Object.keys(valores);

  let conexion;

  try {
    conexion = await pool.getConnection();
    await conexion.beginTransaction();

    // Validar nivel de control por rol real en base de datos
    const roles = await obtenerRolesUsuario(conexion, req.usuario.id);
    const esSuperadmin = roles.includes("SUPERADMIN");
    const esAdmin =
      esSuperadmin ||
      roles.includes("ADMIN") ||
      roles.includes("ADMINISTRADOR");

    if (requiereSuperadmin && !esSuperadmin) {
      await conexion.rollback();
      return res.status(403).json({
        ok: false,
        mensaje: "Solo un usuario con rol SUPERADMIN puede modificar configuraciones CRÍTICAS.",
      });
    }

    if (requiereAdmin && !esAdmin) {
      await conexion.rollback();
      return res.status(403).json({
        ok: false,
        mensaje: "Solo ADMIN o SUPERADMIN pueden modificar configuraciones SENSIBLES.",
      });
    }

    const marcadores = claves.map(() => "?").join(", ");
    const [filas] = await conexion.query(
      `SELECT id, clave, valor, tipo
       FROM configuraciones_sistema
       WHERE zona_id IS NULL
         AND clave IN (${marcadores})
       FOR UPDATE`,
      claves
    );

    if (filas.length !== claves.length) {
      await conexion.rollback();
      return res.status(409).json({
        ok: false,
        mensaje: "Faltan configuraciones globales en la base de datos. Ejecuta la migración V3.",
      });
    }

    const cambios = [];

    for (const fila of filas) {
      const regla = CONFIGURACIONES[fila.clave];

      if (fila.tipo !== regla.tipo) {
        await conexion.rollback();
        return res.status(409).json({
          ok: false,
          mensaje: `El tipo de ${fila.clave} no coincide con la configuración esperada`,
        });
      }

      const nuevoValor = valores[fila.clave];
      if (fila.valor === nuevoValor) continue;

      await conexion.query(
        `UPDATE configuraciones_sistema
         SET valor = ?,
             actualizado_por = ?
         WHERE id = ?`,
        [nuevoValor, req.usuario?.id ?? null, fila.id]
      );

      cambios.push({
        id: fila.id,
        clave: fila.clave,
        seccion: regla.seccion,
        criticidad: regla.criticidad,
        anterior: fila.valor,
        nuevo: nuevoValor,
      });
    }

    if (!cambios.length) {
      await conexion.commit();
      return res.json({
        ok: true,
        mensaje: "No se detectaron cambios",
      });
    }

    for (const cambio of cambios) {
      await registrarAuditoria(
        conexion,
        {
          accion: `ACTUALIZAR_CONFIG_${cambio.criticidad}`,
          modulo: "CONFIGURACION",
          entidad: "configuraciones_sistema",
          entidad_id: cambio.id,
          descripcion: motivo
            ? `[${cambio.seccion.toUpperCase()}] ${cambio.clave} (${cambio.criticidad}) - Motivo: ${motivo}`
            : `[${cambio.seccion.toUpperCase()}] Actualización de ${cambio.clave} (${cambio.criticidad})`,
          datos_anteriores: {
            clave: cambio.clave,
            seccion: cambio.seccion,
            criticidad: cambio.criticidad,
            valor: cambio.anterior,
          },
          datos_nuevos: {
            clave: cambio.clave,
            seccion: cambio.seccion,
            criticidad: cambio.criticidad,
            valor: cambio.nuevo,
            motivo: motivo || null,
          },
        },
        req
      );
    }

    await conexion.commit();

    return res.json({
      ok: true,
      mensaje: "Configuraciones actualizadas correctamente",
      cambios: cambios.map((c) => c.clave),
    });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error("Error en rollback:", rollbackError);
      }
    }
    console.error("Error actualizando configuración:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al actualizar la configuración",
    });
  } finally {
    if (conexion) conexion.release();
  }
};

// ==========================================
// CONSULTAR HISTORIAL DE CAMBIOS DE CONFIGURACIÓN
// ==========================================
const obtenerHistorialConfiguracion = async (req, res) => {
  try {
    const limite = Math.min(Math.max(Number(req.query.limite) || 50, 1), 200);

    const [filas] = await pool.query(
      `SELECT
         a.id,
         a.accion,
         a.entidad,
         a.descripcion,
         a.motivo,
         a.datos_anteriores,
         a.datos_nuevos,
         a.direccion_ip,
         a.created_at,
         u.nombre AS usuario_nombre,
         u.username AS usuario_username
       FROM auditoria a
       LEFT JOIN usuarios u ON u.id = a.usuario_id
       WHERE a.modulo = 'CONFIGURACION'
       ORDER BY a.id DESC
       LIMIT ?`,
      [limite]
    );

    const historial = filas.map((fila) => ({
      ...fila,
      datos_anteriores:
        typeof fila.datos_anteriores === "string"
          ? JSON.parse(fila.datos_anteriores)
          : fila.datos_anteriores,
      datos_nuevos:
        typeof fila.datos_nuevos === "string"
          ? JSON.parse(fila.datos_nuevos)
          : fila.datos_nuevos,
    }));

    return res.json({
      ok: true,
      historial,
    });
  } catch (error) {
    console.error("Error consultando historial de configuración:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar el historial de cambios",
    });
  }
};

module.exports = {
  obtenerConfiguracionGeneral,
  actualizarConfiguracionGeneral,
  obtenerHistorialConfiguracion,
};