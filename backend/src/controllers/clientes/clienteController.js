"use strict";

const crypto = require("crypto");
const pool = require("../../config/database");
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

const normalizarTexto = (val) => {
  if (val === undefined || val === null) return "";
  return String(val).trim();
};

const esEnteroPositivo = (val) => {
  const num = Number(val);
  return Number.isSafeInteger(num) && num > 0;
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
// CIFRADO DE CREDENCIALES (PPPoE / XTREAM)
// ==========================================
const obtenerClaveCifrado = () => {
  const secreto =
    process.env.SAGA_CRED_KEY ||
    process.env.JWT_SECRET ||
    "saga-dev-key-cambiar";
  return crypto.createHash("sha256").update(secreto).digest();
};

const cifrarSecreto = (textoPlano) => {
  const limpio = normalizarTexto(textoPlano);
  if (!limpio) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    obtenerClaveCifrado(),
    iv
  );
  const enc = Buffer.concat([cipher.update(limpio, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
};

const descifrarSecreto = (valorAlmacenado) => {
  const raw = normalizarTexto(valorAlmacenado);
  if (!raw) return "";
  const partes = raw.split(":");
  if (partes.length !== 3) {
    return raw;
  }
  try {
    const [ivHex, tagHex, dataHex] = partes;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      obtenerClaveCifrado(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return dec.toString("utf8");
  } catch {
    return "";
  }
};

// ==========================================
// CRUD Y ESTADO DE CLIENTES (DELEGADO A SERVICE)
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
// CATÁLOGOS DE SERVICIO Y RED
// ==========================================
const obtenerCatalogosServicio = async (req, res) => {
  try {
    const [tipos] = await pool.query(
      "SELECT id, codigo, nombre FROM tipos_servicio WHERE activo = 1 ORDER BY id ASC"
    );
    const [estados] = await pool.query(
      "SELECT id, codigo, nombre FROM estados_servicio WHERE activo = 1 ORDER BY id ASC"
    );
    const [zonas] = await pool.query(
      "SELECT id, codigo, nombre FROM zonas WHERE activo = 1 ORDER BY nombre ASC"
    );
    const [planes] = await pool.query(
      `SELECT id, nombre, velocidad_bajada_mbps, velocidad_subida_mbps, precio
       FROM planes_internet
       WHERE activo = 1
       ORDER BY precio ASC, nombre ASC`
    );
    const [paquetesTv] = await pool.query(
      `SELECT id, nombre, precio
       FROM paquetes_tv
       WHERE activo = 1
       ORDER BY precio ASC, nombre ASC`
    );

    return res.json({
      ok: true,
      tipos,
      estados,
      zonas,
      planes,
      paquetes_tv: paquetesTv,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los catálogos de servicio.");
  }
};

const obtenerCatalogosRed = async (req, res) => {
  try {
    const [routers] = await pool.query(
      `SELECT id, codigo, nombre, ip_gestion, estado, escritura_habilitada
       FROM routers_mikrotik
       WHERE activo = 1
       ORDER BY nombre ASC`
    );
    const [nodos] = await pool.query(
      `SELECT id, codigo, nombre, zona_id
       FROM nodos
       WHERE activo = 1
       ORDER BY nombre ASC`
    );
    const [sectores] = await pool.query(
      `SELECT id, codigo, nombre, nodo_id
       FROM sectores
       WHERE activo = 1
       ORDER BY nombre ASC`
    );
    const [naps] = await pool.query(
      `SELECT id, codigo, nombre, zona_id, nodo_id
       FROM naps
       WHERE activo = 1
       ORDER BY codigo ASC`
    );

    return res.json({
      ok: true,
      routers,
      nodos,
      sectores,
      naps,
    });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los catálogos de red.");
  }
};

// ==========================================
// SERVICIOS, PAQUETE, TÉCNICOS, CREDENCIALES Y UBICACIÓN
// ==========================================
const obtenerServiciosCliente = async (req, res) => {
  const clienteId = Number(req.params.id);
  if (!esEnteroPositivo(clienteId)) {
    return res.status(400).json({ ok: false, mensaje: "ID de cliente no válido." });
  }

  try {
    const [filas] = await pool.query(
      `SELECT
         s.id,
         s.cliente_id,
         s.folio,
         s.nombre_servicio,
         s.tipo_servicio_id,
         ts.codigo AS tipo_codigo,
         ts.nombre AS tipo_nombre,
         s.zona_id,
         z.nombre AS zona_nombre,
         s.estado_servicio_id,
         es.codigo AS estado_codigo,
         es.nombre AS estado_nombre,
         s.fecha_alta,
         s.dia_corte,
         s.condiciones_especiales,
         s.dias_gracia,
         s.precio_personalizado,
         s.suspension_automatica,
         s.reactivacion_automatica,
         s.observaciones,
         si.plan_internet_id,
         pi.nombre AS plan_nombre,
         pi.precio AS plan_precio,
         si.tecnologia,
         si.ip_asignada,
         si.mac_cliente,
         si.perfil_red,
         si.router_mikrotik_id AS si_router_mikrotik_id,
         si.nodo_id,
         si.sector_id,
         si.puerto_nap_id,
         si.vlan_id AS si_vlan_id,
         stv.paquete_tv_id,
         ptv.nombre AS paquete_tv_nombre,
         ptv.precio AS paquete_tv_precio,
         stv.medio_conexion,
         stv.modo_entrega,
         stv.puerto_cliente,
         stv.router_mikrotik_id AS stv_router_mikrotik_id,
         stv.servidor_xtream_id AS stv_servidor_xtream_id,
         stv.vlan_id AS stv_vlan_id,
         COALESCE(si.router_mikrotik_id, stv.router_mikrotik_id, cpp.router_mikrotik_id) AS router_efectivo_id,
         rm.nombre AS router_nombre,
         rm.estado AS router_estado,
         rm.escritura_habilitada AS router_escritura_habilitada,
         n.nombre AS nodo_nombre,
         nap.codigo AS nap_codigo,
         cpp.id AS pppoe_id,
         cpp.router_mikrotik_id AS pppoe_router_id,
         cpp.username_pppoe,
         cpp.password_cifrado AS pppoe_password_cifrado,
         cpp.ip_remota AS pppoe_ip_remota,
         cpp.ip_local AS pppoe_ip_local,
         cpp.caller_id AS pppoe_caller_id,
         cpp.comentario_mikrotik AS pppoe_comentario,
         cpp.perfil_mikrotik AS pppoe_perfil,
         cpp.estado_deseado AS pppoe_estado_deseado,
         cpp.estado_sincronizacion AS pppoe_estado_sincronizacion,
         cpp.estado_real AS pppoe_estado_real,
         cxt.id AS xtream_id,
         cxt.servidor_xtream_id AS xtream_servidor_id,
         cxt.identificador_externo AS xtream_identificador_externo,
         cxt.username AS xtream_username,
         cxt.password_cifrado AS xtream_password_cifrado,
         cxt.conexiones_maximas AS xtream_conexiones_maximas,
         cxt.fecha_expiracion AS xtream_fecha_expiracion,
         cxt.estado AS xtream_estado,
         ub.id AS ubicacion_id,
         ub.calle AS ubicacion_calle,
         ub.numero_exterior AS ubicacion_numero_exterior,
         ub.numero_interior AS ubicacion_numero_interior,
         ub.colonia AS ubicacion_colonia,
         ub.codigo_postal AS ubicacion_codigo_postal,
         ub.municipio AS ubicacion_municipio,
         ub.estado_geografico AS ubicacion_estado_geografico,
         ub.referencias AS ubicacion_referencias,
         ub.latitud AS ubicacion_latitud,
         ub.longitud AS ubicacion_longitud,
         (
           SELECT li.sistema
           FROM logs_integracion li
           WHERE li.referencia_tipo = 'SERVICIO' AND li.referencia_id = s.id
           ORDER BY li.id DESC LIMIT 1
         ) AS ultimo_log_sistema,
         (
           SELECT li.resultado
           FROM logs_integracion li
           WHERE li.referencia_tipo = 'SERVICIO' AND li.referencia_id = s.id
           ORDER BY li.id DESC LIMIT 1
         ) AS ultimo_log_resultado,
         (
           SELECT li.mensaje
           FROM logs_integracion li
           WHERE li.referencia_tipo = 'SERVICIO' AND li.referencia_id = s.id
           ORDER BY li.id DESC LIMIT 1
         ) AS ultimo_log_mensaje
       FROM servicios s
       INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       INNER JOIN zonas z ON z.id = s.zona_id
       INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
       LEFT JOIN servicios_internet si ON si.servicio_id = s.id
       LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
       LEFT JOIN servicios_tv stv ON stv.servicio_id = s.id
       LEFT JOIN paquetes_tv ptv ON ptv.id = stv.paquete_tv_id
       LEFT JOIN cuentas_pppoe cpp ON cpp.servicio_id = s.id
       LEFT JOIN cuentas_xtream cxt ON cxt.servicio_id = s.id
       LEFT JOIN routers_mikrotik rm
         ON rm.id = COALESCE(si.router_mikrotik_id, stv.router_mikrotik_id, cpp.router_mikrotik_id)
       LEFT JOIN nodos n ON n.id = si.nodo_id
       LEFT JOIN naps nap ON nap.id = si.puerto_nap_id
       LEFT JOIN ubicaciones_servicio ub ON ub.servicio_id = s.id AND ub.activo = 1
       WHERE s.cliente_id = ?
       ORDER BY s.id DESC`,
      [clienteId]
    );

    const servicios = filas.map((fila) => ({
      ...fila,
      pppoe: fila.pppoe_id
        ? {
            id: fila.pppoe_id,
            router_mikrotik_id: fila.pppoe_router_id,
            username_pppoe: fila.username_pppoe,
            password: descifrarSecreto(fila.pppoe_password_cifrado),
            ip_remota: fila.pppoe_ip_remota,
            ip_local: fila.pppoe_ip_local,
            caller_id: fila.pppoe_caller_id,
            comentario_mikrotik: fila.pppoe_comentario,
            perfil_mikrotik: fila.pppoe_perfil,
            estado_deseado: fila.pppoe_estado_deseado,
            estado_sincronizacion: fila.pppoe_estado_sincronizacion,
            estado_real: fila.pppoe_estado_real,
          }
        : null,
      xtream: fila.xtream_id
        ? {
            id: fila.xtream_id,
            servidor_xtream_id: fila.xtream_servidor_id,
            identificador_externo: fila.xtream_identificador_externo,
            username: fila.xtream_username,
            password: descifrarSecreto(fila.xtream_password_cifrado),
            conexiones_maximas: fila.xtream_conexiones_maximas,
            fecha_expiracion: fila.xtream_fecha_expiracion,
            estado: fila.xtream_estado,
          }
        : null,
      ubicacion: fila.ubicacion_id
        ? {
            id: fila.ubicacion_id,
            calle: fila.ubicacion_calle,
            numero_exterior: fila.ubicacion_numero_exterior,
            numero_interior: fila.ubicacion_numero_interior,
            colonia: fila.ubicacion_colonia,
            codigo_postal: fila.ubicacion_codigo_postal,
            municipio: fila.ubicacion_municipio,
            estado_geografico: fila.ubicacion_estado_geografico,
            referencias: fila.ubicacion_referencias,
            latitud: fila.ubicacion_latitud,
            longitud: fila.ubicacion_longitud,
          }
        : null,
    }));

    return res.json({ ok: true, servicios });
  } catch (err) {
    return responderError(res, err, "No fue posible cargar los servicios del cliente.");
  }
};

const generarFolioServicio = async (conexion) => {
  const [filas] = await conexion.query(
    `SELECT folio
     FROM servicios
     WHERE folio REGEXP '^SRV-[0-9]+$'
     ORDER BY CAST(SUBSTRING(folio, 5) AS UNSIGNED) DESC
     LIMIT 1
     FOR UPDATE`
  );
  const ultimo = filas.length
    ? Number(String(filas[0].folio).replace("SRV-", ""))
    : 0;
  return `SRV-${String(ultimo + 1).padStart(6, "0")}`;
};

const crearServicioBase = async (req, res, codigoTipoEsperado) => {
  const clienteId = Number(req.params.id);
  if (!esEnteroPositivo(clienteId)) {
    return res.status(400).json({ ok: false, mensaje: "ID de cliente no válido." });
  }

  const body = req.body || {};
  const modoRegistro = normalizarTexto(body.modo_registro || "NUEVO").toUpperCase();
  const zonaId = Number(body.zona_id);
  const fechaAlta = normalizarTexto(body.fecha_alta) || new Date().toISOString().slice(0, 10);
  const diaCorte = Number(body.dia_corte);
  const nombreServicio = normalizarTexto(body.nombre_servicio) || null;
  const condicionesEspeciales = Boolean(body.condiciones_especiales);
  const diasGracia = condicionesEspeciales ? Math.max(0, Number(body.dias_gracia || 0)) : 0;
  const precioPersonalizado =
    condicionesEspeciales && body.precio_personalizado !== "" && body.precio_personalizado !== null
      ? Number(body.precio_personalizado)
      : null;
  const suspensionAutomatica = condicionesEspeciales
    ? Boolean(body.suspension_automatica)
    : true;
  const reactivacionAutomatica = condicionesEspeciales
    ? Boolean(body.reactivacion_automatica)
    : true;
  const observaciones = normalizarTexto(body.observaciones) || null;

  if (!esEnteroPositivo(zonaId)) {
    return res.status(400).json({ ok: false, mensaje: "Selecciona una zona válida." });
  }
  if (!Number.isInteger(diaCorte) || diaCorte < 1 || diaCorte > 31) {
    return res.status(400).json({ ok: false, mensaje: "El día de corte debe estar entre 1 y 31." });
  }

  if (codigoTipoEsperado === "INTERNET" && !esEnteroPositivo(body.plan_internet_id)) {
    return res.status(400).json({ ok: false, mensaje: "Selecciona un plan de Internet válido." });
  }
  if (codigoTipoEsperado === "TELEVISION" && !esEnteroPositivo(body.paquete_tv_id)) {
    return res.status(400).json({ ok: false, mensaje: "Selecciona un paquete de TV válido." });
  }

  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [clientes] = await conexion.query(
      "SELECT id FROM clientes WHERE id = ? LIMIT 1",
      [clienteId]
    );
    if (!clientes.length) {
      await conexion.rollback();
      return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado." });
    }

    const [tipos] = await conexion.query(
      "SELECT id FROM tipos_servicio WHERE codigo = ? AND activo = 1 LIMIT 1",
      [codigoTipoEsperado]
    );
    if (!tipos.length) {
      await conexion.rollback();
      return res.status(400).json({ ok: false, mensaje: "Tipo de servicio no configurado." });
    }

    const codigoEstadoInicial = modoRegistro === "EXISTENTE" ? "MIGRACION" : "PENDIENTE_INSTALACION";
    const [estados] = await conexion.query(
      `SELECT id
       FROM estados_servicio
       WHERE codigo = ? AND activo = 1
       LIMIT 1`,
      [codigoEstadoInicial]
    );
    const estadoServicioId = estados.length
      ? estados[0].id
      : (
          await conexion.query(
            "SELECT id FROM estados_servicio WHERE activo = 1 ORDER BY id ASC LIMIT 1"
          )
        )[0]?.id;

    const folio = await generarFolioServicio(conexion);
    const usuarioId = req.usuario?.id || req.user?.id || null;

    const [insSrv] = await conexion.query(
      `INSERT INTO servicios
         (cliente_id, folio, nombre_servicio, tipo_servicio_id, zona_id,
          estado_servicio_id, fecha_alta, dia_corte, condiciones_especiales,
          dias_gracia, precio_personalizado, suspension_automatica,
          reactivacion_automatica, observaciones, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clienteId,
        folio,
        nombreServicio,
        tipos[0].id,
        zonaId,
        estadoServicioId,
        fechaAlta,
        diaCorte,
        condicionesEspeciales ? 1 : 0,
        diasGracia,
        precioPersonalizado,
        suspensionAutomatica ? 1 : 0,
        reactivacionAutomatica ? 1 : 0,
        observaciones,
        usuarioId,
      ]
    );

    const servicioId = insSrv.insertId;

    if (codigoTipoEsperado === "INTERNET") {
      await conexion.query(
        `INSERT INTO servicios_internet (servicio_id, plan_internet_id)
         VALUES (?, ?)`,
        [servicioId, Number(body.plan_internet_id)]
      );
    } else {
      await conexion.query(
        `INSERT INTO servicios_tv (servicio_id, paquete_tv_id)
         VALUES (?, ?)`,
        [servicioId, Number(body.paquete_tv_id)]
      );
    }

    await conexion.commit();
    return res.status(201).json({
      ok: true,
      mensaje: `Servicio ${folio} registrado correctamente.`,
      servicio_id: servicioId,
      folio,
    });
  } catch (err) {
    await conexion.rollback();
    return responderError(res, err, "No fue posible registrar el servicio.");
  } finally {
    conexion.release();
  }
};

const crearServicioInternet = (req, res) => crearServicioBase(req, res, "INTERNET");
const crearServicioTV = (req, res) => crearServicioBase(req, res, "TELEVISION");

const actualizarPaqueteServicio = async (req, res) => {
  const clienteId = Number(req.params.id);
  const servicioId = Number(req.params.servicioId);
  if (!esEnteroPositivo(clienteId) || !esEnteroPositivo(servicioId)) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  const body = req.body || {};
  const motivo = normalizarTexto(body.motivo);
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT s.id, s.observaciones, ts.codigo AS tipo_codigo
       FROM servicios s
       INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       WHERE s.id = ? AND s.cliente_id = ?
       LIMIT 1
       FOR UPDATE`,
      [servicioId, clienteId]
    );
    if (!filas.length) {
      await conexion.rollback();
      return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado para el cliente." });
    }

    const servicio = filas[0];
    if (servicio.tipo_codigo === "INTERNET") {
      const planId = Number(body.plan_internet_id);
      if (!esEnteroPositivo(planId)) {
        await conexion.rollback();
        return res.status(400).json({ ok: false, mensaje: "Selecciona un plan de Internet válido." });
      }
      const [planes] = await conexion.query(
        "SELECT id, nombre FROM planes_internet WHERE id = ? AND activo = 1 LIMIT 1",
        [planId]
      );
      if (!planes.length) {
        await conexion.rollback();
        return res.status(404).json({ ok: false, mensaje: "Plan de Internet no encontrado o inactivo." });
      }
      await conexion.query(
        `INSERT INTO servicios_internet (servicio_id, plan_internet_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE plan_internet_id = VALUES(plan_internet_id)`,
        [servicioId, planId]
      );
    } else {
      const paqueteId = Number(body.paquete_tv_id);
      if (!esEnteroPositivo(paqueteId)) {
        await conexion.rollback();
        return res.status(400).json({ ok: false, mensaje: "Selecciona un paquete de TV válido." });
      }
      const [paquetes] = await conexion.query(
        "SELECT id, nombre FROM paquetes_tv WHERE id = ? AND activo = 1 LIMIT 1",
        [paqueteId]
      );
      if (!paquetes.length) {
        await conexion.rollback();
        return res.status(404).json({ ok: false, mensaje: "Paquete de TV no encontrado o inactivo." });
      }
      await conexion.query(
        `INSERT INTO servicios_tv (servicio_id, paquete_tv_id)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE paquete_tv_id = VALUES(paquete_tv_id)`,
        [servicioId, paqueteId]
      );
    }

    if (motivo) {
      const nota = `[Cambio paquete ${new Date().toISOString().slice(0, 10)}] ${motivo}`;
      const nuevaObs = servicio.observaciones ? `${servicio.observaciones}\n${nota}` : nota;
      await conexion.query(
        "UPDATE servicios SET observaciones = ? WHERE id = ?",
        [nuevaObs, servicioId]
      );
    }

    await conexion.commit();
    return res.json({ ok: true, mensaje: "Paquete del servicio actualizado correctamente." });
  } catch (err) {
    await conexion.rollback();
    return responderError(res, err, "No fue posible actualizar el paquete.");
  } finally {
    conexion.release();
  }
};

const actualizarDatosTecnicosServicio = async (req, res) => {
  const clienteId = Number(req.params.id);
  const servicioId = Number(req.params.servicioId);
  if (!esEnteroPositivo(clienteId) || !esEnteroPositivo(servicioId)) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  const body = req.body || {};
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT s.id, ts.codigo AS tipo_codigo
       FROM servicios s
       INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       WHERE s.id = ? AND s.cliente_id = ?
       LIMIT 1
       FOR UPDATE`,
      [servicioId, clienteId]
    );
    if (!filas.length) {
      await conexion.rollback();
      return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado." });
    }

    const tipoCodigo = filas[0].tipo_codigo;
    const routerId = esEnteroPositivo(body.router_mikrotik_id)
      ? Number(body.router_mikrotik_id)
      : null;
    const vlanId = esEnteroPositivo(body.vlan_id) ? Number(body.vlan_id) : null;

    if (tipoCodigo === "INTERNET") {
      const tecnologia = normalizarTexto(body.tecnologia) || "INALAMBRICO";
      const ipAsignada = normalizarTexto(body.ip_asignada) || null;
      const macCliente = normalizarTexto(body.mac_cliente) || null;
      const perfilRed = normalizarTexto(body.perfil_red) || null;
      const nodoId = esEnteroPositivo(body.nodo_id) ? Number(body.nodo_id) : null;
      const sectorId = esEnteroPositivo(body.sector_id) ? Number(body.sector_id) : null;
      const napId = esEnteroPositivo(body.puerto_nap_id) ? Number(body.puerto_nap_id) : null;

      await conexion.query(
        `INSERT INTO servicios_internet
           (servicio_id, tecnologia, ip_asignada, mac_cliente, perfil_red,
            router_mikrotik_id, nodo_id, sector_id, puerto_nap_id, vlan_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           tecnologia = VALUES(tecnologia),
           ip_asignada = VALUES(ip_asignada),
           mac_cliente = VALUES(mac_cliente),
           perfil_red = VALUES(perfil_red),
           router_mikrotik_id = VALUES(router_mikrotik_id),
           nodo_id = VALUES(nodo_id),
           sector_id = VALUES(sector_id),
           puerto_nap_id = VALUES(puerto_nap_id),
           vlan_id = VALUES(vlan_id)`,
        [
          servicioId,
          tecnologia,
          ipAsignada,
          macCliente,
          perfilRed,
          routerId,
          nodoId,
          sectorId,
          napId,
          vlanId,
        ]
      );
    } else {
      const medioConexion = normalizarTexto(body.medio_conexion) || "ETHERNET";
      const modoEntrega = normalizarTexto(body.modo_entrega) || "UNICAST";
      const puertoCliente = normalizarTexto(body.puerto_cliente) || null;
      const servidorXtreamId = esEnteroPositivo(body.servidor_xtream_id)
        ? Number(body.servidor_xtream_id)
        : null;

      await conexion.query(
        `INSERT INTO servicios_tv
           (servicio_id, medio_conexion, modo_entrega, puerto_cliente,
            servidor_xtream_id, router_mikrotik_id, vlan_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           medio_conexion = VALUES(medio_conexion),
           modo_entrega = VALUES(modo_entrega),
           puerto_cliente = VALUES(puerto_cliente),
           servidor_xtream_id = VALUES(servidor_xtream_id),
           router_mikrotik_id = VALUES(router_mikrotik_id),
           vlan_id = VALUES(vlan_id)`,
        [
          servicioId,
          medioConexion,
          modoEntrega,
          puertoCliente,
          servidorXtreamId,
          routerId,
          vlanId,
        ]
      );
    }

    await conexion.query(
      `INSERT INTO logs_integracion
         (sistema, referencia_tipo, referencia_id, operacion, resultado, codigo_externo, mensaje, payload_resumen)
       VALUES (?, 'SERVICIO', ?, 'ACTUALIZAR_DATOS_TECNICOS', 'OK', NULL, ?, ?)`,
      [
        tipoCodigo === "INTERNET" ? "MIKROTIK" : "XTREAM",
        servicioId,
        "Datos técnicos guardados en SAGA",
        JSON.stringify({
          cliente_id: clienteId,
          servicio_id: servicioId,
          usuario_operador: req.usuario?.id || null,
        }),
      ]
    );

    await conexion.commit();
    return res.json({ ok: true, mensaje: "Datos técnicos actualizados correctamente." });
  } catch (err) {
    await conexion.rollback();
    return responderError(res, err, "No fue posible guardar los datos técnicos.");
  } finally {
    conexion.release();
  }
};

const guardarCredencialesServicio = async (req, res) => {
  const clienteId = Number(req.params.id);
  const servicioId = Number(req.params.servicioId);
  if (!esEnteroPositivo(clienteId) || !esEnteroPositivo(servicioId)) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  const body = req.body || {};
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT s.id, ts.codigo AS tipo_codigo
       FROM servicios s
       INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
       WHERE s.id = ? AND s.cliente_id = ?
       LIMIT 1
       FOR UPDATE`,
      [servicioId, clienteId]
    );
    if (!filas.length) {
      await conexion.rollback();
      return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado." });
    }

    const tipoCodigo = filas[0].tipo_codigo;

    if (tipoCodigo === "INTERNET") {
      const usernamePppoe = normalizarTexto(body.username_pppoe || body.usuario);
      if (!usernamePppoe) {
        await conexion.rollback();
        return res.status(400).json({ ok: false, mensaje: "El usuario PPPoE es obligatorio." });
      }

      const passwordPlano = normalizarTexto(body.password);
      const passwordCifrado = passwordPlano ? cifrarSecreto(passwordPlano) : null;
      const routerId = esEnteroPositivo(body.router_mikrotik_id)
        ? Number(body.router_mikrotik_id)
        : null;
      const ipRemota = normalizarTexto(body.ip_remota) || null;
      const ipLocal = normalizarTexto(body.ip_local) || null;
      const callerId = normalizarTexto(body.caller_id) || null;
      const comentario = normalizarTexto(body.comentario_mikrotik) || null;
      const perfil = normalizarTexto(body.perfil_mikrotik) || null;
      const estadoDeseado = normalizarTexto(body.estado_deseado) || "ACTIVA";

      const [previos] = await conexion.query(
        "SELECT id, password_cifrado FROM cuentas_pppoe WHERE servicio_id = ? LIMIT 1",
        [servicioId]
      );

      if (previos.length > 0) {
        const passFinal = passwordCifrado || previos[0].password_cifrado;
        await conexion.query(
          `UPDATE cuentas_pppoe
           SET router_mikrotik_id = ?,
               username_pppoe = ?,
               password_cifrado = ?,
               ip_remota = ?,
               ip_local = ?,
               caller_id = ?,
               comentario_mikrotik = ?,
               perfil_mikrotik = ?,
               estado_deseado = ?,
               estado_sincronizacion = 'PENDIENTE'
           WHERE id = ?`,
          [
            routerId,
            usernamePppoe,
            passFinal,
            ipRemota,
            ipLocal,
            callerId,
            comentario,
            perfil,
            estadoDeseado,
            previos[0].id,
          ]
        );
      } else {
        await conexion.query(
          `INSERT INTO cuentas_pppoe
             (servicio_id, router_mikrotik_id, username_pppoe, password_cifrado,
              ip_remota, ip_local, caller_id, comentario_mikrotik,
              perfil_mikrotik, estado_deseado, estado_sincronizacion, estado_real)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE', 'DESCONOCIDA')`,
          [
            servicioId,
            routerId,
            usernamePppoe,
            passwordCifrado,
            ipRemota,
            ipLocal,
            callerId,
            comentario,
            perfil,
            estadoDeseado,
          ]
        );
      }
    } else {
      const usernameXtream = normalizarTexto(body.username || body.usuario);
      if (!usernameXtream) {
        await conexion.rollback();
        return res.status(400).json({ ok: false, mensaje: "El usuario Xtream es obligatorio." });
      }

      const passwordPlano = normalizarTexto(body.password);
      const passwordCifrado = passwordPlano ? cifrarSecreto(passwordPlano) : null;
      const servidorId = esEnteroPositivo(body.servidor_xtream_id)
        ? Number(body.servidor_xtream_id)
        : null;
      const identificadorExterno = normalizarTexto(body.identificador_externo) || null;
      const conexionesMax = Math.max(1, Number(body.conexiones_maximas || 1));
      const fechaExpiracion = normalizarTexto(body.fecha_expiracion) || null;
      const estado = normalizarTexto(body.estado) || "ACTIVA";

      const [previos] = await conexion.query(
        "SELECT id, password_cifrado FROM cuentas_xtream WHERE servicio_id = ? LIMIT 1",
        [servicioId]
      );

      if (previos.length > 0) {
        const passFinal = passwordCifrado || previos[0].password_cifrado;
        await conexion.query(
          `UPDATE cuentas_xtream
           SET servidor_xtream_id = ?,
               identificador_externo = ?,
               username = ?,
               password_cifrado = ?,
               conexiones_maximas = ?,
               fecha_expiracion = ?,
               estado = ?
           WHERE id = ?`,
          [
            servidorId,
            identificadorExterno,
            usernameXtream,
            passFinal,
            conexionesMax,
            fechaExpiracion,
            estado,
            previos[0].id,
          ]
        );
      } else {
        await conexion.query(
          `INSERT INTO cuentas_xtream
             (servicio_id, servidor_xtream_id, identificador_externo, username,
              password_cifrado, conexiones_maximas, fecha_expiracion, estado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            servicioId,
            servidorId,
            identificadorExterno,
            usernameXtream,
            passwordCifrado,
            conexionesMax,
            fechaExpiracion,
            estado,
          ]
        );
      }
    }

    await conexion.query(
      `INSERT INTO logs_integracion
         (sistema, referencia_tipo, referencia_id, operacion, resultado, codigo_externo, mensaje, payload_resumen)
       VALUES (?, 'SERVICIO', ?, 'ACTUALIZAR_CREDENCIALES', 'OK', NULL, ?, ?)`,
      [
        tipoCodigo === "INTERNET" ? "MIKROTIK" : "XTREAM",
        servicioId,
        "Credenciales actualizadas en SAGA (pendiente de sincronización)",
        JSON.stringify({
          cliente_id: clienteId,
          servicio_id: servicioId,
          usuario_operador: req.usuario?.id || null,
        }),
      ]
    );

    await conexion.commit();
    return res.json({ ok: true, mensaje: "Credenciales guardadas correctamente." });
  } catch (err) {
    await conexion.rollback();
    return responderError(res, err, "No fue posible guardar las credenciales.");
  } finally {
    conexion.release();
  }
};

const guardarUbicacionServicio = async (req, res) => {
  const clienteId = Number(req.params.id);
  const servicioId = Number(req.params.servicioId);
  if (!esEnteroPositivo(clienteId) || !esEnteroPositivo(servicioId)) {
    return res.status(400).json({ ok: false, mensaje: "Parámetros no válidos." });
  }

  const body = req.body || {};
  const calle = normalizarTexto(body.calle);
  if (!calle) {
    return res.status(400).json({ ok: false, mensaje: "La calle de instalación es obligatoria." });
  }

  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();

    const [servicios] = await conexion.query(
      "SELECT id FROM servicios WHERE id = ? AND cliente_id = ? LIMIT 1",
      [servicioId, clienteId]
    );
    if (!servicios.length) {
      await conexion.rollback();
      return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado." });
    }

    const numeroExterior = normalizarTexto(body.numero_exterior) || null;
    const numeroInterior = normalizarTexto(body.numero_interior) || null;
    const colonia = normalizarTexto(body.colonia) || null;
    const codigoPostal = normalizarTexto(body.codigo_postal) || null;
    const municipio = normalizarTexto(body.municipio) || null;
    const estadoGeografico = normalizarTexto(body.estado_geografico) || null;
    const referencias = normalizarTexto(body.referencias) || null;
    const latitud =
      body.latitud !== undefined && body.latitud !== null && body.latitud !== ""
        ? Number(body.latitud)
        : null;
    const longitud =
      body.longitud !== undefined && body.longitud !== null && body.longitud !== ""
        ? Number(body.longitud)
        : null;

    const [existentes] = await conexion.query(
      "SELECT id FROM ubicaciones_servicio WHERE servicio_id = ? AND activo = 1 LIMIT 1",
      [servicioId]
    );

    if (existentes.length > 0) {
      await conexion.query(
        `UPDATE ubicaciones_servicio
         SET calle = ?,
             numero_exterior = ?,
             numero_interior = ?,
             colonia = ?,
             codigo_postal = ?,
             municipio = ?,
             estado_geografico = ?,
             referencias = ?,
             latitud = ?,
             longitud = ?
         WHERE id = ?`,
        [
          calle,
          numeroExterior,
          numeroInterior,
          colonia,
          codigoPostal,
          municipio,
          estadoGeografico,
          referencias,
          latitud,
          longitud,
          existentes[0].id,
        ]
      );
    } else {
      await conexion.query(
        `INSERT INTO ubicaciones_servicio
           (servicio_id, calle, numero_exterior, numero_interior, colonia,
            codigo_postal, municipio, estado_geografico, referencias, latitud, longitud, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          servicioId,
          calle,
          numeroExterior,
          numeroInterior,
          colonia,
          codigoPostal,
          municipio,
          estadoGeografico,
          referencias,
          latitud,
          longitud,
        ]
      );
    }

    await conexion.commit();
    return res.json({ ok: true, mensaje: "Ubicación del servicio guardada." });
  } catch (err) {
    await conexion.rollback();
    return responderError(res, err, "No fue posible guardar la ubicación del servicio.");
  } finally {
    conexion.release();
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