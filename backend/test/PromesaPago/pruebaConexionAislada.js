
"use strict";

require("dotenv").config();

const mysql = require("mysql2/promise");

async function main() {
  let conexion;

  try {
    const basePruebas = "sagav3_pruebas";

    if (process.env.DB_NAME === basePruebas) {
      throw new Error(
        "La configuración principal no debe apuntar a la base de pruebas"
      );
    }

    conexion = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,

      // Base aislada, nunca DB_NAME.
      database: basePruebas,
    });

    const [filas] = await conexion.query(
      "SELECT DATABASE() AS base_actual"
    );

    if (filas[0]?.base_actual !== basePruebas) {
      throw new Error(
        "La conexión no apunta a la base de pruebas"
      );
    }

    const [tablas] = await conexion.query(
      `SELECT TABLE_NAME AS tabla
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ?
         AND TABLE_NAME IN (
           'servicios_prueba',
           'promesas_pago_prueba'
         )
       ORDER BY TABLE_NAME`,
      [basePruebas]
    );

    if (tablas.length !== 2) {
      throw new Error(
        "No se encontraron las dos tablas de prueba"
      );
    }

    console.log("CONEXIÓN AISLADA APROBADA");
    console.log("Base conectada:", filas[0].base_actual);
    console.log("Tablas verificadas:", tablas.map(t => t.tabla));
    console.log("Sin modificaciones en MariaDB");

  } finally {
    if (conexion) {
      await conexion.end();
    }
  }
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error.message);
  process.exitCode = 1;
});
