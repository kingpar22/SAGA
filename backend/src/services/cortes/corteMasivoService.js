"use strict";

// ==========================================
// SAGA V3 - EVALUADOR DE CORTES MASIVOS
// MODO SIMULACIÓN - SOLO LECTURA
//
// NO modifica servicios.
// NO modifica cargos.
// NO modifica promesas.
// NO ejecuta órdenes MikroTik.
// ==========================================

const pool = require("../../config/database");

// ==========================================
// UTILIDADES DE FECHAS
// ==========================================

function validarFecha(fecha) {
  if (
    typeof fecha !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
  ) {
    return false;
  }

  const fechaUTC = new Date(
    `${fecha}T00:00:00Z`
  );

  return (
    !Number.isNaN(fechaUTC.getTime()) &&
    fechaUTC.toISOString().slice(0, 10) === fecha
  );
}

function sumarDias(fecha, dias) {
  if (
    !validarFecha(fecha) ||
    !Number.isSafeInteger(dias)
  ) {
    return null;
  }

  const resultado = new Date(
    `${fecha}T00:00:00Z`
  );

  resultado.setUTCDate(
    resultado.getUTCDate() + dias
  );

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

  const [anio, mes] = fecha
    .split("-")
    .map(Number);

  const ultimoDia = new Date(
    Date.UTC(anio, mes, 0)
  ).getUTCDate();

  return [
    anio,
    String(mes).padStart(2, "0"),
    String(
      Math.min(diaCorte, ultimoDia)
    ).padStart(2, "0"),
  ].join("-");
}

function importe(valor) {
  const numero = Number(valor);

  return Number.isFinite(numero)
    ? Math.round(numero * 100) / 100
    : 0;
}

function agruparPorServicio(filas) {
  const mapa = new Map();

  for (const fila of filas) {
    const id = Number(fila.servicio_id);

    if (!mapa.has(id)) {
      mapa.set(id, []);
    }

    mapa.get(id).push(fila);
  }

  return mapa;
}

// ==========================================
// SIMULACIÓN DE CORTES MASIVOS
// ==========================================

async function simularCortesMasivos({
  limite = 100,
  desplazamiento = 0,
  conexion = pool,
} = {}) {
  // ----------------------------------------
  // VALIDACIÓN DE PAGINACIÓN
  // ----------------------------------------

  if (
    !Number.isSafeInteger(limite) ||
    limite < 1 ||
    limite > 500
  ) {
    throw new Error(
      "limite debe ser un entero entre 1 y 500"
    );
  }

  if (
    !Number.isSafeInteger(desplazamiento) ||
    desplazamiento < 0
  ) {
    throw new Error(
      "desplazamiento inválido"
    );
  }

  // ----------------------------------------
  // RELOJ DE MARIA DB
  // ----------------------------------------

  const [[reloj]] = await conexion.query(
    `SELECT
       DATE_FORMAT(
         CURDATE(),
         '%Y-%m-%d'
       ) AS hoy`
  );

  const hoy = reloj?.hoy;

  if (!validarFecha(hoy)) {
    throw new Error(
      "La fecha de MariaDB no es válida"
    );
  }

  // ----------------------------------------
  // CONSULTAR SERVICIOS
  // ----------------------------------------

  const [servicios] = await conexion.query(
    `SELECT
       s.id,
       s.cliente_id,
       s.dia_corte,
       s.dias_gracia,
       s.suspension_automatica,
       es.codigo AS estado_codigo
     FROM servicios s
     JOIN estados_servicio es
       ON es.id = s.estado_servicio_id
     ORDER BY s.id ASC
     LIMIT ? OFFSET ?`,
    [limite, desplazamiento]
  );

  if (servicios.length === 0) {
    return {
      modo: "SIMULACION",
      fecha_evaluacion: hoy,
      revisados: 0,
      candidatos: 0,
      excluidos: 0,
      siguiente_desplazamiento: null,
      resultados: [],
    };
  }

  const ids = servicios.map(
    (servicio) => Number(servicio.id)
  );

  const marcadores = ids
    .map(() => "?")
    .join(",");

  // ----------------------------------------
  // CONSULTAR CARGOS CON SALDO VENCIDO
  // ----------------------------------------

  const [cargos] = await conexion.query(
    `SELECT
       id,
       servicio_id,
       saldo_pendiente,
       estado,
       periodo,
       DATE_FORMAT(
         fecha_vencimiento,
         '%Y-%m-%d'
       ) AS fecha_vencimiento
     FROM cargos
     WHERE servicio_id IN (${marcadores})
       AND saldo_pendiente > 0
       AND estado IN (
         'PENDIENTE',
         'PARCIAL',
         'VENCIDO'
       )
       AND fecha_vencimiento <= CURDATE()
     ORDER BY
       servicio_id,
       fecha_vencimiento,
       id`,
    ids
  );

  // ----------------------------------------
  // CONSULTAR PROMESAS
  // ----------------------------------------

  const [promesas] = await conexion.query(
    `SELECT
       servicio_id,
       id,
       estado,
       DATE_FORMAT(
         fecha_limite,
         '%Y-%m-%d'
       ) AS dia_limite,
       (fecha_limite >= NOW())
         AS vigente_en_reloj
     FROM promesas_pago
     WHERE servicio_id IN (${marcadores})
       AND estado IN (
         'PENDIENTE',
         'VIGENTE',
         'VENCIDA'
       )
     ORDER BY servicio_id, id`,
    ids
  );

  const cargosPorServicio =
    agruparPorServicio(cargos);

  const promesasPorServicio =
    agruparPorServicio(promesas);

  // ----------------------------------------
  // EVALUAR SERVICIOS
  // ----------------------------------------

  const resultados = servicios.map(
    (servicio) => {
      const servicioId = Number(
        servicio.id
      );

      const razones = [];

      const deudas =
        cargosPorServicio.get(servicioId) ||
        [];

      const promesasServicio =
        promesasPorServicio.get(servicioId) ||
        [];

      const diaCorte = Number(
        servicio.dia_corte
      );

      const diasGracia = Number(
        servicio.dias_gracia
      );

      const configuracionValida =
        servicio.dia_corte !== null &&
        servicio.dia_corte !== undefined &&
        servicio.dias_gracia !== null &&
        servicio.dias_gracia !== undefined &&
        Number.isInteger(diaCorte) &&
        diaCorte >= 1 &&
        diaCorte <= 31 &&
        Number.isInteger(diasGracia) &&
        diasbGracia >= 0 &&
        diasGracia <= 365;

      // ------------------------------------
      // ESTADO DEL SERVICIO
      // ------------------------------------

      if (
        servicio.estado_codigo !== "ACTIVO"
      ) {
        razones.push(
          "ESTADO_NO_ACTIVO"
        );
      }

      // ------------------------------------
      // SUSPENSIÓN AUTOMÁTICA
      // ------------------------------------

      if (
        Number(
          servicio.suspension_automatica
        ) !== 1
      ) {
        razones.push(
          "SUSPENSION_AUTOMATICA_DESACTIVADA"
        );
      }

      // ------------------------------------
      // CONFIGURACIÓN
      // ------------------------------------

      if (!configuracionValida) {
        razones.push(
          "CONFIGURACION_CORTE_INVALIDA"
        );
      }

      // ------------------------------------
      // DEUDA
      // ------------------------------------

      if (deudas.length === 0) {
        razones.push(
          "SIN_DEUDA_EXIGIBLE"
        );
      }

      // ------------------------------------
      // PROMESAS VIGENTES
      // ------------------------------------
      //
      // Por seguridad, cualquier promesa
      // autorizada y vigente del servicio
      // bloquea su selección.
      //
      // Todavía falta verificar exactamente
      // qué cargos cubre cada promesa.
      // ------------------------------------

      const promesaProtectora =
        promesasServicio.find(
          (promesa) =>
            promesa.estado === "VIGENTE" &&
            Number(
              promesa.vigente_en_reloj
            ) === 1
        );

      if (promesaProtectora) {
        razones.push(
          "PROMESA_VIGENTE_PROTEGE"
        );
      }

      // ------------------------------------
      // PROMESAS VENCIDAS
      // ------------------------------------
      //
      // Se muestran para diagnóstico.
      // No convierten automáticamente
      // cualquier deuda en candidata.
      // ------------------------------------

      const promesasVencidas =
        promesasServicio.filter(
          (promesa) =>
            (
              promesa.estado === "VENCIDA" ||
              (
                promesa.estado === "VIGENTE" &&
                Number(
                  promesa.vigente_en_reloj
                ) !== 1
              )
            ) &&
            validarFecha(
              promesa.dia_limite
            ) &&
            promesa.dia_limite < hoy
        );

      // ------------------------------------
      // EVALUAR CADA CARGO
      // ------------------------------------
      //
      // IMPORTANTE:
      // Se utiliza el mes del vencimiento
      // del cargo, no el mes actual.
      //
      // Esto evita renovar indefinidamente
      // la gracia de deudas antiguas.
      //
      // Es un cálculo preliminar:
      // falta validar la relación real
      // entre periodo, cargo y ciclo.
      // ------------------------------------

      const cargosEvaluados = deudas.map(
        (cargo) => {
          const fechaVencimiento =
            cargo.fecha_vencimiento;

          if (
            !configuracionValida ||
            !validarFecha(
              fechaVencimiento
            )
          ) {
            return {
              cargo,
              fechaCorte: null,
              fechaElegible: null,
              fueraDeGracia: false,
              fechaValida: false,
            };
          }

          const fechaCorte =
            corteDelMes(
              fechaVencimiento,
              diaCorte
            );

          // No iniciar la gracia antes
          // del vencimiento del cargo.
          const fechaBase =
            fechaVencimiento > fechaCorte
              ? fechaVencimiento
              : fechaCorte;

          const fechaElegible =
            sumarDias(
              fechaBase,
              diasGracia + 1
            );

          return {
            cargo,
            fechaCorte,
            fechaElegible,
            fueraDeGracia:
              fechaElegible !== null &&
              hoy >= fechaElegible,
            fechaValida: true,
          };
        }
      );

      const cargosFueraDeGracia =
        cargosEvaluados.filter(
          (evaluado) =>
            evaluado.fueraDeGracia
        );

      const cargosInvalidos =
        cargosEvaluados.filter(
          (evaluado) =>
            !evaluado.fechaValida
        );

      if (
        cargosInvalidos.length > 0 &&
        configuracionValida
      ) {
        razones.push(
          "FECHA_CARGO_INVALIDA"
        );
      }

      if (
        deudas.length > 0 &&
        cargosFueraDeGracia.length === 0 &&
        configuracionValida &&
        cargosInvalidos.length === 0
      ) {
        razones.push(
          "PLAZO_DE_GRACIA_NO_CUMPLIDO"
        );
      }

      // ------------------------------------
      // FECHAS DE REFERENCIA
      // ------------------------------------

      const evaluacionesValidas =
        cargosEvaluados
          .filter(
            (evaluado) =>
              evaluado.fechaValida
          )
          .sort(
            (a, b) =>
              a.fechaElegible.localeCompare(
                b.fechaElegible
              )
          );

      const primeraEvaluacion =
        evaluacionesValidas[0] || null;

      const fechaCorteReferencia =
        primeraEvaluacion?.fechaCorte ||
        null;

      const fechaElegiblePorGracia =
        primeraEvaluacion?.fechaElegible ||
        null;

      // ------------------------------------
      // RESULTADO PRELIMINAR
      // ------------------------------------
      //
      // Candidato significa:
      // "requiere revisión para corte".
      //
      // NO autoriza suspensión real.
      // ------------------------------------

      const candidato =
        razones.length === 0 &&
        cargosFueraDeGracia.length > 0;

      const saldoTotal = importe(
        deudas.reduce(
          (acumulado, cargo) =>
            acumulado +
            importe(
              cargo.saldo_pendiente
            ),
          0
        )
      );

      const saldoFueraDeGracia = importe(
        cargosFueraDeGracia.reduce(
          (acumulado, evaluado) =>
            acumulado +
            importe(
              evaluado.cargo.saldo_pendiente
            ),
          0
        )
      );

      return {
        servicio_id: servicioId,

        cliente_id: Number(
          servicio.cliente_id
        ),

        estado_servicio:
          servicio.estado_codigo,

        fecha_corte_referencia:
          fechaCorteReferencia,

        fecha_elegible_por_gracia:
          fechaElegiblePorGracia,

        dias_gracia:
          configuracionValida
            ? diasGracia
            : null,

        saldo_exigible:
          saldoTotal,

        saldo_fuera_de_gracia:
          saldoFueraDeGracia,

        cargos_con_saldo_vencido:
          deudas.length,

        cargos_fuera_de_gracia:
          cargosFueraDeGracia.length,

        promesa_protectora_id:
          promesaProtectora
            ? Number(
                promesaProtectora.id
              )
            : null,

        promesas_vencidas:
          promesasVencidas.map(
            (promesa) =>
              Number(promesa.id)
          ),

        candidato_corte:
          candidato,

        // No existe autorización
        // para ejecutar cortes reales.
        ejecucion_autorizada: false,

        razones: candidato
          ? [
              "DEUDA_FUERA_DE_GRACIA",
              "REQUIERE_VALIDACION_PERIODO",
            ]
          : razones,
      };
    }
  );

  // ----------------------------------------
  // RESUMEN
  // ----------------------------------------

  return {
    modo: "SIMULACION",

    fecha_evaluacion: hoy,

    revisados:
      resultados.length,

    candidatos:
      resultados.filter(
        (resultado) =>
          resultado.candidato_corte
      ).length,

    excluidos:
      resultados.filter(
        (resultado) =>
          !resultado.candidato_corte
      ).length,

    siguiente_desplazamiento:
      resultados.length === limite
        ? desplazamiento + limite
        : null,

    resultados,
  };
}

// ==========================================
// EXPORTACIONES
// ==========================================

module.exports = {
  simularCortesMasivos,
};
