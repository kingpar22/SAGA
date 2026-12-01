"use strict";

const CATEGORIAS_VALIDAS = [
  "ONU_ONT",
  "ROUTER",
  "ANTENA",
  "CABLE_FIBRA",
  "HERRAMIENTA",
  "OTRO",
];

const ESTADOS_VALIDOS = ["DISPONIBLE", "ASIGNADO", "DANADO", "BAJA"];

const TIPOS_MOVIMIENTO_VALIDOS = [
  "ENTRADA",
  "SALIDA",
  "ASIGNACION_CLIENTE",
  "ASIGNACION_TECNICO",
  "DEVOLUCION",
  "AJUSTE",
];

const REGEX_CODIGO = /^[A-Z0-9._-]{2,50}$/;
const REGEX_MAC = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;

function validarCrearItem(req) {
  const body = req.body || {};
  const errores = {};

  const codigo = String(body.codigo || "").trim().toUpperCase();
  const nombre = String(body.nombre || "").trim();
  const categoriaRaw = String(body.categoria || "OTRO").trim().toUpperCase();
  const mac = body.mac_address ? String(body.mac_address).trim() : null;
  const stockActual = Number(body.stock_actual ?? 0);
  const stockMinimo = Number(body.stock_minimo ?? 1);
  const costoUnitario = Number(body.costo_unitario ?? 0);

  if (!codigo) {
    errores.codigo = "El código del artículo es obligatorio";
  } else if (!REGEX_CODIGO.test(codigo)) {
    errores.codigo = "El código debe tener 2-50 caracteres (letras, números, -, _ o .)";
  }

  if (!nombre || nombre.length < 3) {
    errores.nombre = "El nombre del artículo es obligatorio (mínimo 3 caracteres)";
  }

  if (!CATEGORIAS_VALIDAS.includes(categoriaRaw)) {
    errores.categoria = `Categoría inválida. Permitidas: ${CATEGORIAS_VALIDAS.join(", ")}`;
  }

  if (mac && !REGEX_MAC.test(mac)) {
    errores.mac_address = "Formato de dirección MAC inválido (ej. AA:BB:CC:DD:EE:FF)";
  }

  if (!Number.isInteger(stockActual) || stockActual < 0) {
    errores.stock_actual = "El stock inicial debe ser un entero mayor o igual a 0";
  }

  if (!Number.isInteger(stockMinimo) || stockMinimo < 0) {
    errores.stock_minimo = "El stock mínimo debe ser un entero mayor o igual a 0";
  }

  if (!Number.isFinite(costoUnitario) || costoUnitario < 0) {
    errores.costo_unitario = "El costo unitario debe ser un número mayor o igual a 0";
  }

  const estadoSolicitado = body.estado ? String(body.estado).trim().toUpperCase() : "";
  if (estadoSolicitado && !ESTADOS_VALIDOS.includes(estadoSolicitado)) {
    errores.estado = `Estado inválido. Permitidos: ${ESTADOS_VALIDOS.join(", ")}`;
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
    datos: {
      codigo,
      nombre,
      categoria: categoriaRaw,
      marca: body.marca ? String(body.marca).trim() : null,
      modelo: body.modelo ? String(body.modelo).trim() : null,
      numero_serie: body.numero_serie ? String(body.numero_serie).trim() : null,
      mac_address: mac ? mac.toUpperCase() : null,
      stock_actual: stockActual,
      stock_minimo: stockMinimo,
      costo_unitario: Number(costoUnitario.toFixed(2)),
      estado: estadoSolicitado || (stockActual > 0 ? "DISPONIBLE" : "ASIGNADO"),
      ubicacion_almacen: body.ubicacion_almacen
        ? String(body.ubicacion_almacen).trim()
        : null,
      notas: body.notas ? String(body.notas).trim() : null,
    },
  };
}

function validarMovimientoItem(req) {
  const id = Number(req.params?.id);
  const body = req.body || {};
  const errores = {};

  if (!Number.isSafeInteger(id) || id <= 0) {
    errores.id = "ID de artículo inválido";
  }

  const tipo = String(body.tipo_movimiento || "").trim().toUpperCase();
  const cantidad = Number(body.cantidad);

  if (!TIPOS_MOVIMIENTO_VALIDOS.includes(tipo)) {
    errores.tipo_movimiento = `Tipo de movimiento inválido. Permitidos: ${TIPOS_MOVIMIENTO_VALIDOS.join(", ")}`;
  }

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    errores.cantidad = "La cantidad debe ser un entero positivo mayor a 0";
  }

  if (tipo === "AJUSTE" && body.sentido_ajuste && !["SUMAR", "RESTAR"].includes(body.sentido_ajuste)) {
    errores.sentido_ajuste = "El sentido de ajuste debe ser SUMAR o RESTAR";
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
    datos: {
      itemId: id,
      tipo_movimiento: tipo,
      cantidad,
      sentido_ajuste: body.sentido_ajuste || "SUMAR",
      cliente_id: body.cliente_id ? Number(body.cliente_id) : null,
      empleado_id: body.empleado_id ? Number(body.empleado_id) : null,
      servicio_id: body.servicio_id ? Number(body.servicio_id) : null,
      referencia: body.referencia ? String(body.referencia).trim() : null,
      motivo: body.motivo ? String(body.motivo).trim() : null,
    },
  };
}

module.exports = {
  validarCrearItem,
  validarMovimientoItem,
};