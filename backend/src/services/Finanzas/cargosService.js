"use strict";

const pool = require("../../config/database");
const { registrarAuditoria } = require("../auditoria/auditoriaService");

const errorHttp = (status, mensaje) =>
  Object.assign(new Error(mensaje), { status });

function redondear(valor) {
  const num = Number(valor);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function generarFolioCargo(cargoId) {
  const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `CAR-${fecha}-${String(cargoId).padStart(6, "0")}`;
}

function calcularFechaVencimiento(periodo, diaCorte = 1, diasGracia = 0) {
  const [anioStr, mesStr] = String(periodo).split("-");
  const anio = Number(anioStr);
  const mes = Number(mesStr); // 1..12

  const ultimoDiaMes = new Date(anio, mes, 0).getDate();
  const diaBase = Math.min(Math.max(Number(diaCorte) || 1, 1), ultimoDiaMes);

  const fecha = new Date(anio, mes - 1, diaBase);
  fecha.setDate(fecha.getDate() + (Number(diasGracia) || 0));

  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function crearCargoIndividual({
  clienteId,
  servicioId = null,
  conceptoCobroId,
  periodo = null,
  fechaVencimiento,
  subtotal,
  descuento = 0,
  impuestos = 0,
  usuarioId,
  req = null,
}) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
      throw errorHttp(400, "cliente_id inválido");
    }
    if (!Number.isSafeInteger(conceptoCobroId) || conceptoCobroId <= 0) {
      throw errorHttp(400, "concepto_cobro_id inválido");
    }
    if (!fechaVencimiento || !/^\d{4}-\d{2}-\d{2}$/.test(String(fechaVencimiento))) {
      throw errorHttp(400, "fecha_vencimiento debe tener formato YYYY-MM-DD");
    }

    const sub = redondear(subtotal);
    const desc = redondear(descuento);
    const imp = redondear(impuestos);

    if (sub <= 0) {
      throw errorHttp(400, "El subtotal debe ser mayor a cero");
    }
    if (desc < 0 || desc > sub) {
      throw errorHttp(400, "El descuento no puede ser negativo ni mayor al subtotal");
    }
    if (imp < 0) {
      throw errorHttp(400, "Los impuestos no pueden ser negativos");
    }

    const total = redondear(sub - desc + imp);
    if (total <= 0) {
      throw errorHttp(400, "El total del cargo debe ser mayor a cero");
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    const [[cliente]] = await conn.query(
      `SELECT id FROM clientes WHERE id = ?`,
      [clienteId]
    );
    if (!cliente) {
      throw errorHttp(404, "Cliente no encontrado");
    }

    if (servicioId !== null) {
      const [[servicio]] = await conn.query(
        `SELECT id, cliente_id FROM servicios WHERE id = ?`,
        [servicioId]
      );
      if (!servicio || Number(servicio.cliente_id) !== clienteId) {
        throw errorHttp(400, "El servicio no existe o no pertenece al cliente");
      }
    }

    const [[concepto]] = await conn.query(
      `SELECT id, codigo, nombre, activo FROM conceptos_cobro WHERE id = ?`,
      [conceptoCobroId]
    );
    if (!concepto || Number(concepto.activo) !== 1) {
      throw errorHttp(400, "Concepto de cobro inválido o inactivo");
    }

    const [resInsert] = await conn.query(
      `INSERT INTO cargos (
         cliente_id,
         servicio_id,
         concepto_cobro_id,
         periodo,
         fecha_emision,
         fecha_vencimiento,
         subtotal,
         descuento,
         impuestos,
         total,
         saldo_pendiente,
         estado,
         generado_por
       )
       VALUES (?, ?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, 'PENDIENTE', ?)`,
      [
        clienteId,
        servicioId,
        conceptoCobroId,
        periodo ? String(periodo).trim() : null,
        fechaVencimiento,
        sub,
        desc,
        imp,
        total,
        total,
        usuarioId,
      ]
    );

    const cargoId = resInsert.insertId;
    const folio = generarFolioCargo(cargoId);

    await conn.query(`UPDATE cargos SET folio = ? WHERE id = ?`, [folio, cargoId]);

    await registrarAuditoria(
      conn,
      {
        accion: "CARGO_GENERADO",
        modulo: "FINANZAS",
        entidad: "cargos",
        entidad_id: cargoId,
        descripcion: `Cargo ${folio} (${concepto.nombre}) generado por $${total.toFixed(2)}`,
        datos_nuevos: {
          folio,
          cliente_id: clienteId,
          servicio_id: servicioId,
          concepto: concepto.nombre,
          periodo,
          fecha_vencimiento: fechaVencimiento,
          total,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return {
      id: cargoId,
      folio,
      cliente_id: clienteId,
      servicio_id: servicioId,
      concepto_nombre: concepto.nombre,
      periodo,
      fecha_vencimiento: fechaVencimiento,
      total,
      saldo_pendiente: total,
      estado: "PENDIENTE",
    };
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

async function generarMensualidadesPeriodo({
  periodo,
  clienteId = null,
  usuarioId,
  req = null,
}) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (!periodo || !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(periodo).trim())) {
      throw errorHttp(400, "El periodo debe tener formato YYYY-MM (ej. 2026-11)");
    }
    const periodoLimpio = String(periodo).trim();

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    // Buscar concepto de mensualidad activo (incluye categorías INTERNET / TELEVISION y código MENSUAL)[cite: 22]
    const [conceptos] = await conn.query(
      `SELECT id, codigo, nombre
       FROM conceptos_cobro
       WHERE activo = 1
         AND (
           categoria IN ('MENSUALIDAD', 'INTERNET', 'TELEVISION')
           OR codigo LIKE '%MENSUAL%'
         )
       ORDER BY id ASC
       LIMIT 1`
    );

    if (!conceptos.length) {
      throw errorHttp(
        409,
        "No existe un concepto de cobro activo para mensualidades"
      );
    }
    const conceptoMensualidad = conceptos[0];

    // Intentar leer porcentaje de IVA desde configuracion_general si existe
    let tasaIva = 0;
    try {
      const [[cfg]] = await conn.query(
        `SELECT * FROM configuracion_general LIMIT 1`
      );
      if (cfg) {
        tasaIva = Number(cfg.tasa_iva ?? cfg.porcentaje_iva ?? cfg.iva ?? 0);
      }
    } catch {
      tasaIva = 0;
    }

    // Consultar servicios facturables según estados_servicio.permite_facturar[cite: 20]
    const filtroCliente = clienteId ? "AND s.cliente_id = ?" : "";
    const paramsServicios = clienteId ? [clienteId] : [];

    const [servicios] = await conn.query(
      `SELECT
         s.id,
         s.folio,
         s.cliente_id,
         s.nombre_servicio,
         s.dia_corte,
         s.dias_gracia,
         s.precio_personalizado,
         es.codigo AS estado_codigo
       FROM servicios s
       INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
       WHERE es.permite_facturar = 1
         AND es.codigo NOT IN ('CANCELADO', 'BAJA')
         ${filtroCliente}
       FOR UPDATE`,
      paramsServicios
    );

    let generados = 0;
    let omitidosDuplicados = 0;
    let omitidosSinTarifa = 0;
    let montoTotalGenerado = 0;

    for (const srv of servicios) {
      // Verificar si ya existe cargo para este servicio y periodo (idempotencia)
      const [existentes] = await conn.query(
        `SELECT id
         FROM cargos
         WHERE servicio_id = ?
           AND concepto_cobro_id = ?
           AND periodo = ?
           AND estado <> 'CANCELADO'
         LIMIT 1`,
        [srv.id, conceptoMensualidad.id, periodoLimpio]
      );

      if (existentes.length > 0) {
        omitidosDuplicados++;
        continue;
      }

      // 1. Tomar precio_personalizado si existe[cite: 20]
      let tarifa = redondear(srv.precio_personalizado);

      // 2. Si no tiene precio_personalizado, buscar en historial_planes_servicio y planes_internet / planes_fichas
      if (tarifa <= 0) {
        const [[hist]] = await conn.query(
          `SELECT
             h.precio_nuevo,
             COALESCE(pi.precio, pf.precio, 0) AS precio_catalogo
           FROM historial_planes_servicio h
           LEFT JOIN planes_internet pi ON pi.id = h.plan_nuevo_id
           LEFT JOIN planes_fichas pf ON pf.id = h.plan_nuevo_id
           WHERE h.servicio_id = ?
           ORDER BY h.changed_at DESC, h.id DESC
           LIMIT 1`,
          [srv.id]
        );

        tarifa =
          redondear(hist?.precio_nuevo) > 0
            ? redondear(hist.precio_nuevo)
            : redondear(hist?.precio_catalogo);
      }

      if (tarifa <= 0) {
        omitidosSinTarifa++;
        continue;
      }

      const impuestos = tasaIva > 0 ? redondear(tarifa * (tasaIva / 100)) : 0;
      const total = redondear(tarifa + impuestos);
      const fechaVencimiento = calcularFechaVencimiento(
        periodoLimpio,
        srv.dia_corte,
        srv.dias_gracia
      );

      const [resCargo] = await conn.query(
        `INSERT INTO cargos (
           cliente_id,
           servicio_id,
           concepto_cobro_id,
           periodo,
           fecha_emision,
           fecha_vencimiento,
           subtotal,
           descuento,
           impuestos,
           total,
           saldo_pendiente,
           estado,
           generado_por
         )
         VALUES (?, ?, ?, ?, CURDATE(), ?, ?, 0.00, ?, ?, ?, 'PENDIENTE', ?)`,
        [
          srv.cliente_id,
          srv.id,
          conceptoMensualidad.id,
          periodoLimpio,
          fechaVencimiento,
          tarifa,
          impuestos,
          total,
          total,
          usuarioId,
        ]
      );

      const cargoId = resCargo.insertId;
      const folio = generarFolioCargo(cargoId);
      await conn.query(`UPDATE cargos SET folio = ? WHERE id = ?`, [folio, cargoId]);

      generados++;
      montoTotalGenerado = redondear(montoTotalGenerado + total);
    }

    await registrarAuditoria(
      conn,
      {
        accion: "MENSUALIDADES_GENERADAS",
        modulo: "FINANZAS",
        entidad: "cargos",
        entidad_id: null,
        descripcion: `Generación masiva de mensualidades periodo ${periodoLimpio}: ${generados} cargo(s) creados`,
        datos_nuevos: {
          periodo: periodoLimpio,
          cliente_id: clienteId,
          generados,
          omitidos_duplicados: omitidosDuplicados,
          omitidos_sin_tarifa: omitidosSinTarifa,
          monto_total_generado: montoTotalGenerado,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return {
      periodo: periodoLimpio,
      generados,
      omitidos_duplicados: omitidosDuplicados,
      omitidos_sin_tarifa: omitidosSinTarifa,
      monto_total_generado: montoTotalGenerado,
    };
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

async function cancelarCargo({ cargoId, motivo, usuarioId, req = null }) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (!Number.isSafeInteger(cargoId) || cargoId <= 0) {
      throw errorHttp(400, "ID de cargo inválido");
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    const [[cargo]] = await conn.query(
      `SELECT id, folio, total, saldo_pendiente, estado
       FROM cargos
       WHERE id = ?
       FOR UPDATE`,
      [cargoId]
    );

    if (!cargo) {
      throw errorHttp(404, "Cargo no encontrado");
    }
    if (cargo.estado === "CANCELADO") {
      throw errorHttp(409, "El cargo ya se encuentra cancelado");
    }
    if (
      cargo.estado === "PAGADO" ||
      redondear(cargo.saldo_pendiente) < redondear(cargo.total)
    ) {
      throw errorHttp(
        409,
        "No se puede cancelar un cargo que ya tiene pagos aplicados; reversa el pago primero"
      );
    }

    await conn.query(
      `UPDATE cargos
       SET estado = 'CANCELADO',
           saldo_pendiente = 0.00
       WHERE id = ?`,
      [cargoId]
    );

    await registrarAuditoria(
      conn,
      {
        accion: "CARGO_CANCELADO",
        modulo: "FINANZAS",
        entidad: "cargos",
        entidad_id: cargoId,
        descripcion: `Cargo ${cargo.folio || cargoId} cancelado`,
        datos_anteriores: { estado: cargo.estado, saldo_pendiente: cargo.saldo_pendiente },
        datos_nuevos: {
          estado: "CANCELADO",
          motivo: motivo ? String(motivo).trim() : "Cancelado por operador",
          usuario_id: usuarioId,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return { id: cargoId, folio: cargo.folio, estado: "CANCELADO" };
  } catch (error) {
    if (conn && transaccionIniciada) {
      await conn.rollback();
    }
    throw error;
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  crearCargoIndividual,
  generarMensualidadesPeriodo,
  cancelarCargo,
};