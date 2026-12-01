
"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const mysql = require("mysql2/promise");

const {
  vencerPromesa,
} = require("../../src/services/PromesasPago/vencimientoPromesasService");

const BASE_PRUEBAS = "sagav3_pruebas";
const PROMESA_ID = 2;

async function main() {
  if (
    !process.env.DB_NAME ||
    process.env.DB_NAME === BASE_PRUEBAS
  ) {
    throw new Error(
      "Configuración principal inesperada"
    );
  }

  const poolPruebas = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: BASE_PRUEBAS,
    connectionLimit: 2,
    waitForConnections: true,
  });

  let falloSimulado = false;

  try {
    const [[base]] = await poolPruebas.query(
      "SELECT DATABASE() AS nombre"
    );

    assert.equal(base.nombre, BASE_PRUEBAS);

    const [[promesaInicial]] = await poolPruebas.query(
      `SELECT estado
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.ok(promesaInicial);
    assert.equal(promesaInicial.estado, "VIGENTE");

    const [[auditoriaInicial]] = await poolPruebas.query(
      `SELECT COUNT(*) AS total
       FROM auditoria
       WHERE accion = 'PROMESA_VENCIDA'
         AND entidad = 'promesas_pago'
         AND entidad_id = ?`,
      [PROMESA_ID]
    );

    assert.equal(Number(auditoriaInicial.total), 0);

    // Adaptador que intercepta únicamente el INSERT
    // de auditoría dentro de la conexión de prueba.
    const poolConFallo = {
      async getConnection() {
        const conexion = await poolPruebas.getConnection();

        const queryOriginal = conexion.query.bind(conexion);

        return {
          beginTransaction: () =>
            conexion.beginTransaction(),

          commit: () => conexion.commit(),

          rollback: () => conexion.rollback(),

          release: () => conexion.release(),

          async query(sql, parametros) {
            if (
              typeof sql === "string" &&
              /^\s*INSERT\s+INTO\s+auditoria\b/i.test(sql)
            ) {
              falloSimulado = true;

              throw new Error(
                "FALLO_SIMULADO_AUDITORIA"
              );
            }

            return queryOriginal(sql, parametros);
          },
        };
      },
    };

    let errorEsperado = false;

    try {
      await vencerPromesa(PROMESA_ID, {
        poolConexion: poolConFallo,
      });

    } catch (error) {
      if (
        error.message === "FALLO_SIMULADO_AUDITORIA"
      ) {
        errorEsperado = true;
      } else {
        throw error;
      }
    }

    assert.equal(falloSimulado, true);
    assert.equal(errorEsperado, true);

    const [[promesaFinal]] = await poolPruebas.query(
      `SELECT estado
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_ID]
    );

    const [[auditoriaFinal]] = await poolPruebas.query(
      `SELECT COUNT(*) AS total
       FROM auditoria
       WHERE accion = 'PROMESA_VENCIDA'
         AND entidad = 'promesas_pago'
         AND entidad_id = ?`,
      [PROMESA_ID]
    );

    assert.equal(promesaFinal.estado, "VIGENTE");
    assert.equal(Number(auditoriaFinal.total), 0);

    console.log("");
    console.log("PRUEBA DE ROLLBACK APROBADA");
    console.log("Fallo simulado:", falloSimulado);
    console.log("Error esperado detectado:", errorEsperado);
    console.log("Estado final:", promesaFinal.estado);
    console.log("Auditorías registradas:", auditoriaFinal.total);
    console.log("Base utilizada:", BASE_PRUEBAS);

  } finally {
    await poolPruebas.end();
  }
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
