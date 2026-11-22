const CONFIGURACIONES = {
dias_gracia_default: {
    tipo: "INTEGER",
    minimo: 0,
    maximo: 0,
    editable: false,
  },

  max_promesas_pago: {
    tipo: "INTEGER",
    minimo: 1,
    maximo: 1,
    editable: true,
  },

  max_dias_prorroga: {
    tipo: "INTEGER",
    minimo: 1,
    maximo: 7,
    editable: true,
  },

  max_meses_prorroga: {
  tipo: "INTEGER",
  minimo: 1,
  maximo: 6,
  editable: true,
},

  limite_suspensiones_masivas: {
    tipo: "INTEGER",
    minimo: 1,
    maximo: 1000,
    editable: true,
  },
  promesas_pago_habilitadas: {
    tipo: "BOOLEAN",
    editable: true,
  },
  suspension_automatica: {
    tipo: "BOOLEAN",
    editable: false,
  },
  reactivacion_automatica: {
    tipo: "BOOLEAN",
    editable: false,
  },
  automatizaciones_modo_mantenimiento: {
    tipo: "BOOLEAN",
    editable: false,
  },
};

function validarConfiguracionGeneral(datos) {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
    return {
      ok: false,
      mensaje: "Debes enviar un objeto de configuraciones",
    };
  }

  const claves = Object.keys(datos);

  if (!claves.length) {
    return {
      ok: false,
      mensaje: "No se recibieron configuraciones",
    };
  }

  const valores = {};

  for (const clave of claves) {
    const regla = Object.hasOwn(CONFIGURACIONES, clave)
      ? CONFIGURACIONES[clave]
      : null;

    if (!regla) {
      return {
        ok: false,
        mensaje: `Configuración no permitida: ${clave}`,
      };
    }

    if (!regla.editable) {
      return {
        ok: false,
        mensaje: `La configuración ${clave} está bloqueada`,
      };
    }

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
          mensaje:
            `${clave} debe ser un entero entre ` +
            `${regla.minimo} y ${regla.maximo}`,
        };
      }

      valores[clave] = String(valor);
    }

    if (regla.tipo === "BOOLEAN") {
      if (typeof valor !== "boolean") {
        return {
          ok: false,
          mensaje: `${clave} debe ser true o false`,
        };
      }

      valores[clave] = String(valor);
    }
  }

  return {
    ok: true,
    valores,
  };
}

module.exports = {
  CONFIGURACIONES,
  validarConfiguracionGeneral,
};
