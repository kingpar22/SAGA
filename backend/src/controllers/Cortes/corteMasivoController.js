
"use strict";

const {
  simularCortesMasivos,
} = require("../../services/cortes/corteMasivoService");

// ======================================================
// CONSULTAR SIMULACIÓN DE CORTES MASIVOS
// SOLO LECTURA
// ======================================================

async function consultarSimulacionCortes(req, res) {
  try {
    const limite = req.query.limite === undefined
      ? 100
      : Number(req.query.limite);

    const desplazamiento =
      req.query.desplazamiento === undefined
        ? 0
        : Number(req.query.desplazamiento);

    if (
      !Number.isSafeInteger(limite) ||
      limite < 1 ||
      limite > 500
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: "limite debe estar entre 1 y 500",
      });
    }

    if (
      !Number.isSafeInteger(desplazamiento) ||
      desplazamiento < 0
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: "desplazamiento inválido",
      });
    }

    const resultado = await simularCortesMasivos({
      limite,
      desplazamiento,
    });

    return res.status(200).json({
      ok: true,
      mensaje: "Simulación de cortes realizada",
      ...resultado,
    });
  } catch (error) {
    console.error(
      "Error al simular cortes masivos:",
      error
    );

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al simular cortes masivos",
    });
  }
}

module.exports = {
  consultarSimulacionCortes,
};
