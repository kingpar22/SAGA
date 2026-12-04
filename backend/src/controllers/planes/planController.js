const pool = require("../../config/database");
const { randomUUID } = require("node:crypto");

const texto = (v) => (typeof v === "string" ? v.trim() : "");

const validarInternet = (body) => {
  const nombre = texto(body.nombre);
  const bajada = Number(body.velocidad_bajada_mbps);
  const subida = Number(body.velocidad_subida_mbps);
  const precio = Number(body.precio);
  const descripcion = texto(body.descripcion) || null;

  if (!nombre) return { error: "El nombre es obligatorio" };
  if (
    !Number.isFinite(bajada) ||
    bajada <= 0 ||
    !Number.isFinite(subida) ||
    subida <= 0
  ) {
    return {
      error: "Las velocidades de bajada y subida deben ser mayores a 0",
    };
  }
  if (!Number.isFinite(precio) || precio < 0) {
    return {
      error: "El precio debe ser un número válido mayor o igual a 0",
    };
  }

  return { nombre, bajada, subida, precio, descripcion };
};

const validarTv = (body) => {
  const nombre = texto(body.nombre);
  const precio = Number(body.precio);
  const descripcion = texto(body.descripcion) || null;

  if (!nombre) return { error: "El nombre del paquete de TV es obligatorio" };
  if (!Number.isFinite(precio) || precio < 0) {
    return {
      error: "El precio debe ser un número válido mayor o igual a 0",
    };
  }

  return { nombre, precio, descripcion };
};

// ==========================================
// PLANES DE INTERNET (planes_internet)
// ==========================================
const listarPlanes = async (req, res) => {
  try {
    const [planes] = await pool.query(`
      SELECT id, codigo, nombre, velocidad_bajada_mbps,
             velocidad_subida_mbps, precio, descripcion, activo,
             vigente_desde, vigente_hasta, created_at, updated_at
      FROM planes_internet
      ORDER BY activo DESC, precio ASC, nombre ASC
    `);
    return res.json({ ok: true, planes });
  } catch (error) {
    console.error("Error listando planes de internet:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al consultar los planes" });
  }
};

const crearPlan = async (req, res) => {
  try {
    const v = validarInternet(req.body || {});
    if (v.error) return res.status(400).json({ ok: false, mensaje: v.error });

    const codigo = `PLAN_${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;

    const [r] = await pool.query(
      `
      INSERT INTO planes_internet
      (codigo, nombre, velocidad_bajada_mbps, velocidad_subida_mbps,
       precio, descripcion, activo, vigente_desde, vigente_hasta)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `,
      [codigo, v.nombre, v.bajada, v.subida, v.precio, v.descripcion, null, null]
    );

    return res.status(201).json({
      ok: true,
      mensaje: `Plan ${v.nombre} creado correctamente`,
      id: r.insertId,
    });
  } catch (error) {
    console.error("Error creando plan de internet:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al crear el plan" });
  }
};

const editarPlan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ ok: false, mensaje: "Plan no válido" });

    const v = validarInternet(req.body || {});
    if (v.error) return res.status(400).json({ ok: false, mensaje: v.error });

    const [[existe]] = await pool.query(
      "SELECT id FROM planes_internet WHERE id = ? LIMIT 1",
      [id]
    );
    if (!existe) return res.status(404).json({ ok: false, mensaje: "Plan no encontrado" });

    await pool.query(
      `
      UPDATE planes_internet
      SET nombre = ?, velocidad_bajada_mbps = ?,
          velocidad_subida_mbps = ?, precio = ?, descripcion = ?
      WHERE id = ?
    `,
      [v.nombre, v.bajada, v.subida, v.precio, v.descripcion, id]
    );

    return res.json({
      ok: true,
      mensaje: `Plan ${v.nombre} actualizado correctamente`,
    });
  } catch (error) {
    console.error("Error editando plan de internet:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al editar el plan" });
  }
};

const cambiarEstadoPlan = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const activo = Number(req.body?.activo);
    if (!id || ![0, 1].includes(activo)) {
      return res
        .status(400)
        .json({ ok: false, mensaje: "Datos de estado no válidos" });
    }

    const [[plan]] = await pool.query(
      "SELECT id, nombre, activo FROM planes_internet WHERE id = ? LIMIT 1",
      [id]
    );
    if (!plan) return res.status(404).json({ ok: false, mensaje: "Plan no encontrado" });

    await pool.query(
      "UPDATE planes_internet SET activo = ? WHERE id = ?",
      [activo, id]
    );

    return res.json({
      ok: true,
      mensaje: `Plan ${plan.nombre} ${activo ? "activado" : "inactivado"} correctamente`,
    });
  } catch (error) {
    console.error("Error cambiando estado del plan:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al cambiar el estado del plan",
    });
  }
};

// ==========================================
// PLANES DE TELEVISIÓN (paquetes_tv)
// ==========================================
const listarPlanesTv = async (req, res) => {
  try {
    const [planes] = await pool.query(`
      SELECT id, codigo, nombre, precio, descripcion, activo
      FROM paquetes_tv
      ORDER BY activo DESC, precio ASC, nombre ASC
    `);
    return res.json({ ok: true, planes });
  } catch (error) {
    console.error("Error listando planes de TV:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al consultar los planes de TV" });
  }
};

const crearPlanTv = async (req, res) => {
  try {
    const v = validarTv(req.body || {});
    if (v.error) return res.status(400).json({ ok: false, mensaje: v.error });

    const codigo = `TV_${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;

    const [r] = await pool.query(
      `
      INSERT INTO paquetes_tv (codigo, nombre, precio, descripcion, activo)
      VALUES (?, ?, ?, ?, 1)
    `,
      [codigo, v.nombre, v.precio, v.descripcion]
    );

    return res.status(201).json({
      ok: true,
      mensaje: `Plan de TV ${v.nombre} creado correctamente`,
      id: r.insertId,
    });
  } catch (error) {
    console.error("Error creando plan de TV:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al crear el plan de TV" });
  }
};

const editarPlanTv = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ ok: false, mensaje: "Plan de TV no válido" });
    }

    const v = validarTv(req.body || {});
    if (v.error) return res.status(400).json({ ok: false, mensaje: v.error });

    const [[existe]] = await pool.query(
      "SELECT id FROM paquetes_tv WHERE id = ? LIMIT 1",
      [id]
    );
    if (!existe) {
      return res.status(404).json({ ok: false, mensaje: "Plan de TV no encontrado" });
    }

    await pool.query(
      `
      UPDATE paquetes_tv
      SET nombre = ?, precio = ?, descripcion = ?
      WHERE id = ?
    `,
      [v.nombre, v.precio, v.descripcion, id]
    );

    return res.json({
      ok: true,
      mensaje: `Plan de TV ${v.nombre} actualizado correctamente`,
    });
  } catch (error) {
    console.error("Error editando plan de TV:", error);
    return res
      .status(500)
      .json({ ok: false, mensaje: "Error interno al editar el plan de TV" });
  }
};

const cambiarEstadoPlanTv = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const activo = Number(req.body?.activo);
    if (!id || ![0, 1].includes(activo)) {
      return res
        .status(400)
        .json({ ok: false, mensaje: "Datos de estado no válidos" });
    }

    const [[plan]] = await pool.query(
      "SELECT id, nombre, activo FROM paquetes_tv WHERE id = ? LIMIT 1",
      [id]
    );
    if (!plan) {
      return res.status(404).json({ ok: false, mensaje: "Plan de TV no encontrado" });
    }

    await pool.query(
      "UPDATE paquetes_tv SET activo = ? WHERE id = ?",
      [activo, id]
    );

    return res.json({
      ok: true,
      mensaje: `Plan de TV ${plan.nombre} ${activo ? "activado" : "inactivado"} correctamente`,
    });
  } catch (error) {
    console.error("Error cambiando estado del plan de TV:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al cambiar el estado del plan de TV",
    });
  }
};

module.exports = {
  listarPlanes,
  crearPlan,
  editarPlan,
  cambiarEstadoPlan,
  listarPlanesTv,
  crearPlanTv,
  editarPlanTv,
  cambiarEstadoPlanTv,
};
