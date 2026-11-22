
"use strict";

const fs = require("fs");
const path = require("path");

const {
  simularCortesMasivos,
} = require("../services/cortes/corteMasivoService");

const HABILITADO =
  process.env.SAGA_SIMULACION_CORTES_AUTO === "true";

const HORA =
  process.env.SAGA_SIMULACION_CORTES_HORA || "03:00";

const INTERVALO_MS = 60 * 1000;

const DIRECTORIO = path.join(
  process.cwd(),
  "logs"
);

const ARCHIVO = path.join(
  DIRECTORIO,
  "simulaciones-cortes.jsonl"
);

let temporizador = null;
let ejecutando = false;
let ultimaFechaEjecutada = null;

function fechaLocal() {
  const ahora = new Date();

  const partes = new Intl.DateTimeFormat(
    "en-CA",
    {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(ahora);

  const obtener = (tipo) =>
    partes.find((p) => p.type === tipo)?.value;

  return [
    obtener("year"),
    obtener("month"),
    obtener("day"),
  ].join("-");
}

function horaLocal() {
  return new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "America/Mexico_City",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
  }).format(new Date());
}

function registrar(resultado) {
  fs.mkdirSync(DIRECTORIO, {
    recursive: true,
  });

  fs.appendFileSync(
    ARCHIVO,
    JSON.stringify(resultado) + "\n",
    "utf8"
  );
}

function yaEjecutadoHoy(fecha) {
  if (ultimaFechaEjecutada === fecha) {
    return true;
  }

  if (!fs.existsSync(ARCHIVO)) {
    return false;
  }

  const lineas = fs
    .readFileSync(ARCHIVO, "utf8")
    .trim()
    .split("\n");

  return lineas.some((linea) => {
    try {
      const registro = JSON.parse(linea);

      return (
        registro.fecha_programada === fecha &&
        registro.estado === "COMPLETADO"
      );
    } catch {
      return false;
    }
  });
}

async function ejecutarSimulacionProgramada() {
  if (!HABILITADO || ejecutando) {
    return;
  }

  const fecha = fechaLocal();

  if (yaEjecutadoHoy(fecha)) {
    return;
  }

  ejecutando = true;

  const inicio = new Date();

  let revisados = 0;
  let candidatos = 0;
  let excluidos = 0;
  let desplazamiento = 0;
  let lotes = 0;

  try {
    while (true) {
      const resultado =
        await simularCortesMasivos({
          limite: 100,
          desplazamiento,
        });

      revisados += resultado.revisados;
      candidatos += resultado.candidatos;
      excluidos += resultado.excluidos;

      lotes++;

      if (
        resultado.siguiente_desplazamiento === null
      ) {
        break;
      }

      desplazamiento =
        resultado.siguiente_desplazamiento;
    }

    registrar({
      tipo: "SIMULACION_CORTES",
      estado: "COMPLETADO",
      fecha_programada: fecha,
      inicio: inicio.toISOString(),
      fin: new Date().toISOString(),
      revisados,
      candidatos,
      excluidos,
      lotes,
      cortes_reales: 0,
    });

    ultimaFechaEjecutada = fecha;

    console.log(
      `[SAGA CORTES] Simulación completada: ` +
      `${revisados} revisados, ` +
      `${candidatos} candidatos.`
    );
  } catch (error) {
    try {
      registrar({
        tipo: "SIMULACION_CORTES",
        estado: "ERROR",
        fecha_programada: fecha,
        inicio: inicio.toISOString(),
        fin: new Date().toISOString(),
        revisados,
        candidatos,
        excluidos,
        mensaje: error.message,
        cortes_reales: 0,
      });
    } catch (errorRegistro) {
      console.error(
        "[SAGA CORTES] Error al registrar:",
        errorRegistro
      );
    }

    console.error(
      "[SAGA CORTES] Falló la simulación:",
      error
    );
  } finally {
    ejecutando = false;
  }
}

function iniciarProgramadorCortes() {
  if (!HABILITADO) {
    console.log(
      "[SAGA CORTES] Automatización desactivada."
    );
    return;
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(HORA)) {
    console.error(
      "[SAGA CORTES] Hora inválida. Programador desactivado."
    );
    return;
  }

  if (temporizador) {
    return;
  }

  console.log(
    `[SAGA CORTES] Simulación diaria programada a las ${HORA}.`
  );

  const revisarHorario = () => {
    if (horaLocal() >= HORA) {
      ejecutarSimulacionProgramada().catch(
        console.error
      );
    }
  };

  temporizador = setInterval(
    revisarHorario,
    INTERVALO_MS
  );

  revisarHorario();
}

function detenerProgramadorCortes() {
  if (temporizador) {
    clearInterval(temporizador);
    temporizador = null;
  }
}

module.exports = {
  iniciarProgramadorCortes,
  detenerProgramadorCortes,
};
