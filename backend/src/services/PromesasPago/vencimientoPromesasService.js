
"use strict";

const pool = require("../../config/database");

const {
  registrarAuditoria,
} = require("../auditoria/auditoriaService");

// ======================================================
// DIAGNÓSTICO DE PROMESAS VENCIDAS
// SOLO LECTURA
// ======================================================

async function diagnosticarPromesasVencidas() {
  const [promesas] = await pool.query(
    `SELECT
       id,
       servicio_id,
       estado,
       DATE_FORMAT(
         fecha_limite,
         '%Y-%m-%d %H:%i:%s'
       ) AS fecha_limite,
       DATE_FORMAT(
         NOW(),
         '%Y-%m-%d %H:%i:%s'
       ) AS fecha_servidor
     FROM promesas_pago
     WHERE estado = 'VIGENTE'
       AND fecha_limite < NOW()
     ORDER BY fecha_limite ASC, id ASC
     LIMIT 100`
  );

  return {
    total: promesas.length,
    promesas,
  };
}

// ======================================================
// VENCER UNA PROMESA
// TRANSACCIÓN INDEPENDIENTE
// ======================================================

async function vencerPromesa(
  promesaId,
  { poolConexion = pool } = {}
) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (
      !Number.isSafeInteger(promesaId) ||
      promesaId <= 0
    ) {
      throw new Error("ID de promesa inválido");
    }

    conn = await poolConexion.getConnection();

    await conn.beginTransaction();
    transaccionIniciada = true;

    // Identificar el servicio.
    const [referencias] = await conn.query(
      `SELECT servicio_id
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (!referencias.length) {
      await conn.rollback();
      transaccionIniciada = false;

      return {
        id: promesaId,
        procesada: false,
        motivo: "Promesa no encontrada",
      };
    }

    const servicioId = Number(
      referencias[0].servicio_id
    );

    // Bloquear primero el servicio.
    const [servicios] = await conn.query(
      `SELECT id
       FROM servicios
       WHERE id = ?
       FOR UPDATE`,
      [servicioId]
    );

    if (!servicios.length) {
      throw new Error(
        `Servicio ${servicioId} no encontrado`
      );
    }

    // Bloquear la promesa.
    const [promesas] = await conn.query(
      `SELECT
         id,
         servicio_id,
         estado,
         DATE_FORMAT(
           fecha_limite,
           '%Y-%m-%d %H:%i:%s'
         ) AS fecha_limite
       FROM promesas_pago
       WHERE id = ?
       FOR UPDATE`,
      [promesaId]
    );

    if (!promesas.length) {
      throw new Error(
        "Promesa desapareció durante la operación"
      );
    }

    const promesa = promesas[0];

    if (
      Number(promesa.servicio_id) !== servicioId
    ) {
      throw new Error(
        "La promesa cambió de servicio durante la operación"
      );
    }

    // Validar nuevamente con el reloj de MariaDB.
    const [[reloj]] = await conn.query(
      `SELECT DATE_FORMAT(
         NOW(), '%Y-%m-%d %H:%i:%s'
       ) AS fecha_actual`
    );

    const [vigencia] = await conn.query(
      `SELECT
         (fecha_limite < NOW()) AS vencida
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (
      promesa.estado !== "VIGENTE" ||
      !Number(vigencia[0]?.vencida)
    ) {
      await conn.rollback();
      transaccionIniciada = false;

      return {
        id: promesaId,
        procesada: false,
        motivo: "La promesa ya no requiere vencimiento",
      };
    }

    // Actualización protegida.
    const [resultado] = await conn.query(
      `UPDATE promesas_pago
       SET estado = 'VENCIDA'
       WHERE id = ?
         AND estado = 'VIGENTE'
         AND fecha_limite < NOW()`,
      [promesaId]
    );

    if (resultado.affectedRows !== 1) {
      throw new Error(
        "No se pudo actualizar el estado de la promesa"
      );
    }

    // Registrar auditoría en la misma transacción.
    await registrarAuditoria(
      conn,
      {
        usuario_id: null,
        origen: "SISTEMA",
        resultado: "EXITOSO",
        accion: "PROMESA_VENCIDA",
        modulo: "PROMESAS_PAGO",
        entidad: "promesas_pago",
        entidad_id: promesaId,
        descripcion:
          "Promesa de pago vencida automáticamente",
        datos_anteriores: {
          estado: promesa.estado,
          fecha_limite: promesa.fecha_limite,
        },
        datos_nuevos: {
          estado: "VENCIDA",
          fecha_limite: promesa.fecha_limite,
          fecha_procesamiento: reloj.fecha_actual,
        },
      }
    );

    await conn.commit();
    transaccionIniciada = false;

    return {
      id: promesaId,
      servicio_id: servicioId,
      procesada: true,
      estado_anterior: "VIGENTE",
      estado_nuevo: "VENCIDA",
    };
  } catch (error) {
    if (conn && transaccionIniciada) {
      try {
        await conn.rollback();
      } catch (rollbackError) {
        console.error(
          "Error al revertir vencimiento:",
          rollbackError
        );
      }
    }

    console.error(
      `Error al vencer promesa ${promesaId}:`,
      error
    );

    throw error;
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

// ======================================================
// PROCESAR UN LOTE DE PROMESAS
// EJECUCIÓN MANUAL POR AHORA
// ======================================================


async function procesarPromesasVencidas({
  consultarLote = consultarLotePromesasVencidas,
  procesarUna = vencerPromesa,
  crearControl = crearControlDeCiclo,
} = {}) {
  const TAMANO_LOTE = 50;
  const MAXIMO_REGISTROS = 200;
  const TIEMPO_MAXIMO_MS = 30000;

  const control = crearControl({
    maximoRegistros: MAXIMO_REGISTROS,
    tiempoMaximoMs: TIEMPO_MAXIMO_MS,
  });

  let cursor = null;
  let revisadas = 0;
  let procesadas = 0;
  let errores = 0;
  let omitidas = 0;
  let lotes = 0;
  let hayMas = false;

  const resultados = [];

  while (control.puedeContinuar(revisadas)) {
    const disponibles =
      MAXIMO_REGISTROS - revisadas;

    const limite = Math.min(
      TAMANO_LOTE,
      disponibles
    );

  const lote =
  await consultarLote({
    limite,
    cursor,
  });

    if (lote.cantidad === 0) {
      hayMas = false;
      break;
    }

    lotes++;

    let loteInterrumpido = false;

    for (const promesa of lote.promesas) {
      if (!control.puedeContinuar(revisadas)) {
        loteInterrumpido = true;
        break;
      }

      // Avanzar el cursor incluso si esta promesa falla.
      cursor = {
        fecha_limite: promesa.fecha_limite,
        id: Number(promesa.id),
      };

      revisadas++;

      try {
        const resultado = await procesarUna(
          Number(promesa.id)
        );

        if (resultado.procesada) {
          procesadas++;
        } else {
          omitidas++;
        }

        resultados.push(resultado);
      } catch (error) {
        errores++;

        resultados.push({
          id: promesa.id,
          procesada: false,
          error: error.message,
        });
      }
    }

    if (loteInterrumpido) {
      hayMas = true;
      break;
    }

    if (lote.cantidad < limite) {
      hayMas = false;
      break;
    }

    // Podrían existir más registros.
    // No se afirma que existan hasta verificarlos.
    hayMas = true;
  }

  return {
    detectadas: revisadas,
    revisadas,
    procesadas,
    omitidas,
    errores,
    lotes,
    hay_mas_posibles: hayMas,
    ultimo_cursor: cursor,
    control: control.estado(revisadas),
    resultados,
  };
}


async function consultarLotePromesasVencidas({
  limite = 50,
  cursor = null,
  poolConexion = pool,
} = {}) {
  if (
    !Number.isSafeInteger(limite) ||
    limite < 1 ||
    limite > 100
  ) {
    throw new Error(
      "El límite debe estar entre 1 y 100"
    );
  }

  const parametros = [];
  let condicionCursor = "";

  if (cursor !== null) {
    if (
      !cursor ||
      typeof cursor.fecha_limite !== "string" ||
      !Number.isSafeInteger(cursor.id) ||
      cursor.id <= 0 ||
      !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(
        cursor.fecha_limite
      )
    ) {
      throw new Error("Cursor inválido");
    }

    condicionCursor = `
      AND (
        fecha_limite > ?
        OR (
          fecha_limite = ?
          AND id > ?
        )
      )
    `;

    parametros.push(
      cursor.fecha_limite,
      cursor.fecha_limite,
      cursor.id
    );
  }

  parametros.push(limite);

  const [promesas] = await poolConexion.query(
    `SELECT
       id,
       servicio_id,
       estado,
       DATE_FORMAT(
         fecha_limite,
         '%Y-%m-%d %H:%i:%s'
       ) AS fecha_limite
     FROM promesas_pago
     WHERE estado = 'VIGENTE'
       AND fecha_limite < NOW()
       ${condicionCursor}
     ORDER BY fecha_limite ASC, id ASC
     LIMIT ?`,
    parametros
  );

  const ultima = promesas[promesas.length - 1];

  return {
    cantidad: promesas.length,
    promesas,
    siguienteCursor: ultima
      ? {
          fecha_limite: ultima.fecha_limite,
          id: Number(ultima.id),
        }
      : null,
  };
}


function crearControlDeCiclo({
  maximoRegistros = 200,
  tiempoMaximoMs = 30000,
} = {}) {
  if (
    !Number.isSafeInteger(maximoRegistros) ||
    maximoRegistros < 1
  ) {
    throw new Error(
      "Máximo de registros inválido"
    );
  }

  if (
    !Number.isSafeInteger(tiempoMaximoMs) ||
    tiempoMaximoMs < 1
  ) {
    throw new Error(
      "Tiempo máximo inválido"
    );
  }

  const inicio = Date.now();

  return {
    puedeContinuar(procesados) {
      return (
        procesados < maximoRegistros &&
        Date.now() - inicio < tiempoMaximoMs
      );
    },

    estado(procesados) {
      return {
        registros_revisados: procesados,
        tiempo_transcurrido_ms:
          Date.now() - inicio,
        maximo_registros: maximoRegistros,
        tiempo_maximo_ms: tiempoMaximoMs,
      };
    },
  };
}


module.exports = {
  diagnosticarPromesasVencidas,
  vencerPromesa,
  procesarPromesasVencidas,
  consultarLotePromesasVencidas,
  crearControlDeCiclo,
};
