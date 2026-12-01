
"use strict";

const assert = require("node:assert/strict");

const {
  procesarPromesasVencidas,
} = require("../../src/services/PromesasPago/vencimientoPromesasService");

async function main() {
  const registros = Array.from(
    { length: 250 },
    (_, i) => ({
      id: i + 1,
      fecha_limite: "2026-11-01 23:59:59",
    })
  );

  let tiempoSimulado = 0;
  const procesados = [];

  function crearControlSimulado({
    maximoRegistros,
    tiempoMaximoMs,
  }) {
    return {
      puedeContinuar(cantidad) {
        return (
          cantidad < maximoRegistros &&
          tiempoSimulado < tiempoMaximoMs
        );
      },

      estado(cantidad) {
        return {
          procesados: cantidad,
          tiempoTranscurridoMs: tiempoSimulado,
          maximoRegistros,
          tiempoMaximoMs,
        };
      },
    };
  }

  async function consultarLoteSimulado({
    limite,
    cursor,
  }) {
    const disponibles = registros.filter(
      (p) => !cursor || p.id > cursor.id
    );

    const promesas = disponibles.slice(0, limite);

    return {
      cantidad: promesas.length,
      promesas,
    };
  }

  async function procesarUnaSimulada(id) {
    procesados.push(id);

    // Cada promesa consume 1 segundo simulado.
    tiempoSimulado += 1000;

    return {
      id,
      procesada: true,
    };
  }

  const resultado = await procesarPromesasVencidas({
    consultarLote: consultarLoteSimulado,
    procesarUna: procesarUnaSimulada,
    crearControl: crearControlSimulado,
  });

  assert.equal(resultado.revisadas, 30);
  assert.equal(resultado.procesadas, 30);
  assert.equal(resultado.errores, 0);
  assert.equal(resultado.ultimo_cursor.id, 30);
  assert.equal(resultado.hay_mas_posibles, true);

  assert.deepEqual(
    procesados,
    Array.from({ length: 30 }, (_, i) => i + 1)
  );

  console.log("PRUEBA DE LÍMITE TEMPORAL APROBADA");
  console.log("Registros disponibles:", registros.length);
  console.log("Registros procesados:", resultado.procesadas);
  console.log("Tiempo simulado:", tiempoSimulado, "ms");
  console.log("Último cursor:", resultado.ultimo_cursor);
  console.log("Hay más posibles:", resultado.hay_mas_posibles);
  console.log("Sin modificaciones en MariaDB");
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error);
  process.exitCode = 1;
});
