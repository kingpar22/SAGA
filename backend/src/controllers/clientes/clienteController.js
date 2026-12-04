"use strict";

const {
  validarIdClienteParam,
  validarGuardarCliente,
  validarCambioEstadoCliente,
} = require("../../validators/Clientes/clienteValidator");
const {
  obtenerDetalleClientePorId,
  listarClientesConsolidados,
  crearClienteServicio,
  actualizarClienteServicio,
  cambiarEstadoClienteServicio,
} = require("../../services/Clientes/clienteService");
const {
  obtenerCatalogosServicioData,
  obtenerCatalogosRedData,
  listarServiciosDeCliente,
  crearServicioCliente,
  cambiarPaqueteServicio,
  guardarDatosTecnicosServicio,
  actualizarCredencialesServicio,
  actualizarUbicacionServicio,
} = require("../../services/Clientes/servicioClienteService");

const esEnteroPositivo = (val) => {
  const num = Number(val);
  return Number.isSafeInteger(num) && num > 0;
};

const validarParClienteServicio = (req) => {
  const clienteId = Number(req.params.id);
  const servicioId = Number(req.params.servicioId);
  if (!esEnteroPositivo(clienteId) || !esEnteroPositivo(servicioId)) {
    return null;
  }
  return { clienteId, servicioId };
};

const responderError = (res, err, fallbackMensaje = "Error interno del servidor.") => {
  const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
  const payload = {
    ok: false,
    mensaje: err?.message || fallbackMensaje,
  };
  if (err?.errores) {
    payload.errores = err.errores;
  }
  if (status >= 500) {
    console.error("[clienteController]", err);
  }
  return res.status(status).json(payload);
};

// ==========================================
// CRUD Y ESTADO DE CLIENTES
// ==========================================
const obtenerClientes = async (req, res) => {
  try {
    const clientes = await listarClientesConsolidados();
    return res.json({ ok: true, clientes });
  } catch (err) {
    return responderError(res, err, "No fue posible obtener los clientes.");
  }
};

const obtenerClientePorId = async (req, res) => {
  const validacion = validarIdClienteParam(req);
  if (!validacion.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacion.mensaje,
      errores: validacion.errores,
    });
  }

  try {
    const cliente = await obtenerDetalleClientePorId(validacion.datos.clienteId);
    if (!cliente) {
      return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado." });
    }
    return res.json({ ok: true, cliente });
  } catch (err) {
    return responderError(res, err, "No fue posible consultar el cliente.");
  }
};

const crearCliente = async (req, res) => {
  const validacion = validarGuardarCliente(req);
  if (!validacion.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacion.mensaje,
      errores: validacion.errores,
    });
  }

  try {
    const usuarioId = req.usuario?.id || req.user?.id || null;
    const cliente = await crearClienteServicio(validacion.datos, usuarioId);
    return res.status(201).json({
      ok: true,
      mensaje: "Cliente creado correctamente.",
      cliente,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible crear el cliente.");
  }
};

const actualizarCliente = async (req, res) => {
  const validacionId = validarIdClienteParam(req);
  if (!validacionId.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacionId.mensaje,
      errores: validacionId.errores,
    });
  }

  const validacionBody = validarGuardarCliente(req);
  if (!validacionBody.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacionBody.mensaje,
      errores: validacionBody.errores,
    });
  }

  try {
    const cliente = await actualizarClienteServicio(
      validacionId.datos.clienteId,
      validacionBody.datos
    );
    return res.json({
      ok: true,
      mensaje: "Cliente actualizado correctamente.",
      cliente,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible actualizar el cliente.");
  }
};

const cambiarEstadoCliente = async (req, res) => {
  const validacion = validarCambioEstadoCliente(req);
  if (!validacion.ok) {
    return res.status(400).json({
      ok: false,
      mensaje: validacion.mensaje,
      errores: validacion.errores,
    });
  }

  try {
    const resultado = await cambiarEstadoClienteServicio(
      validacion.datos.clienteId,
      validacion.datos.estado
    );
    return res.json({
      ok: true,
      mensaje: resultado.mensaje,
      automatizacion: resultado.automatizacion,
      cliente: resultado.cliente,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible cambiar el estado del cliente.");
  }
};

// ==========================================
// CATÁLOGOS Y SERVICIOS
// ==========================================
const obtenerCatalogosServicio = async (req, res) => {
  try {
    const catalogos = await obtenerCatalogosServicioData();
    return res.json({ ok: true, ...catalogos });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los catálogos de servicio.");
  }
};

const obtenerCatalogosRed = async (req, res) => {
  try {
    const catalogos = await obtenerCatalogosRedData();
    return res.json({ ok: true, ...catalogos });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los catálogos de red.");
  }
};

const obtenerServiciosCliente = async (req, res) => {
  const clienteId = Number(req.params.id);
  if (!esEnteroPositivo(clienteId)) {
    return res.status(400).json({ ok: false, mensaje: "ID de cliente no válido." });
  }

  try {
    const servicios = await listarServiciosDeCliente(clienteId);
    return res.json({ ok: true, servicios });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los servicios del cliente.");
  }
};

const manejarAltaServicio = async (req, res, codigoTipoEsperado) => {
  const clienteId = Number(req.params.id);
  if (!esEnteroPositivo(clienteId)) {
    return res.status(400).json({ ok: false, mensaje: "ID de cliente no válido." });
  }

  try {
    const usuarioId = req.usuario?.id || req.user?.id || null;
    const resultado = await crearServicioCliente(
      clienteId,
      req.body || {},
      codigoTipoEsperado,
      usuarioId
    );
    return res.status(201).json({
      ok: true,
      ...resultado,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible registrar el servicio.");
  }
};

const crearServicioInternet = (req, res) => manejarAltaServicio(req, res, "INTERNET");
const crearServicioTV = (req, res) => manejarAltaServicio(req, res, "TELEVISION");

const actualizarPaqueteServicio = async (req, res) => {
  const ids = validarParClienteServicio(req);
  if (!ids) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  try {
    const mensaje = await cambiarPaqueteServicio(
      ids.clienteId,
      ids.servicioId,
      req.body || {}
    );
    return res.json({ ok: true, mensaje });
  } catch (err) {
    return responderError(res, err, "No fue posible actualizar el paquete.");
  }
};

const actualizarDatosTecnicosServicio = async (req, res) => {
  const ids = validarParClienteServicio(req);
  if (!ids) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  try {
    const usuarioId = req.usuario?.id || req.user?.id || null;
    const mensaje = await guardarDatosTecnicosServicio(
      ids.clienteId,
      ids.servicioId,
      req.body || {},
      usuarioId
    );
    return res.json({ ok: true, mensaje });
  } catch (err) {
    return responderError(res, err, "No fue posible guardar los datos técnicos.");
  }
};

const guardarCredencialesServicio = async (req, res) => {
  const ids = validarParClienteServicio(req);
  if (!ids) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  try {
    const usuarioId = req.usuario?.id || req.user?.id || null;
    const mensaje = await actualizarCredencialesServicio(
      ids.clienteId,
      ids.servicioId,
      req.body || {},
      usuarioId
    );
    return res.json({ ok: true, mensaje });
  } catch (err) {
    return responderError(res, err, "No fue posible guardar las credenciales.");
  }
};

const guardarUbicacionServicio = async (req, res) => {
  const ids = validarParClienteServicio(req);
  if (!ids) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  try {
    const mensaje = await actualizarUbicacionServicio(
      ids.clienteId,
      ids.servicioId,
      req.body || {}
    );
    return res.json({ ok: true, mensaje });
  } catch (err) {
    return responderError(res, err, "No fue posible guardar la ubicación del servicio.");
  }
};

module.exports = {
  obtenerClientes,
  obtenerClientePorId,
  crearCliente,
  actualizarCliente,
  cambiarEstadoCliente,
  obtenerCatalogosServicio,
  obtenerCatalogosRed,
  obtenerServiciosCliente,
  crearServicioInternet,
  crearServicioTV,
  actualizarPaqueteServicio,
  actualizarDatosTecnicosServicio,
  guardarCredencialesServicio,
  guardarUbicacionServicio,
};