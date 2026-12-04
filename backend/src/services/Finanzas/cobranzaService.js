"use strict";

const pool = require("../../config/database");
const { registrarAuditoria } = require("../auditoria/auditoriaService");

const errorHttp = (status, mensaje) =>
  Object.assign(new Error(mensaje), { status });

function redondear(valor) {
  const num = Number(valor);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function generarFolioPago(pagoId) {
  const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `PAG-${fecha}-${String(pagoId).padStart(6, "0")}`;
}

const SUBQUERY_TELEFONO = `(
  SELECT cc.valor
  FROM contactos_cliente cc
  WHERE cc.cliente_id = c.id
    AND cc.activo = 1
    AND UPPER(cc.tipo) NOT LIKE '%WHATSAPP%'
    AND (
      UPPER(cc.tipo) LIKE '%TEL%'
      OR UPPER(cc.tipo) LIKE '%CEL%'
      OR UPPER(cc.tipo) LIKE '%MOVIL%'
      OR UPPER(cc.tipo) LIKE '%CONTACTO%'
    )
  ORDER BY cc.es_principal DESC, cc.id ASC
  LIMIT 1
) AS telefono`;

const SUBQUERY_WHATSAPP = `(
  SELECT cc.valor
  FROM contactos_cliente cc
  WHERE cc.cliente_id = c.id
    AND cc.activo = 1
    AND UPPER(cc.tipo) LIKE '%WHATSAPP%'
  ORDER BY cc.es_principal DESC, cc.id ASC
  LIMIT 1
) AS whatsapp`;

async function obtenerContextoCobranza(usuarioId) {
  const [metodos] = await pool.query(
    `SELECT id, codigo, nombre, requiere_referencia
     FROM metodos_pago
     WHERE activo = 1
     ORDER BY id ASC`
  );

  const [conceptos] = await pool.query(
    `SELECT id, codigo, nombre, categoria
     FROM conceptos_cobro
     WHERE activo = 1
     ORDER BY id ASC`
  );

  const [sesiones] = await pool.query(
    `SELECT
       sc.id,
       sc.caja_id,
       c.codigo AS caja_codigo,
       c.nombre AS caja_nombre,
       sc.apertura_at,
       sc.saldo_inicial
     FROM sesiones_caja sc
     INNER JOIN cajas c ON c.id = sc.caja_id
     WHERE sc.usuario_apertura_id = ?
       AND sc.estado = 'ABIERTA'
     ORDER BY sc.id DESC
     LIMIT 1`,
    [usuarioId]
  );

  let planesCatalogo = [];
  try {
    const [pInt] = await pool.query(
      `SELECT CONCAT(TRIM(nombre), ' ($', FORMAT(precio, 2), ')') AS etiqueta
       FROM planes_internet
       WHERE activo = 1
         AND (vigente_desde IS NULL OR vigente_desde <= CURDATE())
         AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())
       ORDER BY precio ASC, nombre ASC`
    );
    planesCatalogo.push(...pInt.map((r) => r.etiqueta).filter(Boolean));
  } catch {
    // Sin planes_internet activos
  }

  try {
    const [pTv] = await pool.query(
      `SELECT CONCAT(TRIM(nombre), ' ($', FORMAT(precio, 2), ')') AS etiqueta
       FROM paquetes_tv
       WHERE activo = 1
       ORDER BY precio ASC, nombre ASC`
    );
    planesCatalogo.push(...pTv.map((r) => r.etiqueta).filter(Boolean));
  } catch {
    // Sin paquetes_tv activos
  }
  planesCatalogo = [...new Set(planesCatalogo)];

  let clientesFiltro = [];
  try {
    const [rows] = await pool.query(
      `SELECT
         c.id,
         c.folio,
         c.estado,
         COALESCE(
           NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellido_paterno, c.apellido_materno)), ''),
           c.nombre_comercial,
           CONCAT('Cliente #', c.id)
         ) AS nombre_completo,
         ${SUBQUERY_TELEFONO},
         ${SUBQUERY_WHATSAPP},
         COALESCE(
           MIN(NULLIF(TRIM(z.nombre), '')),
           MIN(NULLIF(TRIM(us.colonia), '')),
           MIN(NULLIF(TRIM(dc.colonia), '')),
           ''
         ) AS zona_nombre,
         COALESCE(
           MIN(NULLIF(TRIM(us.colonia), '')),
           MIN(NULLIF(TRIM(dc.colonia), '')),
           ''
         ) AS colonia,
         COALESCE(
           GROUP_CONCAT(
             DISTINCT CASE
               WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
               THEN NULLIF(
                 TRIM(
                   CONCAT_WS(
                     ' ',
                     COALESCE(ts.codigo, ''),
                     COALESCE(ts.nombre, ''),
                     CASE WHEN si.servicio_id IS NOT NULL THEN 'INTERNET' ELSE '' END,
                     CASE WHEN stv.servicio_id IS NOT NULL THEN 'TELEVISION' ELSE '' END
                   )
                 ),
                 ''
               )
             END
             SEPARATOR '|'
           ),
           ''
         ) AS tipos_servicio,
         COALESCE(
           GROUP_CONCAT(
             DISTINCT CASE
               WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
                 AND COALESCE(pi.nombre, ptv.nombre) IS NOT NULL
                 AND TRIM(COALESCE(pi.nombre, ptv.nombre)) <> ''
               THEN CONCAT(
                 TRIM(COALESCE(pi.nombre, ptv.nombre)),
                 ' ($',
                 FORMAT(COALESCE(NULLIF(s.precio_personalizado, 0), pi.precio, ptv.precio, 0), 2),
                 ')'
               )
             END
             SEPARATOR '|'
           ),
           ''
         ) AS paquetes_activos,
         COALESCE((
           SELECT SUM(
             COALESCE(NULLIF(s2.precio_personalizado, 0), pi2.precio, ptv2.precio, 0)
           )
           FROM servicios s2
           LEFT JOIN estados_servicio es2 ON es2.id = s2.estado_servicio_id
           LEFT JOIN servicios_internet si2 ON si2.servicio_id = s2.id
           LEFT JOIN planes_internet pi2 ON pi2.id = si2.plan_internet_id
           LEFT JOIN servicios_tv stv2 ON stv2.servicio_id = s2.id
           LEFT JOIN paquetes_tv ptv2 ON ptv2.id = stv2.paquete_tv_id
           WHERE s2.cliente_id = c.id
             AND UPPER(COALESCE(es2.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
         ), 0) AS costo_mensual,
         COUNT(DISTINCT s.id) AS total_servicios,
         COUNT(
           DISTINCT CASE
             WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
             THEN s.id
           END
         ) AS servicios_activos,
         COALESCE((
           SELECT MAX(1)
           FROM promesas_pago pp
           INNER JOIN servicios s3 ON s3.id = pp.servicio_id
           WHERE s3.cliente_id = c.id
             AND pp.estado IN ('PENDIENTE', 'VIGENTE')
         ), 0) AS tiene_promesa_activa,
         COALESCE((
           SELECT SUM(ca.saldo_pendiente)
           FROM cargos ca
           WHERE ca.cliente_id = c.id
             AND ca.saldo_pendiente > 0
             AND ca.estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
         ), 0) AS saldo_pendiente
       FROM clientes c
       LEFT JOIN servicios s ON s.cliente_id = c.id
       LEFT JOIN estados_servicio es ON es.id = s.estado_servicio_id
       LEFT JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       LEFT JOIN servicios_internet si ON si.servicio_id = s.id
       LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
       LEFT JOIN servicios_tv stv ON stv.servicio_id = s.id
       LEFT JOIN paquetes_tv ptv ON ptv.id = stv.paquete_tv_id
       LEFT JOIN zonas z ON z.id = s.zona_id
       LEFT JOIN ubicaciones_servicio us ON us.servicio_id = s.id AND us.es_actual = 1
       LEFT JOIN direcciones_cliente dc ON dc.cliente_id = c.id AND dc.activo = 1
       GROUP BY c.id, c.folio, c.estado, c.nombres, c.apellido_paterno, c.apellido_materno, c.nombre_comercial
       ORDER BY c.id DESC`
    );
    clientesFiltro = rows;
  } catch {
    try {
      const [rowsInternet] = await pool.query(
        `SELECT
           c.id,
           c.folio,
           c.estado,
           COALESCE(
             NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellido_paterno, c.apellido_materno)), ''),
             c.nombre_comercial,
             CONCAT('Cliente #', c.id)
           ) AS nombre_completo,
           ${SUBQUERY_TELEFONO},
           ${SUBQUERY_WHATSAPP},
           COALESCE(
             MIN(NULLIF(TRIM(z.nombre), '')),
             MIN(NULLIF(TRIM(us.colonia), '')),
             MIN(NULLIF(TRIM(dc.colonia), '')),
             ''
           ) AS zona_nombre,
           COALESCE(
             MIN(NULLIF(TRIM(us.colonia), '')),
             MIN(NULLIF(TRIM(dc.colonia), '')),
             ''
           ) AS colonia,
           COALESCE(
             GROUP_CONCAT(
               DISTINCT CASE
                 WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
                 THEN NULLIF(
                   TRIM(
                     CONCAT_WS(
                       ' ',
                       COALESCE(ts.codigo, ''),
                       COALESCE(ts.nombre, ''),
                       CASE WHEN si.servicio_id IS NOT NULL THEN 'INTERNET' ELSE '' END
                     )
                   ),
                   ''
                 )
               END
               SEPARATOR '|'
             ),
             ''
           ) AS tipos_servicio,
           COALESCE(
             GROUP_CONCAT(
               DISTINCT CASE
                 WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
                   AND pi.nombre IS NOT NULL
                   AND TRIM(pi.nombre) <> ''
                 THEN CONCAT(
                   TRIM(pi.nombre),
                   ' ($',
                   FORMAT(COALESCE(NULLIF(s.precio_personalizado, 0), pi.precio, 0), 2),
                   ')'
                 )
               END
               SEPARATOR '|'
             ),
             ''
           ) AS paquetes_activos,
           COALESCE((
             SELECT SUM(COALESCE(NULLIF(s2.precio_personalizado, 0), pi2.precio, 0))
             FROM servicios s2
             LEFT JOIN estados_servicio es2 ON es2.id = s2.estado_servicio_id
             LEFT JOIN servicios_internet si2 ON si2.servicio_id = s2.id
             LEFT JOIN planes_internet pi2 ON pi2.id = si2.plan_internet_id
             WHERE s2.cliente_id = c.id
               AND UPPER(COALESCE(es2.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
           ), 0) AS costo_mensual,
           COUNT(DISTINCT s.id) AS total_servicios,
           COUNT(
             DISTINCT CASE
               WHEN UPPER(COALESCE(es.codigo, 'ACTIVO')) NOT IN ('BAJA', 'CANCELADO')
               THEN s.id
             END
           ) AS servicios_activos,
           0 AS tiene_promesa_activa,
           COALESCE((
             SELECT SUM(ca.saldo_pendiente)
             FROM cargos ca
             WHERE ca.cliente_id = c.id
               AND ca.saldo_pendiente > 0
               AND ca.estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
           ), 0) AS saldo_pendiente
         FROM clientes c
         LEFT JOIN servicios s ON s.cliente_id = c.id
         LEFT JOIN estados_servicio es ON es.id = s.estado_servicio_id
         LEFT JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
         LEFT JOIN servicios_internet si ON si.servicio_id = s.id
         LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
         LEFT JOIN zonas z ON z.id = s.zona_id
         LEFT JOIN ubicaciones_servicio us ON us.servicio_id = s.id AND us.es_actual = 1
         LEFT JOIN direcciones_cliente dc ON dc.cliente_id = c.id AND dc.activo = 1
         GROUP BY c.id, c.folio, c.estado, c.nombres, c.apellido_paterno, c.apellido_materno, c.nombre_comercial
         ORDER BY c.id DESC`
      );
      clientesFiltro = rowsInternet;
    } catch {
      const [fallbackRows] = await pool.query(
        `SELECT
           c.id,
           c.folio,
           c.estado,
           COALESCE(
             NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellido_paterno, c.apellido_materno)), ''),
             c.nombre_comercial,
             CONCAT('Cliente #', c.id)
           ) AS nombre_completo,
           ${SUBQUERY_TELEFONO},
           ${SUBQUERY_WHATSAPP},
           '' AS zona_nombre,
           '' AS colonia,
           '' AS tipos_servicio,
           '' AS paquetes_activos,
           0 AS costo_mensual,
           COUNT(s.id) AS total_servicios,
           COUNT(s.id) AS servicios_activos,
           0 AS tiene_promesa_activa,
           0 AS saldo_pendiente
         FROM clientes c
         LEFT JOIN servicios s ON s.cliente_id = c.id
         GROUP BY c.id, c.folio, c.estado, c.nombres, c.apellido_paterno, c.apellido_materno, c.nombre_comercial
         ORDER BY c.id DESC`
      );
      clientesFiltro = fallbackRows;
    }
  }

  return {
    metodos_pago: metodos,
    conceptos_cobro: conceptos,
    sesion_caja_abierta: sesiones[0] || null,
    planes_catalogo: planesCatalogo,
    clientes_filtro: clientesFiltro,
  };
}

async function obtenerEstadoCuentaCliente(clienteId) {
  const [[cliente]] = await pool.query(
    `SELECT
       c.id,
       c.folio AS codigo_cliente,
       COALESCE(
         NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellido_paterno, c.apellido_materno)), ''),
         c.nombre_comercial,
         CONCAT('Cliente #', c.id)
       ) AS nombre_razon_social,
       c.estado,
       ${SUBQUERY_TELEFONO},
       ${SUBQUERY_WHATSAPP}
     FROM clientes c
     WHERE c.id = ?`,
    [clienteId]
  );

  if (!cliente) {
    throw errorHttp(404, "Cliente no encontrado");
  }

  let servicios = [];
  try {
    const [rowsServ] = await pool.query(
      `SELECT
         s.id,
         s.folio AS codigo_servicio,
         COALESCE(pi.nombre, ptv.nombre, s.nombre_servicio) AS plan_nombre,
         COALESCE(NULLIF(s.precio_personalizado, 0), pi.precio, ptv.precio, 0) AS precio_plan,
         COALESCE(ts.nombre, ts.codigo, 'Servicio') AS tipo_servicio_nombre,
         s.dia_corte,
         s.dias_gracia,
         es.codigo AS estado_codigo,
         es.nombre AS estado_nombre
       FROM servicios s
       INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
       LEFT JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       LEFT JOIN servicios_internet si ON si.servicio_id = s.id
       LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
       LEFT JOIN servicios_tv stv ON stv.servicio_id = s.id
       LEFT JOIN paquetes_tv ptv ON ptv.id = stv.paquete_tv_id
       WHERE s.cliente_id = ?
       ORDER BY s.id ASC`,
      [clienteId]
    );
    servicios = rowsServ;
  } catch {
    const [rowsBasic] = await pool.query(
      `SELECT
         s.id,
         s.folio AS codigo_servicio,
         s.nombre_servicio AS plan_nombre,
         COALESCE(s.precio_personalizado, 0) AS precio_plan,
         'Servicio' AS tipo_servicio_nombre,
         s.dia_corte,
         s.dias_gracia,
         es.codigo AS estado_codigo,
         es.nombre AS estado_nombre
       FROM servicios s
       INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
       WHERE s.cliente_id = ?
       ORDER BY s.id ASC`,
      [clienteId]
    );
    servicios = rowsBasic;
  }

  const [cargos] = await pool.query(
    `SELECT
       ca.id,
       ca.folio,
       ca.servicio_id,
       ca.concepto_cobro_id,
       cc.nombre AS concepto_nombre,
       cc.categoria AS concepto_categoria,
       ca.periodo,
       DATE_FORMAT(ca.fecha_emision, '%Y-%m-%d') AS fecha_emision,
       DATE_FORMAT(ca.fecha_vencimiento, '%Y-%m-%d') AS fecha_vencimiento,
       ca.subtotal,
       ca.descuento,
       ca.impuestos,
       ca.total,
       ca.saldo_pendiente,
       ca.estado
     FROM cargos ca
     INNER JOIN conceptos_cobro cc ON cc.id = ca.concepto_cobro_id
     WHERE ca.cliente_id = ?
     ORDER BY
       FIELD(ca.estado, 'VENCIDO', 'PARCIAL', 'PENDIENTE', 'PAGADO', 'CANCELADO'),
       ca.fecha_vencimiento ASC,
       ca.id ASC`,
    [clienteId]
  );

  const [promesas] = await pool.query(
    `SELECT
       pp.id,
       pp.servicio_id,
       pp.cargo_id,
       DATE_FORMAT(pp.fecha_corte_original, '%Y-%m-%d') AS fecha_corte_original,
       DATE_FORMAT(pp.fecha_limite, '%Y-%m-%d %H:%i') AS fecha_limite,
       pp.monto_comprometido,
       pp.estado,
       pp.motivo
     FROM promesas_pago pp
     INNER JOIN servicios s ON s.id = pp.servicio_id
     WHERE s.cliente_id = ?
     ORDER BY pp.id DESC
     LIMIT 20`,
    [clienteId]
  );

  const [pagos] = await pool.query(
    `SELECT
       p.id,
       p.folio,
       p.total,
       p.moneda,
       p.estado,
       DATE_FORMAT(p.fecha_pago, '%Y-%m-%d %H:%i:%s') AS fecha_pago,
       p.referencia_general,
       p.observaciones,
       u.username AS cajero_nombre
     FROM pagos p
     LEFT JOIN usuarios u ON u.id = p.registrado_por
     WHERE p.cliente_id = ?
     ORDER BY p.fecha_pago DESC, p.id DESC
     LIMIT 30`,
    [clienteId]
  );

  const saldoTotal = redondear(
    cargos
      .filter((c) => ["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado))
      .reduce((acc, c) => acc + Number(c.saldo_pendiente), 0)
  );

  return {
    cliente,
    resumen: {
      saldo_total_exigible: saldoTotal,
      cargos_pendientes: cargos.filter((c) =>
        ["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado)
      ).length,
      promesas_activas: promesas.filter((p) =>
        ["PENDIENTE", "VIGENTE"].includes(p.estado)
      ).length,
    },
    servicios,
    cargos,
    promesas,
    pagos,
  };
}

async function registrarPago({
  clienteId,
  detalles,
  aplicaciones = [],
  referenciaGeneral = null,
  observaciones = null,
  usuarioId,
  req = null,
}) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (!Number.isSafeInteger(clienteId) || clienteId <= 0) {
      throw errorHttp(400, "cliente_id inválido");
    }

    if (!Array.isArray(detalles) || detalles.length === 0) {
      throw errorHttp(400, "Debes enviar al menos un método de pago");
    }

    let totalRecibido = 0;
    for (const det of detalles) {
      const monto = redondear(det.monto);
      if (!Number.isSafeInteger(Number(det.metodo_pago_id)) || monto <= 0) {
        throw errorHttp(400, "Detalle de método de pago o monto inválido");
      }
      totalRecibido = redondear(totalRecibido + monto);
    }

    if (totalRecibido <= 0) {
      throw errorHttp(400, "El total del pago debe ser mayor a cero");
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    const [[cliente]] = await conn.query(
      `SELECT
         id,
         COALESCE(
           NULLIF(TRIM(CONCAT_WS(' ', nombres, apellido_paterno, apellido_materno)), ''),
           nombre_comercial,
           CONCAT('Cliente #', id)
         ) AS nombre_razon_social
       FROM clientes
       WHERE id = ?
       FOR UPDATE`,
      [clienteId]
    );
    if (!cliente) {
      throw errorHttp(404, "Cliente no encontrado");
    }

    const metodoIds = [...new Set(detalles.map((d) => Number(d.metodo_pago_id)))];
    const [metodosDB] = await conn.query(
      `SELECT id, nombre, requiere_referencia, activo
       FROM metodos_pago
       WHERE id IN (${metodoIds.map(() => "?").join(",")})`,
      metodoIds
    );
    const mapaMetodos = new Map(metodosDB.map((m) => [Number(m.id), m]));

    for (const det of detalles) {
      const metodo = mapaMetodos.get(Number(det.metodo_pago_id));
      if (!metodo || Number(metodo.activo) !== 1) {
        throw errorHttp(400, `Método de pago ${det.metodo_pago_id} no disponible`);
      }
      if (
        Number(metodo.requiere_referencia) === 1 &&
        (!det.referencia || !String(det.referencia).trim())
      ) {
        throw errorHttp(
          400,
          `El método ${metodo.nombre} requiere capturar referencia o folio`
        );
      }
    }

    const [cargosCliente] = await conn.query(
      `SELECT
         id,
         folio,
         servicio_id,
         total,
         saldo_pendiente,
         estado
       FROM cargos
       WHERE cliente_id = ?
         AND saldo_pendiente > 0
         AND estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')
       ORDER BY fecha_vencimiento ASC, id ASC
       FOR UPDATE`,
      [clienteId]
    );

    if (cargosCliente.length === 0) {
      throw errorHttp(409, "El cliente no tiene cargos con saldo pendiente");
    }

    const mapaCargos = new Map(cargosCliente.map((c) => [Number(c.id), c]));

    const planAplicacion = [];
    let remanente = totalRecibido;

    if (Array.isArray(aplicaciones) && aplicaciones.length > 0) {
      for (const appItem of aplicaciones) {
        const cId = Number(appItem.cargo_id);
        const cargo = mapaCargos.get(cId);
        if (!cargo) {
          throw errorHttp(
            409,
            `El cargo #${cId} no tiene saldo pendiente o no pertenece al cliente`
          );
        }
        const montoSolicitado =
          appItem.monto_aplicado != null
            ? redondear(appItem.monto_aplicado)
            : redondear(cargo.saldo_pendiente);

        if (montoSolicitado <= 0) continue;

        const abonoReal = Math.min(
          montoSolicitado,
          redondear(cargo.saldo_pendiente),
          remanente
        );

        if (abonoReal > 0) {
          planAplicacion.push({ cargo, monto_aplicado: redondear(abonoReal) });
          remanente = redondear(remanente - abonoReal);
        }
      }
    } else {
      for (const cargo of cargosCliente) {
        if (remanente <= 0) break;
        const abonoReal = Math.min(redondear(cargo.saldo_pendiente), remanente);
        if (abonoReal > 0) {
          planAplicacion.push({ cargo, monto_aplicado: redondear(abonoReal) });
          remanente = redondear(remanente - abonoReal);
        }
      }
    }

    if (planAplicacion.length === 0) {
      throw errorHttp(400, "No se pudo aplicar el pago a ningún cargo válido");
    }

    if (remanente > 0) {
      throw errorHttp(
        409,
        `El monto recibido ($${totalRecibido.toFixed(2)}) supera el saldo de los cargos seleccionados por $${remanente.toFixed(2)}`
      );
    }

    const [[empresa]] = await conn.query(
      `SELECT moneda FROM datos_empresa WHERE activo = 1 ORDER BY id ASC LIMIT 1`
    );
    const moneda = empresa?.moneda || "MXN";

    const [resPago] = await conn.query(
      `INSERT INTO pagos (
         cliente_id,
         total,
         moneda,
         estado,
         fecha_pago,
         referencia_general,
         registrado_por,
         confirmado_por,
         confirmado_at,
         observaciones
       )
       VALUES (?, ?, ?, 'CONFIRMADO', NOW(), ?, ?, ?, NOW(), ?)`,
      [
        clienteId,
        totalRecibido,
        moneda,
        referenciaGeneral ? String(referenciaGeneral).trim() : null,
        usuarioId,
        usuarioId,
        observaciones ? String(observaciones).trim() : null,
      ]
    );

    const pagoId = resPago.insertId;
    const folioPago = generarFolioPago(pagoId);

    await conn.query(`UPDATE pagos SET folio = ? WHERE id = ?`, [
      folioPago,
      pagoId,
    ]);

    for (const det of detalles) {
      await conn.query(
        `INSERT INTO detalles_pago (pago_id, metodo_pago_id, monto, referencia)
         VALUES (?, ?, ?, ?)`,
        [
          pagoId,
          Number(det.metodo_pago_id),
          redondear(det.monto),
          det.referencia ? String(det.referencia).trim() : null,
        ]
      );
    }

    const serviciosAfectados = new Set();
    const cargosLiquidadosIds = [];

    for (const item of planAplicacion) {
      const { cargo, monto_aplicado } = item;
      const nuevoSaldo = redondear(
        Number(cargo.saldo_pendiente) - monto_aplicado
      );
      const nuevoEstado = nuevoSaldo <= 0 ? "PAGADO" : "PARCIAL";

      await conn.query(
        `INSERT INTO aplicaciones_pago (pago_id, cargo_id, monto_aplicado)
         VALUES (?, ?, ?)`,
        [pagoId, cargo.id, monto_aplicado]
      );

      await conn.query(
        `UPDATE cargos
         SET saldo_pendiente = ?,
             estado = ?
         WHERE id = ?`,
        [nuevoSaldo, nuevoEstado, cargo.id]
      );

      if (cargo.servicio_id) {
        serviciosAfectados.add(Number(cargo.servicio_id));
      }
      if (nuevoEstado === "PAGADO") {
        cargosLiquidadosIds.push(Number(cargo.id));
      }
    }

    const promesasCumplidas = [];
    if (serviciosAfectados.size > 0) {
      const servIds = [...serviciosAfectados];
      const [promesasActivas] = await conn.query(
        `SELECT id, servicio_id, cargo_id, estado
         FROM promesas_pago
         WHERE servicio_id IN (${servIds.map(() => "?").join(",")})
           AND estado IN ('PENDIENTE', 'VIGENTE')
         FOR UPDATE`,
        servIds
      );

      for (const promesa of promesasActivas) {
        let cumplida = false;

        if (promesa.cargo_id && cargosLiquidadosIds.includes(Number(promesa.cargo_id))) {
          cumplida = true;
        } else {
          const [[deudaServicio]] = await conn.query(
            `SELECT COALESCE(SUM(saldo_pendiente), 0) AS saldo
             FROM cargos
             WHERE servicio_id = ?
               AND saldo_pendiente > 0
               AND estado IN ('PENDIENTE', 'PARCIAL', 'VENCIDO')`,
            [promesa.servicio_id]
          );
          if (redondear(deudaServicio.saldo) <= 0) {
            cumplida = true;
          }
        }

        if (cumplida) {
          await conn.query(
            `UPDATE promesas_pago
             SET estado = 'CUMPLIDA'
             WHERE id = ?`,
            [promesa.id]
          );
          promesasCumplidas.push(Number(promesa.id));

          await registrarAuditoria(
            conn,
            {
              accion: "PROMESA_CUMPLIDA",
              modulo: "PROMESAS_PAGO",
              entidad: "promesas_pago",
              entidad_id: promesa.id,
              descripcion: `Promesa cumplida automáticamente mediante pago ${folioPago}`,
              datos_anteriores: { estado: promesa.estado },
              datos_nuevos: { estado: "CUMPLIDA", pago_id: pagoId, folio_pago: folioPago },
            },
            req
          );
        }
      }
    }

    const [sesionesAbiertas] = await conn.query(
      `SELECT id
       FROM sesiones_caja
       WHERE usuario_apertura_id = ?
         AND estado = 'ABIERTA'
       ORDER BY id DESC
       LIMIT 1`,
      [usuarioId]
    );

    let movimientoCajaId = null;
    if (sesionesAbiertas.length > 0) {
      const [resMov] = await conn.query(
        `INSERT INTO movimientos_caja (
           sesion_caja_id,
           pago_id,
           tipo,
           concepto,
           monto,
           usuario_id
         )
         VALUES (?, ?, 'INGRESO', ?, ?, ?)`,
        [
          sesionesAbiertas[0].id,
          pagoId,
          `Cobro ${folioPago} - ${cliente.nombre_razon_social}`,
          totalRecibido,
          usuarioId,
        ]
      );
      movimientoCajaId = resMov.insertId;
    }

    await registrarAuditoria(
      conn,
      {
        accion: "PAGO_REGISTRADO",
        modulo: "FINANZAS",
        entidad: "pagos",
        entidad_id: pagoId,
        descripcion: `Pago ${folioPago} registrado por $${totalRecibido.toFixed(2)} ${moneda}`,
        datos_nuevos: {
          folio: folioPago,
          cliente_id: clienteId,
          total: totalRecibido,
          moneda,
          aplicaciones: planAplicacion.map((a) => ({
            cargo_id: a.cargo.id,
            monto_aplicado: a.monto_aplicado,
          })),
          promesas_cumplidas: promesasCumplidas,
          movimiento_caja_id: movimientoCajaId,
        },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return {
      pago_id: pagoId,
      folio: folioPago,
      cliente_id: clienteId,
      cliente_nombre: cliente.nombre_razon_social,
      total: totalRecibido,
      moneda,
      aplicaciones: planAplicacion.map((a) => ({
        cargo_id: a.cargo.id,
        folio_cargo: a.cargo.folio,
        monto_aplicado: a.monto_aplicado,
      })),
      promesas_cumplidas: promesasCumplidas,
      registrado_en_caja: movimientoCajaId !== null,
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

async function reversarPago({ pagoId, motivo, usuarioId, req = null }) {
  let conn;
  let transaccionIniciada = false;

  try {
    if (!Number.isSafeInteger(pagoId) || pagoId <= 0) {
      throw errorHttp(400, "ID de pago inválido");
    }
    if (!motivo || String(motivo).trim().length < 5) {
      throw errorHttp(400, "Debes indicar un motivo válido para reversar el pago");
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();
    transaccionIniciada = true;

    const [pagos] = await conn.query(
      `SELECT id, folio, cliente_id, total, estado, observaciones
       FROM pagos
       WHERE id = ?
       FOR UPDATE`,
      [pagoId]
    );

    if (!pagos.length) {
      throw errorHttp(404, "Pago no encontrado");
    }

    const pago = pagos[0];
    if (pago.estado !== "CONFIRMADO") {
      throw errorHttp(409, "Solo se pueden reversar pagos en estado CONFIRMADO");
    }

    const [aplicaciones] = await conn.query(
      `SELECT id, cargo_id, monto_aplicado
       FROM aplicaciones_pago
       WHERE pago_id = ?`,
      [pagoId]
    );

    for (const appItem of aplicaciones) {
      const [cargos] = await conn.query(
        `SELECT id, total, saldo_pendiente, fecha_vencimiento
         FROM cargos
         WHERE id = ?
         FOR UPDATE`,
        [appItem.cargo_id]
      );

      if (cargos.length) {
        const cargo = cargos[0];
        const saldoRestaurado = redondear(
          Number(cargo.saldo_pendiente) + Number(appItem.monto_aplicado)
        );
        const estadoRestaurado =
          saldoRestaurado >= redondear(cargo.total) ? "PENDIENTE" : "PARCIAL";

        await conn.query(
          `UPDATE cargos
           SET saldo_pendiente = ?,
               estado = ?
           WHERE id = ?`,
          [saldoRestaurado, estadoRestaurado, cargo.id]
        );
      }
    }

    const notaReverso = `[REVERSADO: ${String(motivo).trim()}]`;
    const nuevasObs = pago.observaciones
      ? `${pago.observaciones} | ${notaReverso}`
      : notaReverso;

    await conn.query(
      `UPDATE pagos
       SET estado = 'REVERSADO',
           observaciones = ?
       WHERE id = ?`,
      [nuevasObs, pagoId]
    );

    const [movs] = await conn.query(
      `SELECT mc.sesion_caja_id
       FROM movimientos_caja mc
       INNER JOIN sesiones_caja sc ON sc.id = mc.sesion_caja_id
       WHERE mc.pago_id = ?
         AND sc.estado = 'ABIERTA'
       LIMIT 1`,
      [pagoId]
    );

    if (movs.length > 0) {
      await conn.query(
        `INSERT INTO movimientos_caja (
           sesion_caja_id,
           pago_id,
           tipo,
           concepto,
           monto,
           usuario_id
         )
         VALUES (?, ?, 'AJUSTE', ?, ?, ?)`,
        [
          movs[0].sesion_caja_id,
          pagoId,
          `Reverso de pago ${pago.folio}: ${String(motivo).trim()}`,
          -Math.abs(redondear(pago.total)),
          usuarioId,
        ]
      );
    }

    await registrarAuditoria(
      conn,
      {
        accion: "PAGO_REVERSADO",
        modulo: "FINANZAS",
        entidad: "pagos",
        entidad_id: pagoId,
        descripcion: `Pago ${pago.folio} reversado`,
        datos_anteriores: { estado: "CONFIRMADO", total: pago.total },
        datos_nuevos: { estado: "REVERSADO", motivo: String(motivo).trim() },
      },
      req
    );

    await conn.commit();
    transaccionIniciada = false;

    return {
      pago_id: pagoId,
      folio: pago.folio,
      estado: "REVERSADO",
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

module.exports = {
  obtenerContextoCobranza,
  obtenerEstadoCuentaCliente,
  registrarPago,
  reversarPago,
};