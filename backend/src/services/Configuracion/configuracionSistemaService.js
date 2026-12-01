"use strict";

const pool = require("../../config/database");

const DEFAULTS = {
  dia_corte_default: 1,
  dias_gracia_default: 0,
  generacion_automatica_facturas: false,
  promesas_pago_habilitadas: true,
  max_promesas_pago: 1,
  max_dias_prorroga: 30,
  max_meses_prorroga: 6,
  dias_despues_corte: 2,
  hora_ejecucion_cortes: "08:00",
  omitir_dias_festivos: true,
  limite_suspensiones_masivas: 100,
  suspension_automatica: false,
  reactivacion_automatica: false,
  cortes_reales_activos: false,
  sesion_minutos_inactividad: 60,
  intentos_login_maximos: 5,
  mikrotik_timeout_ms: 5000,
  automatizaciones_modo_mantenimiento: false,
};

function parsearValor(valor, tipo) {
  if (valor === null || valor === undefined) return null;
  if (tipo === "BOOLEAN") return String(valor).toLowerCase() === "true";
  if (tipo === "INTEGER") {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }
  return String(valor);
}

/**
 * Obtiene las reglas globales activas desde configuraciones_sistema y datos_empresa.
 */
async function obtenerReglasOperacion(conexion = pool) {
  const reglas = { ...DEFAULTS, zona_horaria: "America/Mexico_City" };

  const [filasConfig] = await conexion.query(
    `SELECT clave, valor, tipo
     FROM configuraciones_sistema
     WHERE zona_id IS NULL`
  );

  for (const fila of filasConfig) {
    if (Object.hasOwn(reglas, fila.clave)) {
      const parsed = parsearValor(fila.valor, fila.tipo);
      if (parsed !== null) {
        reglas[fila.clave] = parsed;
      }
    }
  }

  const [filasEmpresa] = await conexion.query(
    `SELECT zona_horaria
     FROM datos_empresa
     WHERE activo = 1
     ORDER BY id ASC
     LIMIT 1`
  );

  if (filasEmpresa.length && filasEmpresa[0].zona_horaria) {
    reglas.zona_horaria = filasEmpresa[0].zona_horaria;
  }

  return reglas;
}

module.exports = {
  obtenerReglasOperacion,
  DEFAULTS,
};