"use strict";

function esEnteroPositivo(v) {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0;
}

function esNumeroNoNegativo(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0;
}

function validarCrearCargo(req) {
  const body = req.body || {};
  const errores = {};

  if (!esEnteroPositivo(body.cliente_id)) {
    errores.cliente_id = "El cliente es obligatorio";
  }
  if (!esEnteroPositivo(body.concepto_cobro_id)) {
    errores.concepto_cobro_id = "El concepto de cobro es obligatorio";
  }
  if (!esNumeroNoNegativo(body.subtotal) || Number(body.subtotal) <= 0) {
    errores.subtotal = "El subtotal debe ser mayor a 0";
  }

  const descuento = body.descuento ?? 0;
  const impuestos = body.impuestos ?? 0;

  if (!esNumeroNoNegativo(descuento)) {
    errores.descuento = "El descuento no puede ser negativo";
  } else if (Number(descuento) > Number(body.subtotal)) {
    errores.descuento = "El descuento no puede superar el subtotal";
  }

  if (!esNumeroNoNegativo(impuestos)) {
    errores.impuestos = "Los impuestos no pueden ser negativos";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.fecha_vencimiento || "").trim())) {
    errores.fecha_vencimiento =
      "La fecha de vencimiento debe tener formato YYYY-MM-DD";
  }

  if (Object.keys(errores).length > 0) {
    return { ok: false, mensaje: Object.values(errores)[0], errores };
  }

  return { ok: true };
}

function validarGenerarMensualidades(req) {
  const body = req.body || {};
  const periodo = String(body.periodo || "").trim();
  const errores = {};

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) {
    errores.periodo = "El periodo debe tener formato YYYY-MM (ej. 2026-12)";
  }

  if (
    body.cliente_id !== undefined &&
    body.cliente_id !== null &&
    body.cliente_id !== "" &&
    !esEnteroPositivo(body.cliente_id)
  ) {
    errores.cliente_id = "El cliente seleccionado no es válido";
  }

  if (Object.keys(errores).length > 0) {
    return { ok: false, mensaje: Object.values(errores)[0], errores };
  }

  return { ok: true };
}

function validarRegistrarPago(req) {
  const body = req.body || {};
  const errores = {};
  const detalles = Array.isArray(body.detalles) ? body.detalles : [];

  if (!esEnteroPositivo(body.cliente_id)) {
    errores.cliente_id = "El cliente es obligatorio para registrar un pago";
  }

  if (detalles.length === 0) {
    errores.detalles = "Debes agregar al menos un método de pago";
  } else {
    const metodosVistos = new Set();
    detalles.forEach((d, idx) => {
      const metodoId = Number(d?.metodo_pago_id);
      const monto = Number(d?.monto);
      if (!esEnteroPositivo(metodoId)) {
        errores[`detalles.${idx}.metodo_pago_id`] = "Método de pago inválido";
      } else if (metodosVistos.has(metodoId)) {
        errores[`detalles.${idx}.metodo_pago_id`] =
          "No repitas el mismo método de pago en el mismo recibo";
      } else {
        metodosVistos.add(metodoId);
      }

      if (!Number.isFinite(monto) || monto <= 0) {
        errores[`detalles.${idx}.monto`] =
          "El monto de cada método debe ser mayor a 0";
      }
    });
  }

  if (Object.keys(errores).length > 0) {
    return { ok: false, mensaje: Object.values(errores)[0], errores };
  }

  return { ok: true };
}

module.exports = {
  validarCrearCargo,
  validarGenerarMensualidades,
  validarRegistrarPago,
};