
"use strict";

const {
  procesarPromesasVencidas,
} = require("./vencimientoPromesasService");

const INTERVALO_MS = 60 * 1000;

// ======================================================
// FÁBRICA DE PROGRAMADORES
// Permite pruebas aisladas sin ejecutar MariaDB.
// ======================================================

function crearProgramadorVencimiento({
  procesar = procesarPromesasVencidas,
  intervaloMs = INTERVALO_MS,
} = {}) {
  if (typeof procesar !== "function") {
    throw new TypeError(
      "El procesador debe ser una función"
    );
  }

  if (
    !Number.isSafeInteger(intervaloMs) ||
    intervaloMs <= 0
  ) {
    throw new RangeError(
      "El intervalo debe ser un entero positivo"
    );
  }

  let temporizador = null;
  let ejecucionActual = null;
  let deteniendo = false;

  // ====================================================
  // EJECUTAR UN CICLO
  // ====================================================

  function ejecutarCicloVencimiento() {
    if (deteniendo) {
      return Promise.resolve({
        omitido: true,
        motivo: "Programador en proceso de detención",
      });
    }

    if (ejecucionActual !== null) {
      return Promise.resolve({
        omitido: true,
        motivo: "Ya existe una ejecución en curso",
      });
    }

    const tarea = (async () => {
      const inicio = Date.now();

      try {
        const resultado = await procesar();

        if (
          !resultado ||
          typeof resultado !== "object"
        ) {
          throw new Error(
            "El procesador devolvió un resultado inválido"
          );
        }

        const duracionMs = Date.now() - inicio;

        if (
          resultado.procesadas > 0 ||
          resultado.errores > 0
        ) {
          console.log(
            "[PROMESAS] Ciclo de vencimiento:",
            {
              detectadas: resultado.detectadas,
              procesadas: resultado.procesadas,
              errores: resultado.errores,
              duracion_ms: duracionMs,
            }
          );
        }

        return {
          omitido: false,
          duracion_ms: duracionMs,
          ...resultado,
        };
      } catch (error) {
        console.error(
          "[PROMESAS] Error en ciclo de vencimiento:",
          error
        );

        return {
          omitido: false,
          error: error.message,
        };
      }
    })();

    // El resultado de la ejecución se conserva hasta
    // que el ciclo termina y se libera su referencia.
    const seguimiento = tarea.then((resultado) => {
      if (ejecucionActual === seguimiento) {
        ejecucionActual = null;
      }

      return resultado;
    });

    ejecucionActual = seguimiento;

    return seguimiento;
  }

  // ====================================================
  // INICIAR
  // ====================================================

  function iniciarProgramadorVencimiento() {
    if (temporizador || deteniendo) {
      return false;
    }

    temporizador = setInterval(() => {
      void ejecutarCicloVencimiento();
    }, intervaloMs);

    console.log(
      `[PROMESAS] Programador iniciado: cada ${intervaloMs} ms`
    );

    return true;
  }

  // ====================================================
  // DETENER Y ESPERAR OPERACIONES ACTIVAS
  // ====================================================

  async function detenerProgramadorVencimiento() {
    deteniendo = true;

    if (temporizador) {
      clearInterval(temporizador);
      temporizador = null;
    }

    const tareaPendiente = ejecucionActual;

    if (tareaPendiente) {
      await tareaPendiente;
    }

    console.log(
      "[PROMESAS] Programador detenido de forma segura"
    );
  }

  // ====================================================
  // ESTADO
  // ====================================================

  function estadoProgramadorVencimiento() {
    return {
      iniciado: temporizador !== null,
      ejecutando: ejecucionActual !== null,
      deteniendo,
      intervalo_ms: intervaloMs,
    };
  }

  return {
    ejecutarCicloVencimiento,
    iniciarProgramadorVencimiento,
    detenerProgramadorVencimiento,
    estadoProgramadorVencimiento,
  };
}

// Instancia principal de SAGA V3.
// Conserva las funciones públicas anteriores.
const programadorPrincipal =
  crearProgramadorVencimiento();

module.exports = {
  ...programadorPrincipal,
  crearProgramadorVencimiento,
};
