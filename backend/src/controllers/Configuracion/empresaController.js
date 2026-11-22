const pool = require("../../config/database");

const {
  registrarAuditoria,
} = require("../../services/auditoria/auditoriaService");

const {
  validarDatosEmpresa,
} = require("../../validators/Configuracion/empresaValidator");

// ============================================
// OBTENER DATOS DE LA EMPRESA
// ============================================

const obtenerEmpresa = async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT *
       FROM datos_empresa
       WHERE activo = 1
       ORDER BY id ASC
       LIMIT 1`
    );

    if (!filas.length) {
      return res.status(404).json({
        ok: false,
        mensaje: "No se encontraron datos de la empresa",
      });
    }

    return res.json({
      ok: true,
      empresa: filas[0],
    });
  } catch (error) {
    console.error("Error consultando empresa:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar la empresa",
    });
  }
};

// ============================================
// ACTUALIZAR DATOS DE LA EMPRESA
// ============================================

const actualizarEmpresa = async (req, res) => {
  const validacion = validarDatosEmpresa(req.body);

  if (!validacion.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacion.mensaje,
    });
  }

  const valores = validacion.valores;

  let conexion;

  try {
    conexion = await pool.getConnection();

    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT *
       FROM datos_empresa
       WHERE activo = 1
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    if (!filas.length) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "No se encontró el registro de la empresa",
      });
    }

    const anterior = filas[0];

    const cambios = {};

    // Identificar únicamente los campos modificados
    for (const [campo, valor] of Object.entries(valores)) {
      if ((anterior[campo] ?? null) !== valor) {
        cambios[campo] = valor;
      }
    }

    // Si no existen cambios, no actualizar ni auditar
    if (!Object.keys(cambios).length) {
      await conexion.commit();

      return res.json({
        ok: true,
        mensaje: "No se detectaron cambios",
        empresa: anterior,
      });
    }

    const columnas = Object.keys(cambios);

    const asignaciones = columnas.map(
      (campo) => `\`${campo}\` = ?`
    );

    await conexion.query(
      `UPDATE datos_empresa
       SET ${asignaciones.join(", ")}
       WHERE id = ?`,
      [
        ...columnas.map((campo) => cambios[campo]),
        anterior.id,
      ]
    );

    // Registrar los cambios en auditoría
    await registrarAuditoria(
      conexion,
      {
        accion: "ACTUALIZAR_EMPRESA",
        modulo: "CONFIGURACION",
        entidad: "datos_empresa",
        entidad_id: anterior.id,
        descripcion:
          "Actualización de datos generales de la empresa",
        datos_anteriores: Object.fromEntries(
          columnas.map((campo) => [
            campo,
            anterior[campo],
          ])
        ),
        datos_nuevos: cambios,
      },
      req
    );

    const [actualizadas] = await conexion.query(
      "SELECT * FROM datos_empresa WHERE id = ?",
      [anterior.id]
    );

    await conexion.commit();

    return res.json({
      ok: true,
      mensaje: "Datos de la empresa actualizados correctamente",
      empresa: actualizadas[0],
    });
  } catch (error) {
    if (conexion) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error(
          "Error al revertir actualización:",
          rollbackError
        );
      }
    }

    console.error("Error actualizando empresa:", error);

    return res.status(500).json({
      ok: false,
      mensaje:
        "Error interno al actualizar los datos de la empresa",
    });
  } finally {
    if (conexion) {
      conexion.release();
    }
  }
};

module.exports = {
  obtenerEmpresa,
  actualizarEmpresa,
};