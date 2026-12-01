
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
      servicio_id: i + 1000,
      estado: "VIGENTE",
      fecha_limite: "2026-11-01 23:59:59",
    })
  );

  const procesados = [];
  const lotes = [];

  async function consultarLoteSimulado({
    limite,
    cursor,
  }) {
    const disponibles = registros.filter((p) => {
      if (!cursor) return true;

      return (
        p.fecha_limite > cursor.fecha_limite ||
        (
          p.fecha_limite === cursor.fecha_limite &&
          p.id > cursor.id
        )
      );
    });

    const promesas = disponibles.slice(0, limite);

    lotes.push(promesas.length);

    return {
      cantidad: promesas.length,
      promesas,
      siguienteCursor: promesas.length
        ? {
            fecha_limite:
              promesas[promesas.length - 1].fecha_limite,
            id: promesas[promesas.length - 1].id,
          }
        : null,
    };
  }

  async function procesarUnaSimulada(id) {
    procesados.push(id);

    if (id === 75 || id === 125) {
      throw new Error("Error simulado");
    }

    return {
      id,
      procesada: true,
    };
  }

  console.log(
    "Iniciando prueba con 250 registros ficticios..."
  );

  const resultado = await procesarPromesasVencidas({
    consultarLote: consultarLoteSimulado,
    procesarUna: procesarUnaSimulada,
  });

  assert.equal(resultado.revisadas, 200);
  assert.equal(resultado.procesadas, 198);
  assert.equal(resultado.errores, 2);
  assert.equal(resultado.omitidas, 0);
  assert.equal(resultado.lotes, 4);

  assert.equal(new Set(procesados).size, 200);

  assert.deepEqual(
    lotes,
    [50, 50, 50, 50]
  );

  assert.equal(resultado.ultimo_cursor.id, 200);
  assert.equal(resultado.hay_mas_posibles, true);

  console.log("");
  console.log("PRUEBA MASIVA APROBADA");
  console.log("Registros simulados:", registros.length);
  console.log("Registros revisados:", resultado.revisadas);
  console.log("Procesadas:", resultado.procesadas);
  console.log("Errores simulados:", resultado.errores);
  console.log("Lotes consultados:", resultado.lotes);
  console.log("Tamaños de lotes:", lotes);
  console.log("Último cursor:", resultado.ultimo_cursor);
  console.log("Sin modificaciones en MariaDB");
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error);
  process.exitCode = 1;
});
