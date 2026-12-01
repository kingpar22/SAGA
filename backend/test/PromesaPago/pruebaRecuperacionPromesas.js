
"use strict";

const assert = require("node:assert/strict");

const {
  procesarPromesasVencidas,
} = require("../../src/services/PromesasPago/vencimientoPromesasService");

async function main() {
  const FECHA = "2026-11-01 23:59:59";

  // 250 promesas ficticias.
  const promesas = Array.from(
    { length: 250 },
    (_, i) => ({
      id: i + 1,
      servicio_id: i + 1000,
      estado: "VIGENTE",
      fecha_limite: FECHA,
    })
  );

  const intentos = new Map();
  const fallosTemporales = new Set([75, 125]);

  let cicloActual = 0;

  async function consultarLoteSimulado({
    limite,
    cursor,
  }) {
    const disponibles = promesas
      .filter((p) => p.estado === "VIGENTE")
      .filter((p) => {
        if (!cursor) return true;

        return (
          p.fecha_limite > cursor.fecha_limite ||
          (
            p.fecha_limite === cursor.fecha_limite &&
            p.id > cursor.id
          )
        );
      })
      .sort(
        (a, b) =>
          a.fecha_limite.localeCompare(b.fecha_limite) ||
          a.id - b.id
      );

    const lote = disponibles.slice(0, limite);

    return {
      cantidad: lote.length,
      promesas: lote.map((p) => ({ ...p })),
      siguienteCursor: lote.length
        ? {
            fecha_limite:
              lote[lote.length - 1].fecha_limite,
            id: lote[lote.length - 1].id,
          }
        : null,
    };
  }

  async function procesarUnaSimulada(id) {
    intentos.set(
      id,
      (intentos.get(id) || 0) + 1
    );

    // Fallan solo en el primer ciclo.
    if (
      cicloActual === 1 &&
      fallosTemporales.has(id)
    ) {
      throw new Error(
        "Fallo temporal simulado"
      );
    }

    const promesa = promesas.find(
      (p) => p.id === id
    );

    if (!promesa || promesa.estado !== "VIGENTE") {
      return {
        id,
        procesada: false,
        motivo: "Ya procesada",
      };
    }

    promesa.estado = "VENCIDA";

    return {
      id,
      procesada: true,
    };
  }

  // =========================================
  // PRIMER CICLO
  // =========================================

  cicloActual = 1;

  console.log("Ejecutando primer ciclo...");

  const primero = await procesarPromesasVencidas({
    consultarLote: consultarLoteSimulado,
    procesarUna: procesarUnaSimulada,
  });

  assert.equal(primero.revisadas, 200);
  assert.equal(primero.procesadas, 198);
  assert.equal(primero.errores, 2);
  assert.equal(primero.lotes, 4);

  const pendientesPrimerCiclo = promesas
    .filter((p) => p.estado === "VIGENTE")
    .map((p) => p.id);

  assert.equal(pendientesPrimerCiclo.length, 52);
  assert(pendientesPrimerCiclo.includes(75));
  assert(pendientesPrimerCiclo.includes(125));

  console.log("Primer ciclo:", {
    revisadas: primero.revisadas,
    procesadas: primero.procesadas,
    errores: primero.errores,
    pendientes: pendientesPrimerCiclo.length,
  });

  // =========================================
  // SEGUNDO CICLO
  // =========================================

  cicloActual = 2;

  console.log("Ejecutando segundo ciclo...");

  const segundo = await procesarPromesasVencidas({
    consultarLote: consultarLoteSimulado,
    procesarUna: procesarUnaSimulada,
  });

  assert.equal(segundo.revisadas, 52);
  assert.equal(segundo.procesadas, 52);
  assert.equal(segundo.errores, 0);
  assert.equal(segundo.omitidas, 0);

  const pendientesFinales = promesas.filter(
    (p) => p.estado === "VIGENTE"
  );

  assert.equal(pendientesFinales.length, 0);

  // Las dos promesas fallidas se reintentaron.
  assert.equal(intentos.get(75), 2);
  assert.equal(intentos.get(125), 2);

  // Las demás no se procesaron dos veces.
  for (const promesa of promesas) {
    if (!fallosTemporales.has(promesa.id)) {
      assert.equal(
        intentos.get(promesa.id),
        1,
        `La promesa ${promesa.id} se reprocesó`
      );
    }
  }

  console.log("Segundo ciclo:", {
    revisadas: segundo.revisadas,
    procesadas: segundo.procesadas,
    errores: segundo.errores,
    pendientes: pendientesFinales.length,
  });

  console.log("");
  console.log("PRUEBA DE RECUPERACIÓN APROBADA");
  console.log("250 promesas ficticias vencidas");
  console.log("2 errores temporales recuperados");
  console.log("0 promesas pendientes");
  console.log("Sin reprocesamiento indebido");
  console.log("Sin modificaciones en MariaDB");
}

main().catch((error) => {
  console.error("PRUEBA FALLIDA:", error);
  process.exitCode = 1;
});
