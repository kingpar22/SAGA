"use strict";

const TIPOS_PERSONA = new Set(["FISICA", "MORAL"]);
const ESTADOS_CLIENTE = new Set(["ACTIVO", "INACTIVO", "BAJA"]);

function limpiarTexto(val) {
  if (val === undefined || val === null) return "";
  return String(val).trim();
}

function esEnteroPositivo(val) {
  const num = Number(val);
  return Number.isSafeInteger(num) && num > 0;
}

function validarIdClienteParam(req) {
  const errores = {};
  if (!esEnteroPositivo(req.params?.id)) {
    errores.id = "El ID de cliente debe ser un entero positivo válido.";
  }
  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: "Parámetro de cliente no válido.",
      errores,
    };
  }
  return { ok: true, datos: { clienteId: Number(req.params.id) } };
}

function validarGuardarCliente(req) {
  const body = req.body || {};
  const errores = {};

  const tipoPersona = limpiarTexto(body.tipo_persona || "FISICA").toUpperCase();
  const nombres = limpiarTexto(body.nombres);
  const apellidoPaterno = limpiarTexto(body.apellido_paterno);
  const apellidoMaterno = limpiarTexto(body.apellido_materno);
  const nombreComercial = limpiarTexto(body.nombre_comercial);
  const telefono = limpiarTexto(body.telefono);
  const whatsapp = limpiarTexto(body.whatsapp);
  const correo = limpiarTexto(body.correo);
  const calle = limpiarTexto(body.calle);
  const numeroExterior = limpiarTexto(body.numero_exterior);
  const numeroInterior = limpiarTexto(body.numero_interior);
  const colonia = limpiarTexto(body.colonia);
  const codigoPostal = limpiarTexto(body.codigo_postal);
  const municipio = limpiarTexto(body.municipio);
  const estadoGeografico = limpiarTexto(body.estado_geografico);

  if (!TIPOS_PERSONA.has(tipoPersona)) {
    errores.tipo_persona = "Tipo de persona inválido (use FISICA o MORAL).";
  }

  if (!nombres || nombres.length < 2) {
    errores.nombres = "El nombre del cliente es obligatorio (mínimo 2 caracteres).";
  } else if (nombres.length > 150) {
    errores.nombres = "El nombre no puede exceder 150 caracteres.";
  }

  if (tipoPersona === "MORAL" && !nombreComercial && nombres.length < 3) {
    errores.nombre_comercial = "Indica el nombre comercial o razón social.";
  }

  const digitosTel = telefono.replace(/\D/g, "");
  if (!telefono || digitosTel.length < 7 || digitosTel.length > 15) {
    errores.telefono = "El teléfono es obligatorio y debe contener entre 7 y 15 dígitos.";
  }

  if (whatsapp) {
    const digitosWa = whatsapp.replace(/\D/g, "");
    if (digitosWa.length < 7 || digitosWa.length > 15) {
      errores.whatsapp = "El WhatsApp debe contener entre 7 y 15 dígitos.";
    }
  }

  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    errores.correo = "El correo electrónico no tiene un formato válido.";
  }

  if (!calle) {
    errores.calle = "La calle es obligatoria.";
  }
  if (!numeroExterior) {
    errores.numero_exterior = "El número exterior es obligatorio.";
  }
  if (!colonia) {
    errores.colonia = "La colonia es obligatoria.";
  }
  if (!codigoPostal || !/^[0-9A-Za-z\- ]{3,10}$/.test(codigoPostal)) {
    errores.codigo_postal = "El código postal es obligatorio (3 a 10 caracteres).";
  }
  if (!municipio) {
    errores.municipio = "El municipio es obligatorio.";
  }
  if (!estadoGeografico) {
    errores.estado_geografico = "El estado geográfico es obligatorio.";
  }

  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: "Revisa los campos obligatorios o con formato inválido del cliente.",
      errores,
    };
  }

  return {
    ok: true,
    datos: {
      tipo_persona: tipoPersona,
      nombres,
      apellido_paterno: apellidoPaterno || null,
      apellido_materno: apellidoMaterno || null,
      nombre_comercial: nombreComercial || null,
      telefono,
      whatsapp: whatsapp || null,
      correo: correo || null,
      calle,
      numero_exterior: numeroExterior,
      numero_interior: numeroInterior || null,
      colonia,
      codigo_postal: codigoPostal,
      municipio,
      estado_geografico: estadoGeografico,
      pais: limpiarTexto(body.pais) || "México",
      referencias: limpiarTexto(body.referencias) || null,
      observaciones: limpiarTexto(body.observaciones) || null,
    },
  };
}

function validarCambioEstadoCliente(req) {
  const errores = {};
  if (!esEnteroPositivo(req.params?.id)) {
    errores.id = "ID de cliente no válido.";
  }

  const nuevoEstado = limpiarTexto(req.body?.estado).toUpperCase();
  if (!ESTADOS_CLIENTE.has(nuevoEstado)) {
    errores.estado = "Estado no válido. Valores permitidos: ACTIVO, INACTIVO, BAJA.";
  }

  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      mensaje: "Datos inválidos para cambiar el estado del cliente.",
      errores,
    };
  }

  return {
    ok: true,
    datos: {
      clienteId: Number(req.params.id),
      estado: nuevoEstado,
    },
  };
}

module.exports = {
  validarIdClienteParam,
  validarGuardarCliente,
  validarCambioEstadoCliente,
};