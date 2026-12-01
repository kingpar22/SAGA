
"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const mysql = require("mysql2/promise");

const BASE_PRUEBAS = "sagav3_pruebas";
const PROMESA_ID = 1;
const SERVICIO_ID = 1;

function configuracion() {
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: BASE_PRUEBAS,
    connectTimeout: 10000,
  };
}

async function vencerSimultaneamente(nombre) {
  let conexion;
  let transaccionIniciada = false;

  try {
    conexion = await mysql.createConnection(
      configuracion()
    );

    const [base] = await conexion.query(
      "SELECT DATABASE() AS nombre"
    );

    assert.equal(base[0].nombre, BASE_PRUEBAS);

    await conexion.beginTransaction();
    transaccionIniciada = true;

    // Mismo orden de bloqueos que el servicio real.
    const [servicios] = await conexion.query(
      `SELECT id
       FROM servicios_prueba
       WHERE id = ?
       FOR UPDATE`,
      [SERVICIO_ID]
    );

    assert.equal(servicios.length, 1);

    const [promesas] = await conexion.query(
      `SELECT id, estado
       FROM promesas_pago_prueba
       WHERE id = ?
       FOR UPDATE`,
      [PROMESA_ID]
    );

    assert.equal(promesas.length, 1);

    if (promesas[0].estado !== "VIGENTE") {
      await conexion.rollback();
      transaccionIniciada = false;

      return {
        conexion: nombre,
        procesada: false,
        motivo: "La promesa ya no está VIGENTE",
      };
    }

    const [resultado] = await conexion.query(
      `UPDATE promesas_pago_prueba
       SET estado = 'VENCIDA'
       WHERE id = ?
         AND estado = 'VIGENTE'
         AND fecha_limite < NOW()`,
      [PROMESA_ID]
    );

    assert.equal(resultado.affectedRows, 1);

    await conexion.commit();
    transaccionIniciada = false;

    return {
      conexion: nombre,
      procesada: true,
    };

  } catch (error) {
    if (conexion && transaccionIniciada) {
      await conexion.rollback();
    }

    throw error;

  } finally {
    if (conexion) {
      await conexion.end();
    }
  }
}

async function main() {
  // Protección contra ejecutar sobre la base principal.
  if (
    !process.env.DB_NAME ||
    process.env.DB_NAME === BASE_PRUEBAS
  ) {
    throw new Error(
      "Configuración principal inesperada"
    );
  }

  const verificacion = await mysql.createConnection(
    configuracion()
  );

  try {
    const [filas] = await verificacion.query(
      `SELECT id, servicio_id, estado, fecha_limite
       FROM promesas_pago_prueba
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.equal(filas.length, 1);
    assert.equal(filas[0].servicio_id, SERVICIO_ID);
    assert.equal(filas[0].estado, "VIGENTE");

    const [fecha] = await verificacion.query(
      `SELECT fecha_limite < NOW() AS vencida
       FROM promesas_pago_prueba
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.equal(Number(fecha[0].vencida), 1);

  } finally {
    await verificacion.end();
  }

  console.log(
    "Iniciando dos transacciones simultáneas..."
  );

  const resultados = await Promise.all([
    vencerSimultaneamente("CONEXION_A"),
    vencerSimultaneamente("CONEXION_B"),
  ]);

  const exitosas = resultados.filter(
    (r) => r.procesada
  );

  const omitidas = resultados.filter(
    (r) => !r.procesada
  );

  assert.equal(exitosas.length, 1);
  assert.equal(omitidas.length, 1);

  const consultaFinal = await mysql.createConnection(
    configuracion()
  );

  try {
    const [filas] = await consultaFinal.query(
      `SELECT estado
       FROM promesas_pago_prueba
       WHERE id = ?`,
      [PROMESA_ID]
    );

    assert.equal(filas[0].estado, "VENCIDA");

  } finally {
    await consultaFinal.end();
  }

  console.log("Resultados:", resultados);
  console.log("");
  console.log("PRUEBA DE CONCURRENCIA APROBADA");
  console.log("Transacciones exitosas:", exitosas.length);
  console.log("Transacciones omitidas:", omitidas.length);
  console.log("Estado final: VENCIDA");
  console.log("Base utilizada:", BASE_PRUEBAS);
  console.log("Sin modificaciones en sagav3");
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
