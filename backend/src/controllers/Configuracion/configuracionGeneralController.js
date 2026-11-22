const pool = require("../../config/database");

const {
  registrarAuditoria,
} = require("../../services/auditoria/auditoriaService");

const {
  CONFIGURACIONES,
  validarConfiguracionGeneral,
} = require("../../validators/Configuracion/configuracionGeneralValidator");

function convertirValor(valor, tipo) {
  if (valor === null) return null;

  if (tipo === "BOOLEAN") {
    return valor === "true";
  }

  if (tipo === "INTEGER") {
    return Number(valor);
  }

  return valor;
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
       ORDER BY clave ASC`
    );

    const configuraciones = {};

    for (const fila of filas) {
      if (!Object.hasOwn(CONFIGURACIONES, fila.clave)) {
        continue;
      }

      const regla = CONFIGURACIONES[fila.clave];

      configuraciones[fila.clave] = {
        valor: convertirValor(fila.valor, fila.tipo),
        tipo: fila.tipo,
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
      mensaje: validacion.mensaje,
    });
  }

  const valores = validacion.valores;
  const claves = Object.keys(valores);

  let conexion;

  try {
    conexion = await pool.getConnection();
    await conexion.beginTransaction();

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
        mensaje:
          "Faltan configuraciones globales en la base de datos",
      });
    }

    const cambios = [];

    for (const fila of filas) {
      const regla = CONFIGURACIONES[fila.clave];

      if (fila.tipo !== regla.tipo) {
        await conexion.rollback();

        return res.status(409).json({
          ok: false,
          mensaje:
            `El tipo de ${fila.clave} no coincide ` +
            "con la configuración esperada",
        });
      }

      const nuevoValor = valores[fila.clave];

      if (fila.valor === nuevoValor) continue;

      await conexion.query(
        `UPDATE configuraciones_sistema
         SET valor = ?,
             actualizado_por = ?
         WHERE id = ?`,
        [
          nuevoValor,
          req.usuario?.id ?? null,
          fila.id,
        ]
      );

      cambios.push({
        id: fila.id,
        clave: fila.clave,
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
          accion: "ACTUALIZAR_CONFIGURACION_GENERAL",
          modulo: "CONFIGURACION",
          entidad: "configuraciones_sistema",
          entidad_id: cambio.id,
          descripcion:
            `Actualización de configuración: ${cambio.clave}`,
          datos_anteriores: {
            clave: cambio.clave,
            valor: cambio.anterior,
          },
          datos_nuevos: {
            clave: cambio.clave,
            valor: cambio.nuevo,
          },
        },
        req
      );
    }

    await conexion.commit();

    return res.json({
      ok: true,
      mensaje: "Configuraciones actualizadas correctamente",
      cambios: cambios.map((cambio) => cambio.clave),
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

module.exports = {
  obtenerConfiguracionGeneral,
  actualizarConfiguracionGeneral,
};