"use strict";

const {
  crearCargoIndividual,
  generarMensualidadesPeriodo,
  cancelarCargo,
} = require("../../services/Finanzas/cargosService");

async function postCrearCargo(req, res) {
  try {
    const cargo = await crearCargoIndividual({
      clienteId: Number(req.body?.cliente_id),
      servicioId: req.body?.servicio_id ? Number(req.body.servicio_id) : null,
      conceptoCobroId: Number(req.body?.concepto_cobro_id),
      periodo: req.body?.periodo || null,
      fechaVencimiento: req.body?.fecha_vencimiento,
      subtotal: req.body?.subtotal,
      descuento: req.body?.descuento ?? 0,
      impuestos: req.body?.impuestos ?? 0,
      usuarioId: req.usuario.id,
      req,
    });

    return res.status(201).json({
      ok: true,
      mensaje: `Cargo ${cargo.folio} generado correctamente`,
      cargo,
    });
  } catch (error) {
    console.error("Error al crear cargo:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al generar el cargo",
    });
  }
}

async function postGenerarMensualidades(req, res) {
  try {
    const resultado = await generarMensualidadesPeriodo({
      periodo: req.body?.periodo,
      clienteId: req.body?.cliente_id ? Number(req.body.cliente_id) : null,
      usuarioId: req.usuario.id,
      req,
    });

    return res.status(200).json({
      ok: true,
      mensaje: `Mensualidades ${resultado.periodo}: ${resultado.generados} generada(s), ${resultado.omitidos_duplicados} ya existente(s).`,
      resultado,
    });
  } catch (error) {
    console.error("Error al generar mensualidades:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al generar mensualidades",
    });
  }
}

async function patchCancelarCargo(req, res) {
  try {
    const resultado = await cancelarCargo({
      cargoId: Number(req.params.id),
      motivo: req.body?.motivo,
      usuarioId: req.usuario.id,
      req,
    });

    return res.status(200).json({
      ok: true,
      mensaje: `Cargo ${resultado.folio || resultado.id} cancelado correctamente`,
      cargo: resultado,
    });
  } catch (error) {
    console.error("Error al cancelar cargo:", error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : "Error interno al cancelar el cargo",
    });
  }
}

module.exports = {
  postCrearCargo,
  postGenerarMensualidades,
  patchCancelarCargo,
};