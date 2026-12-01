"use strict";

const {
  listarItems,
  crearItem,
  registrarMovimiento,
  listarMovimientos,
} = require("../../services/Inventario/inventarioService");

async function getItems(req, res) {
  try {
    const items = await listarItems({
      q: req.query.q,
      categoria: req.query.categoria,
      estado: req.query.estado,
    });
    return res.status(200).json({ ok: true, items });
  } catch (error) {
    console.error("Error al listar inventario:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status ? error.message : "Error interno al consultar inventario",
    });
  }
}

async function postItem(req, res) {
  try {
    const item = await crearItem({
      ...req.body,
      usuarioId: req.usuario?.id || null,
    });
    return res.status(201).json({
      ok: true,
      mensaje: "Artículo registrado en inventario",
      item,
    });
  } catch (error) {
    console.error("Error al crear artículo de inventario:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status ? error.message : "Error interno al registrar artículo",
    });
  }
}

async function postMovimiento(req, res) {
  try {
    const item = await registrarMovimiento(req.params.id, {
      ...req.body,
      usuarioId: req.usuario?.id || null,
    });
    return res.status(200).json({
      ok: true,
      mensaje: "Movimiento de inventario registrado",
      item,
    });
  } catch (error) {
    console.error("Error al registrar movimiento de inventario:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status ? error.message : "Error interno al registrar movimiento",
    });
  }
}

async function getMovimientos(req, res) {
  try {
    const movimientos = await listarMovimientos(req.query.item_id || null);
    return res.status(200).json({ ok: true, movimientos });
  } catch (error) {
    console.error("Error al consultar movimientos de inventario:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar movimientos",
    });
  }
}

module.exports = {
  getItems,
  postItem,
  postMovimiento,
  getMovimientos,
};