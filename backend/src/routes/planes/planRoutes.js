"use strict";

const express = require("express");
const router = express.Router();

const { verificarToken } = require("../../middleware/authMiddleware");
const { requerirPermiso } = require("../../middleware/permisoMiddleware");
const { validarRequest } = require("../../middleware/validarRequest");
const {
  validarPayloadPlanInternet,
  validarPayloadPlanTv,
  validarEstadoPlan,
} = require("../../validators/Planes/planValidator");

const {
  listarPlanes,
  crearPlan,
  editarPlan,
  cambiarEstadoPlan,
  listarPlanesTv,
  crearPlanTv,
  editarPlanTv,
  cambiarEstadoPlanTv,
} = require("../../controllers/planes/planController");

// Planes de TV (paquetes_tv)
router.get("/tv", verificarToken, requerirPermiso("planes.ver"), listarPlanesTv);
router.post(
  "/tv",
  verificarToken,
  requerirPermiso("planes.crear"),
  validarRequest(validarPayloadPlanTv),
  crearPlanTv
);
router.put(
  "/tv/:id",
  verificarToken,
  requerirPermiso("planes.editar"),
  validarRequest(validarPayloadPlanTv),
  editarPlanTv
);
router.patch(
  "/tv/:id/estado",
  verificarToken,
  requerirPermiso("planes.estado"),
  validarRequest(validarEstadoPlan),
  cambiarEstadoPlanTv
);

// Planes de Internet (planes_internet)
router.get("/", verificarToken, requerirPermiso("planes.ver"), listarPlanes);
router.post(
  "/",
  verificarToken,
  requerirPermiso("planes.crear"),
  validarRequest(validarPayloadPlanInternet),
  crearPlan
);
router.put(
  "/:id",
  verificarToken,
  requerirPermiso("planes.editar"),
  validarRequest(validarPayloadPlanInternet),
  editarPlan
);
router.patch(
  "/:id/estado",
  verificarToken,
  requerirPermiso("planes.estado"),
  validarRequest(validarEstadoPlan),
  cambiarEstadoPlan
);

module.exports = router;