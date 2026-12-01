const SECCIONES = {
  EMPRESA: "empresa",
  COBRANZA: "cobranza",
  CORTES: "cortes",
  SEGURIDAD: "seguridad",
  RED: "red",
  AUDITORIA: "auditoria",
};

const CRITICIDAD = {
  NORMAL: "NORMAL",
  SENSIBLE: "SENSIBLE",
  CRITICO: "CRITICO",    
};

const CONFIGURACIONES = {
  // --- SECCIÓN: COBRANZA ---
  dia_corte_default: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Día de corte mensual por defecto",
    tipo: "INTEGER",
    minimo: 1,
    maximo: 28,
    editable: true,
  },
  dias_gracia_default: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Días de gracia por defecto",
    tipo: "INTEGER",
    minimo: 0,
    maximo: 15,
    editable: true,
  },
  generacion_automatica_facturas: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Generación automática de mensualidades",
    tipo: "BOOLEAN",
    editable: true,
  },
  promesas_pago_habilitadas: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.NORMAL,
    etiqueta: "Habilitar promesas de pago",
    tipo: "BOOLEAN",
    editable: true,
  },
  max_promesas_pago: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.NORMAL,
    etiqueta: "Máximo de promesas activas por cliente",
    tipo: "INTEGER",
    minimo: 1,
    maximo: 3,
    editable: true,
  },
  max_dias_prorroga: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.NORMAL,
    etiqueta: "Días máximos de prórroga por promesa",
    tipo: "INTEGER",
    minimo: 1,
    maximo: 15,
    editable: true,
  },
  max_meses_prorroga: {
    seccion: SECCIONES.COBRANZA,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Meses máximos de prórroga permitidos",
    tipo: "INTEGER",
    minimo: 1,
    maximo: 6,
    editable: true,
  },

  // --- SECCIÓN: CORTES Y RECONEXIONES ---
  dias_despues_corte: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Días de tolerancia antes de suspensión",
    tipo: "INTEGER",
    minimo: 0,
    maximo: 30,
    editable: true,
  },
  hora_ejecucion_cortes: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Hora programada de ejecución de cortes (HH:MM)",
    tipo: "STRING",
    patron: /^([01]\d|2[0-3]):[0-5]\d$/,
    editable: true,
  },
  omitir_dias_festivos: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.NORMAL,
    etiqueta: "Omitir suspensiones en días festivos",
    tipo: "BOOLEAN",
    editable: true,
  },
  limite_suspensiones_masivas: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Límite máximo de clientes por lote de corte",
    tipo: "INTEGER",
    minimo: 1,
    maximo: 1000,
    editable: true,
  },
  suspension_automatica: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Evaluación automática diaria de suspensiones",
    tipo: "BOOLEAN",
    editable: true,
  },
  reactivacion_automatica: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Reconexión automática al registrar pago",
    tipo: "BOOLEAN",
    editable: true,
  },
  cortes_reales_activos: {
    seccion: SECCIONES.CORTES,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Cortes reales en MikroTik (Desactivado = Solo Simulación)",
    tipo: "BOOLEAN",
    editable: true,
  },

  // --- SECCIÓN: SEGURIDAD ---
  sesion_minutos_inactividad: {
    seccion: SECCIONES.SEGURIDAD,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Tiempo de expiración por inactividad (minutos)",
    tipo: "INTEGER",
    minimo: 5,
    maximo: 480,
    editable: true,
  },
  intentos_login_maximos: {
    seccion: SECCIONES.SEGURIDAD,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Intentos máximos de inicio de sesión",
    tipo: "INTEGER",
    minimo: 3,
    maximo: 10,
    editable: true,
  },

  // --- SECCIÓN: RED Y DISPOSITIVOS ---
  mikrotik_timeout_ms: {
    seccion: SECCIONES.RED,
    criticidad: CRITICIDAD.SENSIBLE,
    etiqueta: "Timeout de conexión API MikroTik (ms)",
    tipo: "INTEGER",
    minimo: 1000,
    maximo: 30000,
    editable: true,
  },
  automatizaciones_modo_mantenimiento: {
    seccion: SECCIONES.RED,
    criticidad: CRITICIDAD.CRITICO,
    etiqueta: "Modo mantenimiento global (pausa todas las automatizaciones)",
    tipo: "BOOLEAN",
    editable: true,
  },
};

function validarConfiguracionGeneral(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, mensaje: "Debes enviar un objeto válido" };
  }

  // Soporta formato nuevo { configuraciones: {...}, confirmacionCritica: true, motivo: "..." }
  // y retrocompatibilidad con el formato plano anterior { clave: valor }
  const esFormatoEnvoltorio =
    body.configuraciones &&
    typeof body.configuraciones === "object" &&
    !Array.isArray(body.configuraciones);

  const datos = esFormatoEnvoltorio ? body.configuraciones : body;
  const confirmacionCritica = Boolean(body.confirmacionCritica);
  const motivo = typeof body.motivo === "string" ? body.motivo.trim() : "";

  const claves = Object.keys(datos);

  if (!claves.length) {
    return { ok: false, mensaje: "No se recibieron configuraciones para actualizar" };
  }

  const valores = {};
  let requiereSuperadmin = false;
  let requiereAdmin = false;

  for (const clave of claves) {
    const regla = Object.hasOwn(CONFIGURACIONES, clave) ? CONFIGURACIONES[clave] : null;

    if (!regla) {
      return { ok: false, mensaje: `Configuración no permitida: ${clave}` };
    }

    if (!regla.editable) {
      return { ok: false, mensaje: `La configuración ${clave} está bloqueada por sistema` };
    }

    if (regla.criticidad === CRITICIDAD.CRITICO) requiereSuperadmin = true;
    if (regla.criticidad === CRITICIDAD.SENSIBLE) requiereAdmin = true;

    const valor = datos[clave];

    if (regla.tipo === "INTEGER") {
      if (
        typeof valor !== "number" ||
        !Number.isSafeInteger(valor) ||
        valor < regla.minimo ||
        valor > regla.maximo
      ) {
        return {
          ok: false,
          mensaje: `${regla.etiqueta} debe ser un entero entre ${regla.minimo} y ${regla.maximo}`,
        };
      }
      valores[clave] = String(valor);
    } else if (regla.tipo === "BOOLEAN") {
      if (typeof valor !== "boolean") {
        return { ok: false, mensaje: `${regla.etiqueta} debe ser verdadero o falso` };
      }
      valores[clave] = String(valor);
    } else if (regla.tipo === "STRING") {
      if (typeof valor !== "string" || (regla.patron && !regla.patron.test(valor.trim()))) {
        return { ok: false, mensaje: `Formato inválido para ${regla.etiqueta}` };
      }
      valores[clave] = valor.trim();
    }
  }

  if (requiereSuperadmin && !confirmacionCritica) {
    return {
      ok: false,
      requiereConfirmacion: true,
      mensaje:
        "Estás modificando parámetros CRÍTICOS del sistema. Debes confirmar explícitamente la operación.",
    };
  }

  return {
    ok: true,
    valores,
    requiereSuperadmin,
    requiereAdmin,
    motivo,
  };
}

module.exports = {
  SECCIONES,
  CRITICIDAD,
  CONFIGURACIONES,
  validarConfiguracionGeneral,
};