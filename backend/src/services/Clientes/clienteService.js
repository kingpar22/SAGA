"use strict";

const pool = require("../../config/database");

function crearErrorHttp(status, mensaje, errores = undefined) {
  const err = new Error(mensaje);
  err.status = status;
  if (errores) err.errores = errores;
  return err;
}

async function generarFolioCliente(conexion) {
  const [filas] = await conexion.query(
    `SELECT folio
     FROM clientes
     WHERE folio REGEXP '^CLI-[0-9]+$'
     ORDER BY CAST(SUBSTRING(folio, 5) AS UNSIGNED) DESC
     LIMIT 1
     FOR UPDATE`
  );

  const ultimo = filas.length
    ? Number(String(filas[0].folio).replace("CLI-", ""))
    : 0;

  return `CLI-${String(ultimo + 1).padStart(6, "0")}`;
}

async function obtenerDetalleClientePorId(clienteId, conexion = pool) {
  const [filas] = await conexion.query(
    `SELECT
       c.id,
       c.folio,
       c.tipo_persona,
       c.nombres,
       c.apellido_paterno,
       c.apellido_materno,
       c.nombre_comercial,
       c.fecha_alta,
       c.estado,
       c.origen,
       c.observaciones,
       c.created_at,
       c.updated_at,
       (
         SELECT cc.valor
         FROM contactos_cliente cc
         WHERE cc.cliente_id = c.id
           AND cc.tipo IN ('TELEFONO', 'WHATSAPP')
           AND cc.activo = 1
         ORDER BY cc.es_principal DESC, cc.id ASC
         LIMIT 1
       ) AS telefono,
       (
         SELECT cc.valor
         FROM contactos_cliente cc
         WHERE cc.cliente_id = c.id
           AND cc.tipo = 'WHATSAPP'
           AND cc.activo = 1
         ORDER BY cc.es_principal DESC, cc.id ASC
         LIMIT 1
       ) AS whatsapp,
       (
         SELECT cc.valor
         FROM contactos_cliente cc
         WHERE cc.cliente_id = c.id
           AND cc.tipo = 'EMAIL'
           AND cc.activo = 1
         ORDER BY cc.es_principal DESC, cc.id ASC
         LIMIT 1
       ) AS correo,
       d.id AS direccion_id,
       d.calle,
       d.numero_exterior,
       d.numero_interior,
       d.colonia,
       d.codigo_postal,
       d.municipio,
       d.estado_geografico,
       d.pais,
       d.referencias,
       d.latitud,
       d.longitud
     FROM clientes c
     LEFT JOIN direcciones_cliente d
       ON d.cliente_id = c.id
      AND d.activo = 1
      AND d.tipo = 'DOMICILIO'
     WHERE c.id = ?
     ORDER BY d.es_principal DESC, d.id ASC
     LIMIT 1`,
    [clienteId]
  );

  return filas[0] || null;
}

async function listarClientesConsolidados() {
  const [clientes] = await pool.query(
    `SELECT
       c.id,
       MAX(c.folio) AS folio,
       TRIM(
         CONCAT_WS(
           ' ',
           MAX(c.nombres),
           MAX(c.apellido_paterno),
           MAX(c.apellido_materno)
         )
       ) AS nombre,
       MAX(c.tipo_persona) AS tipo_persona,
       MAX(c.estado) AS estado_cliente,
       MAX(c.fecha_alta) AS fecha_alta,
       (
         SELECT cc.valor
         FROM contactos_cliente cc
         WHERE cc.cliente_id = c.id
           AND cc.tipo IN ('TELEFONO', 'WHATSAPP')
           AND cc.activo = 1
         ORDER BY cc.es_principal DESC, cc.id ASC
         LIMIT 1
       ) AS telefono,
       (
         SELECT cc.valor
         FROM contactos_cliente cc
         WHERE cc.cliente_id = c.id
           AND cc.tipo = 'EMAIL'
           AND cc.activo = 1
         ORDER BY cc.es_principal DESC, cc.id ASC
         LIMIT 1
       ) AS correo,
       GROUP_CONCAT(
         DISTINCT COALESCE(pi.nombre, ptv.nombre)
         ORDER BY s.id ASC
         SEPARATOR ', '
       ) AS plan_nombre,
       GROUP_CONCAT(
         DISTINCT COALESCE(ts.codigo, ts.nombre)
         ORDER BY s.id ASC
         SEPARATOR ', '
       ) AS tipos_servicio,
       COUNT(DISTINCT s.id) AS total_servicios,
       MAX(pi.velocidad_bajada_mbps) AS velocidad_bajada_mbps,
       MAX(pi.velocidad_subida_mbps) AS velocidad_subida_mbps,
       COALESCE(
         SUM(DISTINCT COALESCE(s.precio_personalizado, pi.precio, ptv.precio)),
         0
       ) AS plan_precio,
       GROUP_CONCAT(
         DISTINCT s.dia_corte
         ORDER BY s.dia_corte ASC
         SEPARATOR ','
       ) AS dias_corte,
       GROUP_CONCAT(
         DISTINCT es.codigo
         ORDER BY s.id ASC
         SEPARATOR ', '
       ) AS estado_servicio_codigo,
       GROUP_CONCAT(
         DISTINCT es.nombre
         ORDER BY s.id ASC
         SEPARATOR ', '
       ) AS estado_servicio
     FROM clientes c
     LEFT JOIN servicios s
       ON s.cliente_id = c.id
     LEFT JOIN tipos_servicio ts
       ON ts.id = s.tipo_servicio_id
     LEFT JOIN servicios_internet si
       ON si.servicio_id = s.id
     LEFT JOIN planes_internet pi
       ON pi.id = si.plan_internet_id
     LEFT JOIN servicios_tv stv
       ON stv.servicio_id = s.id
     LEFT JOIN paquetes_tv ptv
       ON ptv.id = stv.paquete_tv_id
     LEFT JOIN estados_servicio es
       ON es.id = s.estado_servicio_id
     GROUP BY c.id
     ORDER BY c.id DESC`
  );

  return clientes;
}

async function upsertContactoPrincipal(conexion, clienteId, tipo, valor) {
  if (!valor) return;

  const [existentes] = await conexion.query(
    `SELECT id
     FROM contactos_cliente
     WHERE cliente_id = ?
       AND tipo = ?
       AND activo = 1
     ORDER BY es_principal DESC, id ASC
     LIMIT 1`,
    [clienteId, tipo]
  );

  if (existentes.length > 0) {
    await conexion.query(
      `UPDATE contactos_cliente
       SET valor = ?, es_principal = 1
       WHERE id = ?`,
      [valor, existentes[0].id]
    );
  } else {
    await conexion.query(
      `INSERT INTO contactos_cliente
         (cliente_id, tipo, valor, es_principal, activo)
       VALUES (?, ?, ?, 1, 1)`,
      [clienteId, tipo, valor]
    );
  }
}

async function upsertDireccionDomicilio(conexion, clienteId, datos) {
  const [dirs] = await conexion.query(
    `SELECT id
     FROM direcciones_cliente
     WHERE cliente_id = ?
       AND tipo = 'DOMICILIO'
       AND activo = 1
     ORDER BY es_principal DESC, id ASC
     LIMIT 1`,
    [clienteId]
  );

  if (dirs.length > 0) {
    await conexion.query(
      `UPDATE direcciones_cliente
       SET calle = ?,
           numero_exterior = ?,
           numero_interior = ?,
           colonia = ?,
           codigo_postal = ?,
           municipio = ?,
           estado_geografico = ?,
           pais = ?,
           referencias = ?,
           es_principal = 1
       WHERE id = ?`,
      [
        datos.calle,
        datos.numero_exterior,
        datos.numero_interior,
        datos.colonia,
        datos.codigo_postal,
        datos.municipio,
        datos.estado_geografico,
        datos.pais,
        datos.referencias,
        dirs[0].id,
      ]
    );
  } else {
    await conexion.query(
      `INSERT INTO direcciones_cliente
         (cliente_id, tipo, calle, numero_exterior, numero_interior, colonia,
          codigo_postal, municipio, estado_geografico, pais, referencias, es_principal, activo)
       VALUES (?, 'DOMICILIO', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
      [
        clienteId,
        datos.calle,
        datos.numero_exterior,
        datos.numero_interior,
        datos.colonia,
        datos.codigo_postal,
        datos.municipio,
        datos.estado_geografico,
        datos.pais,
        datos.referencias,
      ]
    );
  }
}

async function crearClienteServicio(datos, usuarioId = null) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const folio = await generarFolioCliente(conexion);
    const [resultado] = await conexion.query(
      `INSERT INTO clientes
         (folio, tipo_persona, nombres, apellido_paterno, apellido_materno,
          nombre_comercial, fecha_alta, estado, origen, observaciones, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, CURDATE(), 'ACTIVO', 'PORTAL_SAGA', ?, ?)`,
      [
        folio,
        datos.tipo_persona,
        datos.nombres,
        datos.apellido_paterno,
        datos.apellido_materno,
        datos.nombre_comercial,
        datos.observaciones,
        usuarioId,
      ]
    );

    const clienteId = resultado.insertId;

    await upsertContactoPrincipal(conexion, clienteId, "TELEFONO", datos.telefono);
    await upsertContactoPrincipal(
      conexion,
      clienteId,
      "WHATSAPP",
      datos.whatsapp || datos.telefono
    );
    if (datos.correo) {
      await upsertContactoPrincipal(conexion, clienteId, "EMAIL", datos.correo);
    }

    await upsertDireccionDomicilio(conexion, clienteId, datos);

    await conexion.commit();
    return await obtenerDetalleClientePorId(clienteId);
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }
}

async function actualizarClienteServicio(clienteId, datos) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [existentes] = await conexion.query(
      "SELECT id FROM clientes WHERE id = ? LIMIT 1",
      [clienteId]
    );
    if (existentes.length === 0) {
      throw crearErrorHttp(404, "Cliente no encontrado.");
    }

    await conexion.query(
      `UPDATE clientes
       SET tipo_persona = ?,
           nombres = ?,
           apellido_paterno = ?,
           apellido_materno = ?,
           nombre_comercial = ?,
           observaciones = ?
       WHERE id = ?`,
      [
        datos.tipo_persona,
        datos.nombres,
        datos.apellido_paterno,
        datos.apellido_materno,
        datos.nombre_comercial,
        datos.observaciones,
        clienteId,
      ]
    );

    await upsertContactoPrincipal(conexion, clienteId, "TELEFONO", datos.telefono);
    await upsertContactoPrincipal(
      conexion,
      clienteId,
      "WHATSAPP",
      datos.whatsapp || datos.telefono
    );
    if (datos.correo) {
      await upsertContactoPrincipal(conexion, clienteId, "EMAIL", datos.correo);
    }

    await upsertDireccionDomicilio(conexion, clienteId, datos);

    await conexion.commit();
    return await obtenerDetalleClientePorId(clienteId);
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }
}

async function cambiarEstadoClienteServicio(clienteId, nuevoEstado) {
  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      "SELECT id, estado FROM clientes WHERE id = ? LIMIT 1",
      [clienteId]
    );
    if (filas.length === 0) {
      throw crearErrorHttp(404, "Cliente no encontrado.");
    }

    await conexion.query(
      "UPDATE clientes SET estado = ? WHERE id = ?",
      [nuevoEstado, clienteId]
    );

    let automatizacion = "";
    if (nuevoEstado === "INACTIVO") {
      const [resSrv] = await conexion.query(
        `UPDATE servicios s
         INNER JOIN estados_servicio es_actual ON es_actual.id = s.estado_servicio_id
         INNER JOIN estados_servicio es_susp ON es_susp.codigo = 'SUSPENDIDO'
         SET s.estado_servicio_id = es_susp.id
         WHERE s.cliente_id = ?
           AND es_actual.codigo = 'ACTIVO'`,
        [clienteId]
      );
      automatizacion = `${resSrv.affectedRows || 0} servicio(s) pasados a Suspendido`;
    } else if (nuevoEstado === "BAJA") {
      const [resSrv] = await conexion.query(
        `UPDATE servicios s
         INNER JOIN estados_servicio es_actual ON es_actual.id = s.estado_servicio_id
         INNER JOIN estados_servicio es_baja ON es_baja.codigo IN ('PROCESO_BAJA', 'BAJA')
         SET s.estado_servicio_id = es_baja.id
         WHERE s.cliente_id = ?
           AND es_actual.codigo NOT IN ('BAJA', 'CANCELADO')
         ORDER BY FIELD(es_baja.codigo, 'PROCESO_BAJA', 'BAJA')
         LIMIT 1`,
        [clienteId]
      );
      automatizacion = `${resSrv.affectedRows || 0} servicio(s) actualizados por baja`;
    }

    await conexion.commit();
    const cliente = await obtenerDetalleClientePorId(clienteId);
    return {
      cliente,
      mensaje: `Estado del cliente actualizado a ${nuevoEstado}`,
      automatizacion,
    };
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }
}

module.exports = {
  crearErrorHttp,
  obtenerDetalleClientePorId,
  listarClientesConsolidados,
  crearClienteServicio,
  actualizarClienteServicio,
  cambiarEstadoClienteServicio,
};