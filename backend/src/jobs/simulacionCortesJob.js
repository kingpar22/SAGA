"use strict";

const fs = require("fs");
const path = require("path");
const { simularCortesMasivos } = require("../services/cortes/corteMasivoService");
const { obtenerReglasOperacion } = require("../services/Configuracion/configuracionSistemaService");

const INTERVALO_MS = 60 * 1000;
const DIRECTORIO = path.join(process.cwd(), "logs");
const ARCHIVO = path.join(DIRECTORIO, "simulaciones-cortes.jsonl");

let temporizador = null;
let ejecutando = false;
let ultimaFechaEjecutada = null;

function fechaLocal(zonaHoraria = "America/Mexico_City") {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: zonaHoraria,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const obtener = (tipo) => partes.find((p) => p.type === tipo)?.value;
  return [obtener("year"), obtener("month"), obtener("day")].join("-");
}

function horaLocal(zonaHoraria = "America/Mexico_City") {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zonaHoraria,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

function esDiaInhabil(fechaStr, zonaHoraria) {
  // Verifica domingo en la zona horaria configurada
  const diaSemana = new Intl.DateTimeFormat("en-US", {
    timeZone: zonaHoraria,
    weekday: "short",
  }).format(new Date(`${fechaStr}T12:00:00Z`));
  return diaSemana === "Sun";
}

function registrar(resultado) {
  fs.mkdirSync(DIRECTORIO, { recursive: true });
  fs.appendFileSync(ARCHIVO, JSON.stringify(resultado) + "\n", "utf8");
}

function yaEjecutadoHoy(fecha) {
  if (ultimaFechaEjecutada === fecha) return true;
  if (!fs.existsSync(ARCHIVO)) return false;

  const lineas = fs.readFileSync(ARCHIVO, "utf8").trim().split("\n");
  return lineas.some((linea) => {
    try {
      const registro = JSON.parse(linea);
      return registro.fecha_programada === fecha && registro.estado === "COMPLETADO";
    } catch {
      return false;
    }
  });
}

async function ejecutarSimulacionProgramada(reglas) {
  if (ejecutando) return;

  const fecha = fechaLocal(reglas.zona_horaria);
  if (yaEjecutadoHoy(fecha)) return;

  if (reglas.omitir_dias_festivos && esDiaInhabil(fecha, reglas.zona_horaria)) {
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
    const tamanoLote = Math.min(Math.max(Number(reglas.limite_suspensiones_masivas) || 100, 1), 500);

    while (true) {
      const resultado = await simularCortesMasivos({
        limite: tamanoLote,
        desplazamiento,
      });

      revisados += resultado.revisados;
      candidatos += resultado.candidatos;
      excluidos += resultado.excluidos;
      lotes++;

      if (resultado.siguiente_desplazamiento === null) break;
      desplazamiento = resultado.siguiente_desplazamiento;
    }

    registrar({
      tipo: "SIMULACION_CORTES",
      estado: "COMPLETADO",
      fecha_programada: fecha,
      hora_configurada: reglas.hora_ejecucion_cortes,
      zona_horaria: reglas.zona_horaria,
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
      `[SAGA CORTES] Simulación completada (${reglas.hora_ejecucion_cortes} ${reglas.zona_horaria}): ` +
        `${revisados} revisados, ${candidatos} candidatos.`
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
      console.error("[SAGA CORTES] Error al registrar:", errorRegistro);
    }
    console.error("[SAGA CORTES] Falló la simulación:", error);
  } finally {
    ejecutando = false;
  }
}

function iniciarProgramadorCortes() {
  if (temporizador) return;

  console.log("[SAGA CORTES] Programador dinámico vinculado a Configuración V3 iniciado.");

  const revisarHorario = async () => {
    try {
      const reglas = await obtenerReglasOperacion();

      if (!reglas.suspension_automatica || reglas.automatizaciones_modo_mantenimiento) {
        return;
      }

      const horaProgramada = reglas.hora_ejecucion_cortes || "08:00";
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaProgramada)) return;

      if (horaLocal(reglas.zona_horaria) >= horaProgramada) {
        await ejecutarSimulacionProgramada(reglas);
      }
    } catch (err) {
      console.error("[SAGA CORTES] Error leyendo reglas de configuración:", err.message);
    }
  };

  temporizador = setInterval(revisarHorario, INTERVALO_MS);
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