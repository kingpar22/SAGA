const express = require("express");
const router = express.Router();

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
    crearServicioTV
} = require("../../controllers/clientes/clienteController");

// Si usas middlewares de autenticación y permisos, aplícalos aquí:
// const { verificarToken, exigirPermiso } = require("../middlewares/auth");

const validarIdParam = (nombreParam = "id") => (req, res, next) => {
    const valor = Number(req.params[nombreParam]);
    if (!Number.isInteger(valor) || valor <= 0) {
        return res.status(400).json({
            ok: false,
            mensaje: `Parámetro ${nombreParam} no válido`
        });
    }
    return next();
};

// Catálogos (siempre antes de /:id)
router.get("/catalogos/servicios", obtenerCatalogosServicio);
router.get("/catalogos/red", obtenerCatalogosRed);

// CRUD y estado de clientes
router.get("/", obtenerClientes);
router.post("/", crearCliente);
router.get("/:id", validarIdParam("id"), obtenerClientePorId);
router.put("/:id", validarIdParam("id"), actualizarCliente);
router.patch("/:id/estado", validarIdParam("id"), cambiarEstadoCliente);

// Servicios del cliente
router.get("/:id/servicios", validarIdParam("id"), obtenerServiciosCliente);
router.post("/:id/servicios/internet", validarIdParam("id"), crearServicioInternet);
router.post("/:id/servicios/tv", validarIdParam("id"), crearServicioTV);

// Edición de paquete, datos técnicos, credenciales y ubicación del servicio
router.patch(
    "/:id/servicios/:servicioId/paquete",
    validarIdParam("id"),
    validarIdParam("servicioId"),
    actualizarPaqueteServicio
);
router.patch(
    "/:id/servicios/:servicioId/tecnicos",
    validarIdParam("id"),
    validarIdParam("servicioId"),
    actualizarDatosTecnicosServicio
);
router.patch(
    "/:id/servicios/:servicioId/credenciales",
    validarIdParam("id"),
    validarIdParam("servicioId"),
    guardarCredencialesServicio
);
router.patch(
    "/:id/servicios/:servicioId/ubicacion",
    validarIdParam("id"),
    validarIdParam("servicioId"),
    guardarUbicacionServicio
);

module.exports = router;