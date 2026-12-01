"use strict";

// ==========================================
// SAGA V3 - EVALUADOR DE CORTES MASIVOS
// ==========================================

const pool = require("../../config/database");
const { obtenerReglasOperacion } = require("../Configuracion/configuracionSistemaService");

function validarFecha(fecha) {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }
  const fechaUTC = new Date(`${fecha}T00:00:00Z`);
  return (
    !Number.isNaN(fechaUTC.getTime()) &&
    fechaUTC.toISOString().slice(0, 10) === fecha
  );
}

function sumarDias(fecha, dias) {
  if (!validarFecha(fecha) || !Number.isSafeInteger(dias)) {
    return null;
  }
  const resultado = new Date(`${fecha}T00:00:00Z`);
  resultado.setUTCDate(resultado.getUTCDate() + dias);
  return resultado.toISOString().slice(0, 10);
}

function corteDelMes(fecha, diaCorte) {
  if (
    !validarFecha(fecha) ||
    !Number.isInteger(diaCorte) ||
    diaCorte < 1 ||
    diaCorte > 31
  ) {
    return null;
  }
  const [anio, mes] = fecha.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return [
    anio,
    String(mes).padStart(2, "0"),
    String(Math.min(diaCorte, ultimoDia)).padStart(2, "0"),
  ].join("-");
}

function importe(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero * 100) / 100 : 0;
}

function agruparPorServicio(filas) {
  const mapa = new Map();
  for (const fila of filas) {
    const id = Number(fila.servicio_id);
    if (!mapa.has(id)) mapa.set(id, []);
    mapa.get(id).push(fila);
  }
  return mapa;
}

async function simularCortesMasivos({
  limite = 100,
  desplazamiento = 0,
  conexion = pool,
} = {}) {
  if (!Number.isSafeInteger(limite) || limite < 1 || limite > 500) {
    throw new Error("limite debe ser un entero entre 1 y 500");
  }
  if (!Number.isSafeInteger(desplazamiento) || desplazamiento < 0) {
    throw new Error("desplazamiento inválido");
  }

  const reglas = await obtenerReglasOperacion(conexion);

  if (reglas.automatizaciones_modo_mantenimiento) {
    return {
      modo: "MANTENIMIENTO",
      fecha_evaluacion: null,
      revisados: 0,
      candidatos: 0,
      excluidos: 0,
      siguiente_desplazamiento: null,
      mensaje: "Automatizaciones pausadas por modo mantenimiento global.",
      resultados: [],
    };
  }

  const [[reloj]] = await conexion.query(
    `SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hoy`
  );
  const hoy = reloj?.hoy;

  if (!validarFecha(hoy)) {
    throw new Error("La fecha de MariaDB no es válida");
  }

  const [servicios] = await conexion.query(
    `SELECT
       s.id,
       s.cliente_id,
       s.dia_corte,
       s.dias_gracia,
       s.suspension_automatica,
       es.codigo AS estado_codigo
     FROM servicios s
     JOIN estados_servicio es ON es.id = s.estado_servicio_id
     ORDER BY s.id ASC
     LIMIT ? OFFSET ?`,
    [limite, desplazamiento]
  );

  if (servicios.length === 0) {
    return {
      modo: "SIMULACION",
      cortes_reales_activos: reglas.cortes_reales_activos,
      fecha_evaluacion: hoy,
      revisados: 0,
      candidatos: 0,
      excluidos: 0,
      siguiente_desplazamiento: null,
      resultados: [],
    };
  }

  const ids = servicios.map((s) => Number(s.id));
  const marcadores = ids.map(() => "?").join(",");

  const [cargos] = await conexion.query(
    `SELECT
       id,
       servicio_id,
       saldo_pendiente,
       estado,
       periodo,
       DATE_FORMAT(fecha_vencimiento, '%Y-%m-%d') AS fecha_vencimiento
     FROM cargos
     WHERE servicio_id IN (${marcadores})
       AND saldo_pendiente > 0
       AND estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
       AND fecha_vencimiento <= CURDATE()
     ORDER BY servicio_id, fecha_vencimiento, id`,
    ids
  );

  const [promesas] = await conexion.query(
    `SELECT
       servicio_id,
       id,
       estado,
       DATE_FORMAT(fecha_limite, '%Y-%m-%d') AS dia_limite,
       (fecha_limite >= NOW()) AS vigente_en_reloj
     FROM promesas_pago
     WHERE servicio_id IN (${marcadores})
       AND estado IN ('PENDIENTE', 'VIGENTE', 'VENCIDA')
     ORDER BY servicio_id, id`,
    ids
  );

  const cargosPorServicio = agruparPorServicio(cargos);
  const promesasPorServicio = agruparPorServicio(promesas);

  const resultados = servicios.map((servicio) => {
    const servicioId = Number(servicio.id);
    const razones = [];
    const deudas = cargosPorServicio.get(servicioId) || [];
    const promesasServicio = promesasPorServicio.get(servicioId) || [];

    const diaCorte = Number(servicio.dia_corte ?? reglas.dia_corte_default);
    const diasGracia = Number(
      servicio.dias_gracia !== null && servicio.dias_gracia !== undefined
        ? servicio.dias_gracia
        : reglas.dias_despues_corte
    );

    const configuracionValida =
      Number.isInteger(diaCorte) &&
      diaCorte >= 1 &&
      diaCorte <= 31 &&
      Number.isInteger(diasGracia) &&
      diasGracia >= 0 &&
      diasGracia <= 365;

    if (servicio.estado_codigo !== "ACTIVO") {
      razones.push("ESTADO_NO_ACTIVO");
    }

    if (Number(servicio.suspension_automatica) !== 1) {
      razones.push("SUSPENSION_AUTOMATICA_DESACTIVADA");
    }

    if (!configuracionValida) {
      razones.push("CONFIGURACION_CORTE_INVALIDA");
    }

    if (deudas.length === 0) {
      razones.push("SIN_DEUDA_EXIGIBLE");
    }

    const promesaProtectora =
      promesasServicio
        .filter(
          (p) => p.estado === "VIGENTE" && Number(p.vigente_en_reloj) === 1
        )
        .sort((a, b) => String(b.dia_limite).localeCompare(String(a.dia_limite)))[0] ||
      null;

    if (promesaProtectora) {
      razones.push("PROMESA_VIGENTE_PROTEGE");
    }

    const promesasVencidas = promesasServicio.filter(
      (p) =>
        (p.estado === "VENCIDA" ||
          (p.estado === "VIGENTE" && Number(p.vigente_en_reloj) !== 1)) &&
        validarFecha(p.dia_limite) &&
        p.dia_limite < hoy
    );

    const cargosEvaluados = deudas.map((cargo) => {
      const fechaVencimiento = cargo.fecha_vencimiento;

      if (!configuracionValida || !validarFecha(fechaVencimiento)) {
        return {
          cargo,
          fechaCorte: null,
          fechaElegible: null,
          fueraDeGracia: false,
          fechaValida: false,
        };
      }

      const fechaCorte = corteDelMes(fechaVencimiento, diaCorte);
      const fechaBase =
        fechaVencimiento > fechaCorte ? fechaVencimiento : fechaCorte;
      const fechaElegible = sumarDias(fechaBase, diasGracia + 1);

      return {
        cargo,
        fechaCorte,
        fechaElegible,
        fueraDeGracia: fechaElegible !== null && hoy >= fechaElegible,
        fechaValida: true,
      };
    });

    const cargosFueraDeGracia = cargosEvaluados.filter((e) => e.fueraDeGracia);
    const cargosInvalidos = cargosEvaluados.filter((e) => !e.fechaValida);

    if (cargosInvalidos.length > 0 && configuracionValida) {
      razones.push("FECHA_CARGO_INVALIDA");
    }

    if (
      deudas.length > 0 &&
      cargosFueraDeGracia.length === 0 &&
      configuracionValida &&
      cargosInvalidos.length === 0
    ) {
      razones.push("PLAZO_DE_GRACIA_NO_CUMPLIDO");
    }

    const evaluacionesValidas = cargosEvaluados
      .filter((e) => e.fechaValida)
      .sort((a, b) => a.fechaElegible.localeCompare(b.fechaElegible));

    const primeraEvaluacion = evaluacionesValidas[0] || null;
    const candidato = razones.length === 0 && cargosFueraDeGracia.length > 0;

    const saldoTotal = importe(
      deudas.reduce((acc, c) => acc + importe(c.saldo_pendiente), 0)
    );
    const saldoFueraDeGracia = importe(
      cargosFueraDeGracia.reduce(
        (acc, e) => acc + importe(e.cargo.saldo_pendiente),
        0
      )
    );

    return {
      servicio_id: servicioId,
      cliente_id: Number(servicio.cliente_id),
      estado_servicio: servicio.estado_codigo,
      fecha_corte_referencia: primeraEvaluacion?.fechaCorte || null,
      fecha_elegible_por_gracia: primeraEvaluacion?.fechaElegible || null,
      dias_gracia: configuracionValida ? diasGracia : null,
      saldo_exigible: saldoTotal,
      saldo_fuera_de_gracia: saldoFueraDeGracia,
      cargos_con_saldo_vencido: deudas.length,
      cargos_fuera_de_gracia: cargosFueraDeGracia.length,
      promesa_protectora_id: promesaProtectora
        ? Number(promesaProtectora.id)
        : null,
      promesas_vencidas: promesasVencidas.map((p) => Number(p.id)),
      candidato_corte: candidato,
      ejecucion_autorizada: false,
      razones: candidato
        ? ["DEUDA_FUERA_DE_GRACIA", "REQUIERE_VALIDACION_PERIODO"]
        : razones,
    };
  });

  return {
    modo: "SIMULACION",
    cortes_reales_activos: reglas.cortes_reales_activos,
    fecha_evaluacion: hoy,
    revisados: resultados.length,
    candidatos: resultados.filter((r) => r.candidato_corte).length,
    excluidos: resultados.filter((r) => !r.candidato_corte).length,
    siguiente_desplazamiento:
      resultados.length === limite ? desplazamiento + limite : null,
    resultados,
  };
}

module.exports = {
  simularCortesMasivos,
};