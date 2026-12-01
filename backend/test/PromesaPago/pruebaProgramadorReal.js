
"use strict";

const assert = require("node:assert/strict");

const {
  crearProgramadorVencimiento,
} = require("../../src/services/PromesasPago/programadorVencimientoPromesas");

async function probar() {
  let liberarProcesamiento;

  let llamadas = 0;

  const bloqueo = new Promise((resolve) => {
    liberarProcesamiento = resolve;
  });

  // Procesador simulado: NO utiliza MariaDB.
  const procesadorSimulado = async () => {
    llamadas++;

    await bloqueo;

    return {
      detectadas: 0,
      procesadas: 0,
      errores: 0,
      resultados: [],
    };
  };

  const programador = crearProgramadorVencimiento({
    procesar: procesadorSimulado,
    intervaloMs: 60000,
  });

  console.log("1. Iniciando primera ejecución");

  const primera =
    programador.ejecutarCicloVencimiento();

  assert.equal(
    programador.estadoProgramadorVencimiento()
      .ejecutando,
    true
  );

  console.log("2. Intentando segunda ejecución");

  const segunda =
    await programador.ejecutarCicloVencimiento();

  assert.equal(segunda.omitido, true);
  assert.equal(llamadas, 1);

  console.log("3. Solicitando detención");

  let detencionTerminada = false;

  const detencion =
    programador.detenerProgramadorVencimiento()
      .then(() => {
        detencionTerminada = true;
      });

  await Promise.resolve();

  assert.equal(detencionTerminada, false);

  console.log(
    "4. Comprobando que la detención espera"
  );

  assert.equal(
    programador.estadoProgramadorVencimiento()
      .deteniendo,
    true
  );

  console.log("5. Liberando primera ejecución");

  liberarProcesamiento();

  const resultadoPrimera = await primera;

  await detencion;

  assert.equal(resultadoPrimera.omitido, false);
  assert.equal(detencionTerminada, true);
  assert.equal(llamadas, 1);

  const estadoFinal =
    programador.estadoProgramadorVencimiento();

  assert.equal(estadoFinal.iniciado, false);
  assert.equal(estadoFinal.ejecutando, false);
  assert.equal(estadoFinal.deteniendo, true);

  const tercera =
    await programador.ejecutarCicloVencimiento();

  assert.equal(tercera.omitido, true);
  assert.equal(llamadas, 1);

  console.log("");
  console.log("PRUEBAS APROBADAS");
  console.log("Sin ejecuciones simultáneas");
  console.log("Detención segura verificada");
  console.log("Sin consultas ni cambios en MariaDB");
}

probar().catch((error) => {
  console.error("PRUEBA FALLIDA:", error);
  process.exitCode = 1;
});
