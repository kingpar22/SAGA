const express = require("express");

const {
    verificarToken
} = require("../../middleware/authMiddleware");

const {
    requerirPermiso
} = require("../../middleware/permisoMiddleware");

const {
    obtenerClientes,
    obtenerClientePorId,
    crearCliente,
    actualizarCliente,
    cambiarEstadoCliente,
    obtenerCatalogosServicio,
    obtenerServiciosCliente,
    crearServicioInternet,
    crearServicioTV
} = require("../../controllers/clientes/clienteController");

const router = express.Router();

// Listado
router.get(
    "/",
    verificarToken,
    requerirPermiso("clientes.ver"),
    obtenerClientes
);


// Catálogos necesarios para registrar servicios
router.get(
    "/catalogos/servicios",
    verificarToken,
    requerirPermiso("servicios.ver"),
    obtenerCatalogosServicio
);

// Servicios del cliente
router.get(
    "/:id/servicios",
    verificarToken,
    requerirPermiso("servicios.ver"),
    obtenerServiciosCliente
);

// Agregar servicio de Internet
router.post(
    "/:id/servicios/internet",
    verificarToken,
    requerirPermiso("servicios.crear"),
    crearServicioInternet
);

// Agregar servicio de Televisión
router.post(
    "/:id/servicios/tv",
    verificarToken,
    requerirPermiso("servicios.crear"),
    crearServicioTV
);

// Detalle
router.get(
    "/:id",
    verificarToken,
    requerirPermiso("clientes.ver"),
    obtenerClientePorId
);

// Alta
router.post(
    "/",
    verificarToken,
    requerirPermiso("clientes.crear"),
    crearCliente
);

// Edición
router.put(
    "/:id",
    verificarToken,
    requerirPermiso("clientes.editar"),
    actualizarCliente
);

// Cambio de estado / baja lógica
router.patch(
    "/:id/estado",
    verificarToken,
    requerirPermiso("clientes.estado"),
    cambiarEstadoCliente
);

module.exports = router;
