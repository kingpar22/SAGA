
"use strict";

require("dotenv").config();

const mysql = require("mysql2/promise");

const {
  procesarPromesasVencidas,
  consultarLotePromesasVencidas,
  vencerPromesa,
} = require("../../src/services/PromesasPago/vencimientoPromesasService");

const BASE_PRUEBAS = "sagav3_pruebas";
const PROMESA_PRUEBA_ID = 2;

async function ejecutarPrueba() {
  let poolPruebas;

  try {
    // La base de pruebas se fija explícitamente.
    // No se utiliza DB_NAME del archivo .env.
    poolPruebas = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: BASE_PRUEBAS,
      connectionLimit: 2,
      waitForConnections: true,
    });

    const [[identidad]] = await poolPruebas.query(
      "SELECT DATABASE() AS base_actual"
    );

    if (identidad.base_actual !== BASE_PRUEBAS) {
      throw new Error("SEGURIDAD: base de datos incorrecta");
    }

    const [[promesaAntes]] = await poolPruebas.query(
      `SELECT id, estado, fecha_limite
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_PRUEBA_ID]
    );

    if (!promesaAntes || promesaAntes.estado !== "VIGENTE") {
      throw new Error(
        "La promesa de prueba no está en estado VIGENTE"
      );
    }

    const [[auditoriasAntes]] = await poolPruebas.query(
      `SELECT COUNT(*) AS total
       FROM auditoria
       WHERE entidad = 'promesas_pago'
         AND entidad_id = ?
         AND accion = 'PROMESA_VENCIDA'`,
      [PROMESA_PRUEBA_ID]
    );

    if (Number(auditoriasAntes.total) !== 0) {
      throw new Error(
        "La promesa de prueba ya tiene auditorías"
      );
    }

    // Ambas operaciones reciben exclusivamente
    // el pool de sagav3_pruebas.
    const consultarLoteAislado = (opciones) =>
      consultarLotePromesasVencidas({
        ...opciones,
        poolConexion: poolPruebas,
      });

    const procesarUnaAislada = (id) => {
  if (Number(id) !== PROMESA_PRUEBA_ID) {
    throw new Error(
      "SEGURIDAD: intento de procesar una promesa no autorizada"
    );
  }

  return vencerPromesa(id, {
    poolConexion: poolPruebas,
  });
};

    // Protección adicional: limitar la consulta
    // exclusivamente a la promesa de prueba ID 2.
    const consultarSoloPromesaPrueba = async (opciones) => {
      const lote = await consultarLoteAislado(opciones);

      const otrasPromesas = lote.promesas.filter(
        (promesa) => Number(promesa.id) !== PROMESA_PRUEBA_ID
      );

      if (otrasPromesas.length > 0) {
        throw new Error(
          "SEGURIDAD: se detectaron otras promesas elegibles"
        );
      }

      return lote;
    };

    console.log("Base verificada:", identidad.base_actual);
    console.log("Promesa de prueba:", PROMESA_PRUEBA_ID);

    const resultado = await procesarPromesasVencidas({
      consultarLote: consultarSoloPromesaPrueba,
      procesarUna: procesarUnaAislada,
    });

    const [[promesaDespues]] = await poolPruebas.query(
      `SELECT estado
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_PRUEBA_ID]
    );

    const [[auditoriasDespues]] = await poolPruebas.query(
      `SELECT COUNT(*) AS total
       FROM auditoria
       WHERE entidad = 'promesas_pago'
         AND entidad_id = ?
         AND accion = 'PROMESA_VENCIDA'
         AND resultado = 'EXITOSO'`,
      [PROMESA_PRUEBA_ID]
    );

    if (
      resultado.procesadas !== 1 ||
      resultado.errores !== 0 ||
      promesaDespues.estado !== "VENCIDA" ||
      Number(auditoriasDespues.total) !== 1
    ) {
      throw new Error(
        "La prueba integrada no produjo el resultado esperado"
      );
    }

    console.log("PRUEBA INTEGRADA APROBADA");
    console.log("Promesas procesadas:", resultado.procesadas);
    console.log("Errores:", resultado.errores);
    console.log("Estado final:", promesaDespues.estado);
    console.log(
      "Auditorías registradas:",
      auditoriasDespues.total
    );
    console.log("Base utilizada:", BASE_PRUEBAS);
  } finally {
    if (poolPruebas) {
      await poolPruebas.end();
    }
  }
}

ejecutarPrueba().catch((error) => {
  console.error("PRUEBA INTEGRADA FALLIDA:", error.message);
  process.exitCode = 1;
});
