
"use strict";

const pool = require("../../config/database");

const {
  registrarAuditoria,
} = require("../../services/auditoria/auditoriaService");

const errorHttp = (status, mensaje) =>
  Object.assign(new Error(mensaje), { status });

// ======================================================
// FUNCIONES AUXILIARES
// ======================================================

function fechaValida(valor) {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diasDelMes(anio, mes) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

function fechaCorte(anio, mes, dia) {
  const diaReal = Math.min(
    dia,
    diasDelMes(anio, mes)
  );

  return (
    `${anio}-` +
    `${String(mes).padStart(2, "0")}-` +
    `${String(diaReal).padStart(2, "0")}`
  );
}

function cortesElegibles(hoy, diaCorte) {
  const [anio, mes] = hoy.split("-").map(Number);
  const cortes = [];

  for (const desplazamiento of [-1, 0, 1]) {
    const fecha = new Date(
      Date.UTC(anio, mes - 1 + desplazamiento, 1)
    );

    const corte = fechaCorte(
      fecha.getUTCFullYear(),
      fecha.getUTCMonth() + 1,
      diaCorte
    );

    const inicio = sumarDias(corte, -15);
    const fin = sumarDias(corte, 15);

    if (hoy >= inicio && hoy <= fin) {
      cortes.push(corte);
    }
  }

  return cortes;
}

async function obtenerConfiguracion(conn) {
  const [filas] = await conn.query(
    `SELECT clave, valor
     FROM configuraciones_sistema
     WHERE zona_id IS NULL
       AND clave IN (
         'promesas_pago_habilitadas',
         'max_meses_prorroga',
         'max_promesas_pago'
       )`
  );

  return Object.fromEntries(
    filas.map((fila) => [fila.clave, fila.valor])
  );
}

function validarHabilitacion(cfg) {
  if (
    String(cfg.promesas_pago_habilitadas)
      .toLowerCase() !== "true"
  ) {
    throw errorHttp(
      409,
      "Las promesas de pago no están habilitadas"
    );
  }
}

function obtenerMaxMeses(cfg) {
  const maxMeses = Number(cfg.max_meses_prorroga);

  if (
    !Number.isInteger(maxMeses) ||
    maxMeses < 1 ||
    maxMeses > 6
  ) {
    throw errorHttp(
      500,
      "Configuración max_meses_prorroga inválida"
    );
  }

  return maxMeses;
}

function limitePorMensualidades(corte, maxMeses) {
  if (!fechaValida(corte)) {
    throw errorHttp(400, "Fecha de corte inválida");
  }

  const [anio, mes, dia] = corte.split("-").map(Number);

  const fecha = new Date(
    Date.UTC(anio, mes - 1 + maxMeses - 1, 1)
  );

  return fechaCorte(
    fecha.getUTCFullYear(),
    fecha.getUTCMonth() + 1,
    dia
  );
}

function fechaSQL(valor) {
  if (typeof valor === "string") {
    return valor.slice(0, 10);
  }

  if (valor instanceof Date) {
    const anio = valor.getFullYear();
    const mes = String(valor.getMonth() + 1)
      .padStart(2, "0");
    const dia = String(valor.getDate())
      .padStart(2, "0");

    return `${anio}-${mes}-${dia}`;
  }

  return null;
}

// ======================================================
// SOLICITAR PROMESA
// ======================================================

async function solicitarPromesa(req, res) {
  let conn;
  let transaccionIniciada = false;

  try {
    const servicioId = Number(req.body?.servicio_id);

    const cargoId =
      req.body?.cargo_id == null ||
      req.body.cargo_id === ""
        ? null
        : Number(req.body.cargo_id);

    const fechaLimite = req.body?.fecha_limite;

    const fechaCorteSolicitada =
      req.body?.fecha_corte ?? null;

    const motivo =
      typeof req.body?.motivo === "string"
        ? req.body.motivo.trim()
        : "";

    const monto =
      req.body?.monto_comprometido == null ||
      req.body.monto_comprometido === ""
        ? null
        : Number(req.body.monto_comprometido);

    if (
      !Number.isSafeInteger(servicioId) ||
      servicioId <= 0
    ) {
      throw errorHttp(400, "servicio_id inválido");
    }

    if (
      cargoId !== null &&
      (!Number.isSafeInteger(cargoId) ||
        cargoId <= 0)
    ) {
      throw errorHttp(400, "cargo_id inválido");
    }

    if (!fechaValida(fechaLimite)) {
      throw errorHttp(
        400,
        "fecha_limite debe ser una fecha válida YYYY-MM-DD"
      );
    }

    if (
      fechaCorteSolicitada !== null &&
      !fechaValida(fechaCorteSolicitada)
    ) {
      throw errorHttp(
        400,
        "fecha_corte debe ser una fecha válida YYYY-MM-DD"
      );
    }

    if (motivo.length > 2000) {
      throw errorHttp(
        400,
        "El motivo supera 2000 caracteres"
      );
    }

    if (
      monto !== null &&
      (!Number.isFinite(monto) ||
        monto <= 0 ||
        Math.round(monto * 100) !== monto * 100)
    ) {
      throw errorHttp(
        400,
        "monto_comprometido inválido"
      );
    }

    if (!req.usuario?.id) {
      throw errorHttp(401, "Sesión no identificada");
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    const [servicios] = await conn.query(
      `SELECT
         s.id,
         s.cliente_id,
         s.dia_corte,
         es.codigo AS estado_codigo
       FROM servicios s
       INNER JOIN estados_servicio es
         ON es.id = s.estado_servicio_id
       WHERE s.id = ?
       FOR UPDATE`,
      [servicioId]
    );

    if (!servicios.length) {
      throw errorHttp(404, "Servicio no encontrado");
    }

    const servicio = servicios[0];

    if (
      !["ACTIVO", "SUSPENDIDO"].includes(
        servicio.estado_codigo
      )
    ) {
      throw errorHttp(
        409,
        "El servicio no está en un estado elegible"
      );
    }

    const diaCorte = Number(servicio.dia_corte);

    if (
      servicio.dia_corte == null ||
      !Number.isInteger(diaCorte) ||
      diaCorte < 1 ||
      diaCorte > 31
    ) {
      throw errorHttp(
        409,
        "El servicio no tiene un día de corte válido"
      );
    }

    const cfg = await obtenerConfiguracion(conn);

    validarHabilitacion(cfg);

    const maxMeses = obtenerMaxMeses(cfg);

    if (Number(cfg.max_promesas_pago) !== 1) {
      throw errorHttp(
        500,
        "Configuración max_promesas_pago debe ser 1 (máximo simultáneo)"
      );
    }

    const [[reloj]] = await conn.query(
      `SELECT DATE_FORMAT(
         CURDATE(), '%Y-%m-%d'
       ) AS hoy`
    );

    const hoy = reloj.hoy;
    const cortes = cortesElegibles(hoy, diaCorte);

    if (!cortes.length) {
      throw errorHttp(
        409,
        "La solicitud está fuera del periodo permitido"
      );
    }

    if (
      fechaCorteSolicitada !== null &&
      !cortes.includes(fechaCorteSolicitada)
    ) {
      throw errorHttp(
        400,
        "fecha_corte no corresponde a un periodo elegible"
      );
    }

    if (
      fechaCorteSolicitada === null &&
      cortes.length > 1
    ) {
      throw errorHttp(
        409,
        `Hay varios periodos posibles. Envía fecha_corte: ${cortes.join(" o ")}`
      );
    }

    const corte =
      fechaCorteSolicitada ?? cortes[0];

    const fechaMaxima = limitePorMensualidades(
      corte,
      maxMeses
    );

    if (fechaLimite < hoy) {
      throw errorHttp(
        400,
        "La fecha límite no puede ser anterior a hoy"
      );
    }

    if (fechaLimite <= corte) {
      throw errorHttp(
        400,
        "La fecha límite debe ser posterior al corte original"
      );
    }

    if (fechaLimite > fechaMaxima) {
      throw errorHttp(
        400,
        `La fecha límite no puede superar ${fechaMaxima}`
      );
    }

    const [existentes] = await conn.query(
      `SELECT id, estado
       FROM promesas_pago
       WHERE servicio_id = ?
         AND estado IN ('PENDIENTE', 'VIGENTE')
       LIMIT 1`,
      [servicioId]
    );

    if (existentes.length) {
      throw errorHttp(
        409,
        "El servicio ya tiene una promesa pendiente o vigente"
      );
    }

    // Máximo dos solicitudes por servicio y fecha de corte.
    // Incluye rechazadas y canceladas.
    const [[conteoPeriodo]] = await conn.query(
      `SELECT COUNT(*) AS total
       FROM promesas_pago
       WHERE servicio_id = ?
         AND fecha_corte_original = ?`,
      [servicioId, corte]
    );

    if (Number(conteoPeriodo.total) >= 2) {
      throw errorHttp(
        409,
        "Ya existen dos solicitudes para esta fecha de corte"
      );
    }

    if (cargoId !== null) {
      const [cargos] = await conn.query(
        `SELECT
           id,
           cliente_id,
           servicio_id,
           saldo_pendiente,
           estado
         FROM cargos
         WHERE id = ?
         FOR UPDATE`,
        [cargoId]
      );

      if (!cargos.length) {
        throw errorHttp(404, "Cargo no encontrado");
      }

      const cargo = cargos[0];

      if (
        Number(cargo.servicio_id) !== servicioId ||
        Number(cargo.cliente_id) !==
          Number(servicio.cliente_id)
      ) {
        throw errorHttp(
          409,
          "El cargo no corresponde al servicio"
        );
      }

      if (
        !["PENDIENTE", "PARCIAL", "VENCIDO"].includes(
          cargo.estado
        ) ||
        Number(cargo.saldo_pendiente) <= 0
      ) {
        throw errorHttp(
          409,
          "El cargo no tiene saldo pendiente válido"
        );
      }
    }

    const [resultado] = await conn.query(
      `INSERT INTO promesas_pago (
         servicio_id,
         cargo_id,
         fecha_corte_original,
         fecha_limite,
         monto_comprometido,
         motivo,
         solicitado_por,
         estado
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDIENTE')`,
      [
        servicioId,
        cargoId,
        corte,
        `${fechaLimite} 23:59:59`,
        monto,
        motivo || null,
        req.usuario.id,
      ]
    );

    const promesaId = resultado.insertId;

    await registrarAuditoria(
      conn,
      {
        accion: "PROMESA_SOLICITADA",
        modulo: "PROMESAS_PAGO",
        entidad: "promesas_pago",
        entidad_id: promesaId,
        descripcion:
          "Solicitud de promesa de pago registrada",
        datos_nuevos: {
          servicio_id: servicioId,
          cargo_id: cargoId,
          fecha_corte_original: corte,
          fecha_limite: fechaLimite,
          monto_comprometido: monto,
          motivo: motivo || null,
          estado: "PENDIENTE",
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return res.status(201).json({
      ok: true,
      mensaje:
        "Solicitud de promesa registrada correctamente",
      promesa: {
        id: promesaId,
        servicio_id: servicioId,
        cargo_id: cargoId,
        fecha_corte_original: corte,
        fecha_limite: fechaLimite,
        estado: "PENDIENTE",
      },
    });
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }

    console.error("Error al solicitar promesa:", error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al registrar la promesa",
    });
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

// ======================================================
// LISTAR PROMESAS DE PAGO
// ======================================================

async function listarPromesas(req, res) {
  try {
    const servicioId =
      req.query.servicio_id == null
        ? null
        : Number(req.query.servicio_id);

    if (
      servicioId !== null &&
      (!Number.isSafeInteger(servicioId) ||
        servicioId <= 0)
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: "servicio_id inválido",
      });
    }

    const parametros = [];
    let filtro = "";

    if (servicioId !== null) {
      filtro = "WHERE p.servicio_id = ?";
      parametros.push(servicioId);
    }

    const [promesas] = await pool.query(
      `SELECT
         p.id,
         p.servicio_id,
         p.cargo_id,
         DATE_FORMAT(
           p.fecha_corte_original,
           '%Y-%m-%d'
         ) AS fecha_corte_original,
         p.fecha_promesa,
         p.fecha_limite,
         p.monto_comprometido,
         p.motivo,
         p.solicitado_por,
         p.estado,
         p.autorizado_por,
         p.autorizado_at,
         p.rechazado_por,
         p.rechazado_at,
         p.motivo_rechazo,
         p.cancelado_por,
         p.cancelado_at,
         p.motivo_cancelacion,
         p.created_at
       FROM promesas_pago p
       ${filtro}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 100`,
      parametros
    );

    return res.status(200).json({
      ok: true,
      total: promesas.length,
      promesas,
    });
  } catch (error) {
    console.error(
      "Error al consultar promesas:",
      error
    );

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar promesas",
    });
  }
}


async function autorizarPromesa(req, res) {
  let conn;
  let transaccionIniciada = false;

  try {
    const promesaId = Number(req.params.id);

    if (
      !Number.isSafeInteger(promesaId) ||
      promesaId <= 0
    ) {
      throw errorHttp(
        400,
        "ID de promesa inválido"
      );
    }

    if (!req.usuario?.id) {
      throw errorHttp(
        401,
        "Sesión no identificada"
      );
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    // Primero identificar el servicio.
    const [referencias] = await conn.query(
      `SELECT servicio_id
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (!referencias.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const servicioId = Number(
      referencias[0].servicio_id
    );

    // Mantener el orden de bloqueo:
    // primero servicio, después promesa.
    const [servicios] = await conn.query(
      `SELECT
         s.id,
         s.dia_corte,
         es.codigo AS estado_codigo
       FROM servicios s
       INNER JOIN estados_servicio es
         ON es.id = s.estado_servicio_id
       WHERE s.id = ?
       FOR UPDATE`,
      [servicioId]
    );

    if (!servicios.length) {
      throw errorHttp(
        404,
        "Servicio no encontrado"
      );
    }

    const servicio = servicios[0];

    const [promesas] = await conn.query(
      `SELECT
         id,
         servicio_id,
         cargo_id,
         DATE_FORMAT(
           fecha_corte_original,
           '%Y-%m-%d'
         ) AS fecha_corte_original,
         DATE_FORMAT(
           fecha_limite,
           '%Y-%m-%d'
         ) AS fecha_limite_dia,
         fecha_limite,
         estado,
         solicitado_por,
         autorizado_por
       FROM promesas_pago
       WHERE id = ?
       FOR UPDATE`,
      [promesaId]
    );

    if (!promesas.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const promesa = promesas[0];

    if (
      Number(promesa.servicio_id) !== servicioId
    ) {
      throw errorHttp(
        409,
        "La promesa cambió de servicio durante la operación"
      );
    }

    if (promesa.estado !== "PENDIENTE") {
      throw errorHttp(
        409,
        "Solo se pueden autorizar promesas pendientes"
      );
    }

    // Validar configuración global.
    const cfg = await obtenerConfiguracion(conn);

    validarHabilitacion(cfg);

    const maxMeses = obtenerMaxMeses(cfg);

    if (Number(cfg.max_promesas_pago) !== 1) {
      throw errorHttp(
        500,
        "Configuración max_promesas_pago debe ser 1 (máximo simultáneo)"
      );
    }

    if (
      !["ACTIVO", "SUSPENDIDO"].includes(
        servicio.estado_codigo
      )
    ) {
      throw errorHttp(
        409,
        "El servicio ya no está en un estado elegible"
      );
    }

    const corte = promesa.fecha_corte_original;

    if (!fechaValida(corte)) {
      throw errorHttp(
        409,
        "La promesa no tiene una fecha de corte original válida"
      );
    }

    const fechaMaxima = limitePorMensualidades(
      corte,
      maxMeses
    );

    const fechaLimite = promesa.fecha_limite_dia;

    if (!fechaValida(fechaLimite)) {
      throw errorHttp(
        409,
        "La promesa no tiene una fecha límite válida"
      );
    }

    if (fechaLimite <= corte) {
      throw errorHttp(
        409,
        "La fecha límite debe ser posterior al corte original"
      );
    }

    if (fechaLimite > fechaMaxima) {
      throw errorHttp(
        409,
        `La fecha límite supera el máximo permitido: ${fechaMaxima}`
      );
    }

    // Comprobar que la promesa no haya vencido.
    const [[reloj]] = await conn.query(
      `SELECT DATE_FORMAT(
         NOW(),
         '%Y-%m-%d %H:%i:%s'
       ) AS fecha_actual`
    );

    const [vigencia] = await conn.query(
      `SELECT
         (fecha_limite >= NOW()) AS vigente
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (!Number(vigencia[0]?.vigente)) {
      throw errorHttp(
        409,
        "La fecha límite de esta promesa ya venció"
      );
    }

    // Evitar dos promesas vigentes.
    const [otras] = await conn.query(
      `SELECT id
       FROM promesas_pago
       WHERE servicio_id = ?
         AND estado = 'VIGENTE'
         AND id <> ?
       LIMIT 1`,
      [servicioId, promesaId]
    );

    if (otras.length) {
      throw errorHttp(
        409,
        "El servicio ya tiene otra promesa vigente"
      );
    }

    // La segunda solicitud del mismo corte requiere
    // rol administrativo activo.
    const [[conteoPeriodo]] = await conn.query(
      `SELECT COUNT(*) AS total
       FROM promesas_pago
       WHERE servicio_id = ?
         AND fecha_corte_original = ?
         AND id <= ?`,
      [servicioId, corte, promesaId]
    );

    if (Number(conteoPeriodo.total) > 2) {
      throw errorHttp(
        409,
        "Se superó el máximo de promesas para este corte"
      );
    }

    if (Number(conteoPeriodo.total) === 2) {
      const [administradores] = await conn.query(
        `SELECT 1
         FROM usuarios u
         INNER JOIN usuario_roles ur
           ON ur.usuario_id = u.id
         INNER JOIN roles r
           ON r.id = ur.rol_id
         WHERE u.id = ?
           AND u.estado = 'ACTIVO'
           AND r.activo = 1
           AND r.codigo IN ('ADMIN', 'SUPERADMIN')
         LIMIT 1`,
        [req.usuario.id]
      );

      if (!administradores.length) {
        throw errorHttp(
          403,
          "La segunda prórroga requiere autorización de ADMIN o SUPERADMIN"
        );
      }
    }

    // Autorizar.
    const [resultado] = await conn.query(
      `UPDATE promesas_pago
       SET estado = 'VIGENTE',
           autorizado_por = ?,
           autorizado_at = NOW()
       WHERE id = ?
         AND estado = 'PENDIENTE'`,
      [req.usuario.id, promesaId]
    );

    if (resultado.affectedRows !== 1) {
      throw errorHttp(
        409,
        "No se pudo autorizar la promesa"
      );
    }

    // Registrar auditoría.
    await registrarAuditoria(
      conn,
      {
        accion: "PROMESA_AUTORIZADA",
        modulo: "PROMESAS_PAGO",
        entidad: "promesas_pago",
        entidad_id: promesaId,
        descripcion: "Promesa de pago autorizada",
        datos_anteriores: {
          estado: promesa.estado,
          autorizado_por: promesa.autorizado_por,
        },
        datos_nuevos: {
          estado: "VIGENTE",
          fecha_corte_original: corte,
          fecha_limite: fechaLimite,
          autorizado_por: req.usuario.id,
          autorizado_at: reloj.fecha_actual,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return res.status(200).json({
      ok: true,
      mensaje:
        "Promesa de pago autorizada correctamente",
      promesa: {
        id: promesaId,
        servicio_id: servicioId,
        fecha_corte_original: corte,
        fecha_limite: fechaLimite,
        estado: "VIGENTE",
        autorizado_por: req.usuario.id,
      },
    });
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }

    console.error(
      "Error al autorizar promesa:",
      error
    );

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al autorizar la promesa",
    });
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

async function rechazarPromesa(req, res) {
  let conn;
  let transaccionIniciada = false;

  try {
    const promesaId = Number(req.params.id);

    const motivoRechazo =
      typeof req.body?.motivo_rechazo === "string"
        ? req.body.motivo_rechazo.trim()
        : "";

    if (
      !Number.isSafeInteger(promesaId) ||
      promesaId <= 0
    ) {
      throw errorHttp(
        400,
        "ID de promesa inválido"
      );
    }

    if (!motivoRechazo) {
      throw errorHttp(
        400,
        "El motivo del rechazo es obligatorio"
      );
    }

    if (motivoRechazo.length > 500) {
      throw errorHttp(
        400,
        "El motivo del rechazo no puede superar 500 caracteres"
      );
    }

    if (!req.usuario?.id) {
      throw errorHttp(
        401,
        "Sesión no identificada"
      );
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    // Identificar servicio.
    const [referencias] = await conn.query(
      `SELECT servicio_id
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (!referencias.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const servicioId = Number(
      referencias[0].servicio_id
    );

    // Bloquear primero el servicio.
    const [servicios] = await conn.query(
      `SELECT id
       FROM servicios
       WHERE id = ?
       FOR UPDATE`,
      [servicioId]
    );

    if (!servicios.length) {
      throw errorHttp(
        404,
        "Servicio no encontrado"
      );
    }

    // Bloquear la promesa.
    const [promesas] = await conn.query(
      `SELECT
         id,
         servicio_id,
         estado,
         motivo_rechazo,
         rechazado_por,
         rechazado_at
       FROM promesas_pago
       WHERE id = ?
       FOR UPDATE`,
      [promesaId]
    );

    if (!promesas.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const promesa = promesas[0];

    if (
      Number(promesa.servicio_id) !== servicioId
    ) {
      throw errorHttp(
        409,
        "La promesa cambió de servicio durante la operación"
      );
    }

    if (promesa.estado !== "PENDIENTE") {
      throw errorHttp(
        409,
        "Solo se pueden rechazar promesas pendientes"
      );
    }

    // El rechazo debe funcionar incluso si se
    // deshabilitan nuevas solicitudes.
    const [resultado] = await conn.query(
      `UPDATE promesas_pago
       SET estado = 'RECHAZADA',
           motivo_rechazo = ?,
           rechazado_por = ?,
           rechazado_at = NOW()
       WHERE id = ?
         AND estado = 'PENDIENTE'`,
      [
        motivoRechazo,
        req.usuario.id,
        promesaId,
      ]
    );

    if (resultado.affectedRows !== 1) {
      throw errorHttp(
        409,
        "No se pudo rechazar la promesa"
      );
    }

    const [[reloj]] = await conn.query(
      `SELECT DATE_FORMAT(
         NOW(), '%Y-%m-%d %H:%i:%s'
       ) AS fecha_actual`
    );

    await registrarAuditoria(
      conn,
      {
        accion: "PROMESA_RECHAZADA",
        modulo: "PROMESAS_PAGO",
        entidad: "promesas_pago",
        entidad_id: promesaId,
        descripcion: "Promesa de pago rechazada",
        datos_anteriores: {
          estado: promesa.estado,
          motivo_rechazo: promesa.motivo_rechazo,
          rechazado_por: promesa.rechazado_por,
          rechazado_at: promesa.rechazado_at,
        },
        datos_nuevos: {
          estado: "RECHAZADA",
          motivo_rechazo: motivoRechazo,
          rechazado_por: req.usuario.id,
          rechazado_at: reloj.fecha_actual,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return res.status(200).json({
      ok: true,
      mensaje:
        "Promesa de pago rechazada correctamente",
      promesa: {
        id: promesaId,
        servicio_id: servicioId,
        estado: "RECHAZADA",
        motivo_rechazo: motivoRechazo,
        rechazado_por: req.usuario.id,
        rechazado_at: reloj.fecha_actual,
      },
    });
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }

    console.error(
      "Error al rechazar promesa:",
      error
    );

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al rechazar la promesa",
    });
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

// ======================================================
// CANCELAR PROMESA DE PAGO
// ======================================================

async function cancelarPromesa(req, res) {
  let conn;
  let transaccionIniciada = false;

  try {
    const promesaId = Number(req.params.id);

    const motivoCancelacion =
      typeof req.body?.motivo_cancelacion === "string"
        ? req.body.motivo_cancelacion.trim()
        : "";

    if (
      !Number.isSafeInteger(promesaId) ||
      promesaId <= 0
    ) {
      throw errorHttp(
        400,
        "ID de promesa inválido"
      );
    }

    if (!motivoCancelacion) {
      throw errorHttp(
        400,
        "El motivo de cancelación es obligatorio"
      );
    }

    if (motivoCancelacion.length > 500) {
      throw errorHttp(
        400,
        "El motivo de cancelación no puede superar 500 caracteres"
      );
    }

    if (!req.usuario?.id) {
      throw errorHttp(
        401,
        "Sesión no identificada"
      );
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    // Identificar servicio.
    const [referencias] = await conn.query(
      `SELECT servicio_id
       FROM promesas_pago
       WHERE id = ?`,
      [promesaId]
    );

    if (!referencias.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const servicioId = Number(
      referencias[0].servicio_id
    );

    // Bloquear primero el servicio.
    const [servicios] = await conn.query(
      `SELECT id
       FROM servicios
       WHERE id = ?
       FOR UPDATE`,
      [servicioId]
    );

    if (!servicios.length) {
      throw errorHttp(
        404,
        "Servicio no encontrado"
      );
    }

    // Bloquear la promesa.
    const [promesas] = await conn.query(
      `SELECT
         id,
         servicio_id,
         estado,
         cancelado_por,
         cancelado_at,
         motivo_cancelacion
       FROM promesas_pago
       WHERE id = ?
       FOR UPDATE`,
      [promesaId]
    );

    if (!promesas.length) {
      throw errorHttp(
        404,
        "Promesa de pago no encontrada"
      );
    }

    const promesa = promesas[0];

    if (
      Number(promesa.servicio_id) !== servicioId
    ) {
      throw errorHttp(
        409,
        "La promesa cambió de servicio durante la operación"
      );
    }

    // Solo cancelar promesas vigentes.
    if (promesa.estado !== "VIGENTE") {
      throw errorHttp(
        409,
        "Solo se pueden cancelar promesas vigentes"
      );
    }

    // Cancelar debe seguir siendo posible aunque
    // las nuevas solicitudes estén deshabilitadas.
    const [resultado] = await conn.query(
      `UPDATE promesas_pago
       SET estado = 'CANCELADA',
           cancelado_por = ?,
           cancelado_at = NOW(),
           motivo_cancelacion = ?
       WHERE id = ?
         AND estado = 'VIGENTE'`,
      [
        req.usuario.id,
        motivoCancelacion,
        promesaId,
      ]
    );

    if (resultado.affectedRows !== 1) {
      throw errorHttp(
        409,
        "No se pudo cancelar la promesa"
      );
    }

    const [[reloj]] = await conn.query(
      `SELECT DATE_FORMAT(
         NOW(), '%Y-%m-%d %H:%i:%s'
       ) AS fecha_actual`
    );

    // Auditoría de cancelación.
    await registrarAuditoria(
      conn,
      {
        accion: "PROMESA_CANCELADA",
        modulo: "PROMESAS_PAGO",
        entidad: "promesas_pago",
        entidad_id: promesaId,
        descripcion: "Promesa de pago cancelada",
        datos_anteriores: {
          estado: promesa.estado,
          cancelado_por: promesa.cancelado_por,
          cancelado_at: promesa.cancelado_at,
          motivo_cancelacion: promesa.motivo_cancelacion,
        },
        datos_nuevos: {
          estado: "CANCELADA",
          cancelado_por: req.usuario.id,
          cancelado_at: reloj.fecha_actual,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return res.status(200).json({
      ok: true,
      mensaje:
        "Promesa de pago cancelada correctamente",
      promesa: {
        id: promesaId,
        servicio_id: servicioId,
        estado: "CANCELADA",
        cancelado_por: req.usuario.id,
        cancelado_at: reloj.fecha_actual,
        motivo_cancelacion: motivoCancelacion,
      },
    });
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }

    console.error(
      "Error al cancelar promesa:",
      error
    );

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al cancelar la promesa",
    });
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

// ======================================================
// EXPORTACIONES
// ======================================================

module.exports = {
  solicitarPromesa,
  listarPromesas,
  autorizarPromesa,
  rechazarPromesa,
  cancelarPromesa,
};
