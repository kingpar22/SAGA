"use strict";

const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");
const { validarRequest } = require("../../middleware/validarRequest");
const {
  validarGuardarCliente,
  validarCambioEstadoCliente,
} = require("../../validators/Clientes/clienteValidator");

const {
  obtenerClientes,
  obtenerClientePorId,
  crearCliente,
  actualizarCliente,
  cambiarEstadoCliente,
  obtenerCatalogosServicio,
  obtenerCatalogosRed,
  obtenerServiciosCliente,
  actualizarPaqueteServicio,
  actualizarDatosTecnicosServicio,
  guardarCredencialesServicio,
  guardarUbicacionServicio,
  crearServicioInternet,
  crearServicioTV,
} = require("../../controllers/clientes/clienteController");

router.use(verificarToken);

const validarIdParam = (nombreParam = "id") => (req, res, next) => {
  const valor = Number(req.params[nombreParam]);
  if (!Number.isInteger(valor) || valor <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: `Parámetro ${nombreParam} no válido.`,
    });
  }
  return next();
};



// Catálogos (siempre antes de /:id)
router.get(
  "/catalogos/servicios",
  requerirPermiso("servicios.ver"),
  obtenerCatalogosServicio
);
router.get(
  "/catalogos/red",
  requerirPermiso("servicios.ver"),
  obtenerCatalogosRed
);

// CRUD y estado de clientes
router.get("/", requerirPermiso("clientes.ver"), obtenerClientes);
router.post(
  "/",
  requerirPermiso("clientes.crear"),
  validarRequest(validarGuardarCliente),
  crearCliente
);
router.get(
  "/:id",
  requerirPermiso("clientes.ver"),
  validarIdParam("id"),
  obtenerClientePorId
);
router.put(
  "/:id",
  requerirPermiso("clientes.editar"),
  validarIdParam("id"),
  validarRequest(validarGuardarCliente),
  actualizarCliente
);
router.patch(
  "/:id/estado",
  requerirPermiso("clientes.estado"),
  validarIdParam("id"),
  validarRequest(validarCambioEstadoCliente),
  cambiarEstadoCliente
);

// Servicios del cliente
router.get(
  "/:id/servicios",
  requerirPermiso("servicios.ver"),
  validarIdParam("id"),
  obtenerServiciosCliente
);
router.post(
  "/:id/servicios/internet",
  requerirPermiso("servicios.crear"),
  validarIdParam("id"),
  crearServicioInternet
);
router.post(
  "/:id/servicios/tv",
  requerirPermiso("servicios.crear"),
  validarIdParam("id"),
  crearServicioTV
);

// Edición de paquete, datos técnicos, credenciales y ubicación del servicio
router.patch(
  "/:id/servicios/:servicioId/paquete",
  requerirPermiso("servicios.editar"),
  validarIdParam("id"),
  validarIdParam("servicioId"),
  actualizarPaqueteServicio
);
router.patch(
  "/:id/servicios/:servicioId/tecnicos",
  requerirPermiso("servicios.editar"),
  validarIdParam("id"),
  validarIdParam("servicioId"),
  actualizarDatosTecnicosServicio
);
router.patch(
  "/:id/servicios/:servicioId/credenciales",
  requerirPermiso("servicios.editar"),
  validarIdParam("id"),
  validarIdParam("servicioId"),
  guardarCredencialesServicio
);
router.patch(
  "/:id/servicios/:servicioId/ubicacion",
  requerirPermiso("servicios.editar"),
  validarIdParam("id"),
  validarIdParam("servicioId"),
  guardarUbicacionServicio
);

module.exports = router;