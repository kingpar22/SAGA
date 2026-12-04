"use strict";

const texto = (v) => (typeof v === "string" ? v.trim() : "");

function validarPayloadPlanInternet(req) {
  const body = req.body || {};
  const errores = {};

  const nombre = texto(body.nombre);
  const bajada = Number(body.velocidad_bajada_mbps);
  const subida = Number(body.velocidad_subida_mbps);
  const precio = Number(body.precio);
  const descripcion = texto(body.descripcion) || null;

  if (!nombre) {
    errores.nombre = "El nombre es obligatorio";
  } else if (nombre.length > 150) {
    errores.nombre = "El nombre no puede exceder 150 caracteres";
  }

  if (!Number.isFinite(bajada) || bajada <= 0) {
    errores.velocidad_bajada_mbps =
      "La velocidad de bajada debe ser mayor a 0";
  }

  if (!Number.isFinite(subida) || subida <= 0) {
    errores.velocidad_subida_mbps =
      "La velocidad de subida debe ser mayor a 0";
  }

  if (!Number.isFinite(precio) || precio < 0) {
    errores.precio =
      "El precio debe ser un número válido mayor o igual a 0";
  }

  if (descripcion && descripcion.length > 500) {
    errores.descripcion = "La descripción no puede exceder 500 caracteres";
  }

  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: Object.values(errores)[0],
      errores,
    };
  }

  return {
    ok: true,
    datos: { nombre, bajada, subida, precio, descripcion },
  };
}

function validarPayloadPlanTv(req) {
  const body = req.body || {};
  const errores = {};

  const nombre = texto(body.nombre);
  const precio = Number(body.precio);
  const descripcion = texto(body.descripcion) || null;
  const codigoExterno = texto(body.codigo_externo) || null;

  if (!nombre) {
    errores.nombre = "El nombre del paquete de TV es obligatorio";
  } else if (nombre.length > 150) {
    errores.nombre = "El nombre no puede exceder 150 caracteres";
  }

  if (!Number.isFinite(precio) || precio < 0) {
    errores.precio =
      "El precio debe ser un número válido mayor o igual a 0";
  }

  if (descripcion && descripcion.length > 1000) {
    errores.descripcion = "La descripción no puede exceder 1000 caracteres";
  }

  if (codigoExterno && codigoExterno.length > 120) {
    errores.codigo_externo =
      "El código externo no puede exceder 120 caracteres";
  }

  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: Object.values(errores)[0],
      errores,
    };
  }

  return {
    ok: true,
    datos: { nombre, precio, descripcion, codigoExterno },
  };
}

function validarEstadoPlan(req) {
  const id = Number(req.params?.id);
  const activo = Number(req.body?.activo);
  const errores = {};

  if (!Number.isInteger(id) || id <= 0) {
    errores.id = "Identificador de plan no válido";
  }
  if (![0, 1].includes(activo)) {
    errores.activo = "El estado activo debe ser 0 o 1";
  }

  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: Object.values(errores)[0],
      errores,
    };
  }

  return { ok: true, datos: { id, activo } };
}

module.exports = {
  validarPayloadPlanInternet,
  validarPayloadPlanTv,
  validarEstadoPlan,
};