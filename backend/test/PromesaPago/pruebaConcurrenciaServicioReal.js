
"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const mysql = require("mysql2/promise");

const {
  vencerPromesa,
} = require("../../src/services/PromesasPago/vencimientoPromesasService");

const BASE_PRUEBAS = "sagav3_pruebas";
const PROMESA_ID = 1;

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
    connectionLimit: 3,
    waitForConnections: true,
  });

  try {
    const [[base]] = await poolPruebas.query(
      "SELECT DATABASE() AS nombre"
    );

    assert.equal(base.nombre, BASE_PRUEBAS);

    const [[promesaInicial]] = await poolPruebas.query(
      `SELECT id, servicio_id, estado
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.ok(promesaInicial);
    assert.equal(Number(promesaInicial.servicio_id), 1);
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

    console.log("Base verificada:", base.nombre);
    console.log("Iniciando dos llamadas simultáneas...");

    const resultados = await Promise.all([
      vencerPromesa(PROMESA_ID, {
        poolConexion: poolPruebas,
      }),
      vencerPromesa(PROMESA_ID, {
        poolConexion: poolPruebas,
      }),
    ]);

    const exitosas = resultados.filter(
      (resultado) => resultado.procesada === true
    );

    const omitidas = resultados.filter(
      (resultado) => resultado.procesada === false
    );

    assert.equal(exitosas.length, 1);
    assert.equal(omitidas.length, 1);

    const [[promesaFinal]] = await poolPruebas.query(
      `SELECT estado
       FROM promesas_pago
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.equal(promesaFinal.estado, "VENCIDA");

    const [[auditoriaFinal]] = await poolPruebas.query(
      `SELECT COUNT(*) AS total
       FROM auditoria
       WHERE accion = 'PROMESA_VENCIDA'
         AND entidad = 'promesas_pago'
         AND entidad_id = ?`,
      [PROMESA_ID]
    );

    assert.equal(Number(auditoriaFinal.total), 1);

    console.log("Resultados:", resultados);
    console.log("");
    console.log("PRUEBA DEL SERVICIO REAL APROBADA");
    console.log("Actualizaciones exitosas:", exitosas.length);
    console.log("Operaciones omitidas:", omitidas.length);
    console.log("Auditorías registradas:", auditoriaFinal.total);
    console.log("Estado final:", promesaFinal.estado);
    console.log("Base utilizada:", BASE_PRUEBAS);

  } finally {
    await poolPruebas.end();
  }
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
