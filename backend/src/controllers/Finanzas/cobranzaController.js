"use strict";

const pool = require("../../config/database");
const {
  obtenerContextoCobranza,
  obtenerEstadoCuentaCliente,
  registrarPago,
  reversarPago,
} = require("../../services/Finanzas/cobranzaService");

async function getContexto(req, res) {
  try {
    const contexto = await obtenerContextoCobranza(req.usuario.id);
    return res.status(200).json({ ok: true, ...contexto });
  } catch (error) {
    console.error("Error al obtener contexto de cobranza:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al cargar catálogos de cobranza",
    });
  }
}

async function getEstadoCuenta(req, res) {
  try {
    const clienteId = Number(req.params.clienteId);
    if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
      return res.status(400).json({ ok: false, mensaje: "clienteId inválido" });
    }

    const estadoCuenta = await obtenerEstadoCuentaCliente(clienteId);
    return res.status(200).json({ ok: true, ...estadoCuenta });
  } catch (error) {
    console.error("Error al obtener estado de cuenta:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al consultar estado de cuenta",
    });
  }
}

async function postRegistrarPago(req, res) {
  try {
    const resultado = await registrarPago({
      clienteId: Number(req.body?.cliente_id),
      detalles: req.body?.detalles,
      aplicaciones: req.body?.aplicaciones,
      referenciaGeneral: req.body?.referencia_general,
      observaciones: req.body?.observaciones,
      usuarioId: req.usuario.id,
      req,
    });

    return res.status(201).json({
      ok: true,
      mensaje: `Pago ${resultado.folio} registrado correctamente`,
      recibo: resultado,
    });
  } catch (error) {
    console.error("Error al registrar pago:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al registrar el pago",
    });
  }
}

async function postReversarPago(req, res) {
  try {
    const resultado = await reversarPago({
      pagoId: Number(req.params.id),
      motivo: req.body?.motivo,
      usuarioId: req.usuario.id,
      req,
    });

    return res.status(200).json({
      ok: true,
      mensaje: `Pago ${resultado.folio} reversado correctamente`,
      pago: resultado,
    });
  } catch (error) {
    console.error("Error al reversar pago:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al reversar el pago",
    });
  }
}

async function getUltimosPagos(req, res) {
  try {
    const [pagos] = await pool.query(
      `SELECT
         p.id,
         p.folio,
         p.cliente_id,
         c.folio AS codigo_cliente,
         COALESCE(
           NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellido_paterno, c.apellido_materno)), ''),
           c.nombre_comercial,
           CONCAT('Cliente #', c.id)
         ) AS cliente_nombre,
         p.total,
         p.moneda,
         p.estado,
         DATE_FORMAT(p.fecha_pago, '%Y-%m-%d %H:%i:%s') AS fecha_pago,
         p.referencia_general,
         u.username AS cajero_nombre
       FROM pagos p
       LEFT JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN usuarios u ON u.id = p.registrado_por
       ORDER BY p.fecha_pago DESC, p.id DESC
       LIMIT 50`
    );

    return res.status(200).json({ ok: true, pagos });
  } catch (error) {
    console.error("Error al listar pagos:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar historial de pagos",
    });
  }
}

module.exports = {
  getContexto,
  getEstadoCuenta,
  postRegistrarPago,
  postReversarPago,
  getUltimosPagos,
};