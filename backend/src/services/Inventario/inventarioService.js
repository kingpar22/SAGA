"use strict";

const pool = require("../../config/database");

async function listarItems({ q = "", categoria = "", estado = "" } = {}) {
  const condiciones = [];
  const params = [];

  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    condiciones.push(
      "(codigo LIKE ? OR nombre LIKE ? OR marca LIKE ? OR modelo LIKE ? OR numero_serie LIKE ?)"
    );
    params.push(like, like, like, like, like);
  }

  if (categoria && categoria !== "TODAS") {
    condiciones.push("categoria = ?");
    params.push(categoria);
  }

  if (estado && estado !== "TODOS") {
    condiciones.push("estado = ?");
    params.push(estado);
  }

  const whereSql = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT * FROM inventario_items ${whereSql} ORDER BY id DESC`,
    params
  );
  return rows;
}

async function crearItem(datos) {
  const codigo = String(datos.codigo || "").trim().toUpperCase();
  const nombre = String(datos.nombre || "").trim();
  const categoria = String(datos.categoria || "OTRO").trim().toUpperCase();
  const stockInicial = Number(datos.stock_actual ?? 0);

  if (!codigo || !nombre) {
    const err = new Error("El código y el nombre del artículo son obligatorios");
    err.status = 400;
    throw err;
  }

  if (!Number.isFinite(stockInicial) || stockInicial < 0) {
    const err = new Error("El stock inicial no puede ser negativo");
    err.status = 400;
    throw err;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO inventario_items
        (codigo, nombre, categoria, marca, modelo, numero_serie, mac_address,
         stock_actual, stock_minimo, costo_unitario, estado, ubicacion_almacen, notas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigo,
        nombre,
        categoria,
        datos.marca?.trim() || null,
        datos.modelo?.trim() || null,
        datos.numero_serie?.trim() || null,
        datos.mac_address?.trim() || null,
        stockInicial,
        Number(datos.stock_minimo ?? 1),
        Number(datos.costo_unitario ?? 0),
        stockInicial > 0 ? datos.estado || "DISPONIBLE" : datos.estado || "ASIGNADO",
        datos.ubicacion_almacen?.trim() || null,
        datos.notas?.trim() || null,
      ]
    );

    const itemId = result.insertId;

    if (stockInicial > 0) {
      await conn.query(
        `INSERT INTO inventario_movimientos
          (item_id, tipo_movimiento, cantidad, motivo, registrado_por)
         VALUES (?, 'ENTRADA', ?, 'Alta inicial de inventario', ?)`,
        [itemId, stockInicial, datos.usuarioId || null]
      );
    }

    await conn.commit();
    const [[creado]] = await conn.query(
      "SELECT * FROM inventario_items WHERE id = ?",
      [itemId]
    );
    return creado;
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      const dupErr = new Error("Ya existe un artículo con ese código o número de serie");
      dupErr.status = 409;
      throw dupErr;
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function registrarMovimiento(itemId, payload) {
  const id = Number(itemId);
  const tipo = String(payload.tipo_movimiento || "").trim().toUpperCase();
  const cantidad = Number(payload.cantidad);

  const tiposValidos = [
    "ENTRADA",
    "SALIDA",
    "ASIGNACION_CLIENTE",
    "ASIGNACION_TECNICO",
    "DEVOLUCION",
    "AJUSTE",
  ];

  if (!Number.isSafeInteger(id) || id <= 0) {
    const err = new Error("ID de artículo inválido");
    err.status = 400;
    throw err;
  }

  if (!tiposValidos.includes(tipo) || !Number.isInteger(cantidad) || cantidad <= 0) {
    const err = new Error("Tipo de movimiento o cantidad inválida");
    err.status = 400;
    throw err;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[item]] = await conn.query(
      "SELECT * FROM inventario_items WHERE id = ? FOR UPDATE",
      [id]
    );

    if (!item) {
      const err = new Error("Artículo de inventario no encontrado");
      err.status = 404;
      throw err;
    }

    let delta = 0;
    let nuevoEstado = item.estado;

    if (tipo === "ENTRADA" || tipo === "DEVOLUCION") {
      delta = cantidad;
      if (item.estado === "ASIGNADO" && delta > 0) nuevoEstado = "DISPONIBLE";
    } else if (
      tipo === "SALIDA" ||
      tipo === "ASIGNACION_CLIENTE" ||
      tipo === "ASIGNACION_TECNICO"
    ) {
      delta = -cantidad;
    } else if (tipo === "AJUSTE") {
      const signo = payload.sentido_ajuste === "RESTAR" ? -1 : 1;
      delta = signo * cantidad;
    }

    const nuevoStock = Number(item.stock_actual) + delta;
    if (nuevoStock < 0) {
      const err = new Error(
        `Stock insuficiente (disponible: ${item.stock_actual}, solicitado: ${cantidad})`
      );
      err.status = 400;
      throw err;
    }

    if (nuevoStock === 0 && tipo === "ASIGNACION_CLIENTE") {
      nuevoEstado = "ASIGNADO";
    } else if (nuevoStock > 0 && item.estado === "ASIGNADO") {
      nuevoEstado = "DISPONIBLE";
    }

    await conn.query(
      "UPDATE inventario_items SET stock_actual = ?, estado = ? WHERE id = ?",
      [nuevoStock, nuevoEstado, id]
    );

    await conn.query(
      `INSERT INTO inventario_movimientos
        (item_id, tipo_movimiento, cantidad, cliente_id, empleado_id, servicio_id,
         referencia, motivo, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        tipo,
        cantidad,
        payload.cliente_id ? Number(payload.cliente_id) : null,
        payload.empleado_id ? Number(payload.empleado_id) : null,
        payload.servicio_id ? Number(payload.servicio_id) : null,
        payload.referencia?.trim() || null,
        payload.motivo?.trim() || null,
        payload.usuarioId || null,
      ]
    );

    await conn.commit();

    const [[actualizado]] = await conn.query(
      "SELECT * FROM inventario_items WHERE id = ?",
      [id]
    );
    return actualizado;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function listarMovimientos(itemId = null) {
  const params = [];
  let whereSql = "";
  if (itemId) {
    whereSql = "WHERE m.item_id = ?";
    params.push(Number(itemId));
  }

  const [rows] = await pool.query(
    `SELECT
       m.*,
       i.codigo AS item_codigo,
       i.nombre AS item_nombre,
       u.username AS registrado_por_nombre
     FROM inventario_movimientos m
     INNER JOIN inventario_items i ON i.id = m.item_id
     LEFT JOIN usuarios u ON u.id = m.registrado_por
     ${whereSql}
     ORDER BY m.id DESC
     LIMIT 100`,
    params
  );
  return rows;
}

module.exports = {
  listarItems,
  crearItem,
  registrarMovimiento,
  listarMovimientos,
};