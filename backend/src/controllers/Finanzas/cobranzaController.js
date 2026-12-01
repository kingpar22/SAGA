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

const getResumenDashboard = async (req, res) => {
  try {
    const [[clientesStats]] = await pool.query(`
      SELECT
        COUNT(*) AS total_clientes,
        SUM(CASE WHEN estado = 'ACTIVO' THEN 1 ELSE 0 END) AS clientes_activos,
        SUM(CASE WHEN estado = 'SUSPENDIDO' THEN 1 ELSE 0 END) AS clientes_suspendidos
      FROM clientes
    `);

    const [[carteraStats]] = await pool.query(`
      SELECT
        COALESCE(SUM(saldo_pendiente), 0) AS saldo_exigible_total,
        SUM(CASE WHEN estado = 'VENCIDO' THEN 1 ELSE 0 END) AS cargos_vencidos
      FROM cargos
      WHERE estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
    `);

    const [[ingresosHoy]] = await pool.query(`
      SELECT
        COUNT(*) AS pagos_hoy,
        COALESCE(SUM(monto_total), 0) AS total_cobrado_hoy
      FROM pagos
      WHERE estado = 'CONFIRMADO'
        AND DATE(fecha_pago) = CURDATE()
    `);

    const [[promesasStats]] = await pool.query(`
      SELECT
        SUM(CASE WHEN estado = 'VIGENTE' THEN 1 ELSE 0 END) AS promesas_vigentes,
        SUM(CASE WHEN estado = 'PENDIENTE' THEN 1 ELSE 0 END) AS promesas_por_autorizar
      FROM promesas_pago
    `);

    return res.json({
      ok: true,
      kpis: {
        total_clientes: Number(clientesStats?.total_clientes || 0),
        clientes_activos: Number(clientesStats?.clientes_activos || 0),
        clientes_suspendidos: Number(clientesStats?.clientes_suspendidos || 0),
        saldo_exigible_total: Number(carteraStats?.saldo_exigible_total || 0),
        cargos_vencidos: Number(carteraStats?.cargos_vencidos || 0),
        pagos_hoy: Number(ingresosHoy?.pagos_hoy || 0),
        total_cobrado_hoy: Number(ingresosHoy?.total_cobrado_hoy || 0),
        promesas_vigentes: Number(promesasStats?.promesas_vigentes || 0),
        promesas_por_autorizar: Number(promesasStats?.promesas_por_autorizar || 0),
      },
    });
  } catch (error) {
    console.error("Error obteniendo KPIs del dashboard:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al obtener resumen del panel",
    });
  }
};


module.exports = {
  getContexto,
  getEstadoCuenta,
  postRegistrarPago,
  postReversarPago,
  getUltimosPagos,
  getResumenDashboard,
};

module.exports = {
  getContexto,
  getEstadoCuenta,
  postRegistrarPago,
  postReversarPago,
  getUltimosPagos,
};