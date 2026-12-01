const REGEX_CODIGO = /^[A-Z0-9._-]{2,50}$/;
const REGEX_MAC = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
const REGEX_IPV4 =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_RFC = /^([A-ZÑ&]{3,4})\d{6}([A-Z0-9]{3})$/;

export function validarRequerido(valor, etiqueta = "Este campo") {
  if (valor === null || valor === undefined || String(valor).trim() === "") {
    return `${etiqueta} es obligatorio`;
  }
  return "";
}

export function validarLongitud(valor, { min = 0, max = Infinity, etiqueta = "El campo" } = {}) {
  const texto = String(valor ?? "").trim();
  if (!texto) return "";
  if (texto.length < min) return `${etiqueta} debe tener al menos ${min} caracteres`;
  if (texto.length > max) return `${etiqueta} no puede exceder ${max} caracteres`;
  return "";
}

export function validarCodigo(valor, { requerido = true, etiqueta = "El código" } = {}) {
  const limpio = String(valor ?? "").trim().toUpperCase();
  if (!limpio) return requerido ? `${etiqueta} es obligatorio` : "";
  if (!REGEX_CODIGO.test(limpio)) {
    return `${etiqueta} solo admite letras, números, guiones (-, _) o puntos (2-50 caracteres)`;
  }
  return "";
}

export function validarMAC(valor, { requerido = false } = {}) {
  const limpio = String(valor ?? "").trim();
  if (!limpio) return requerido ? "La dirección MAC es obligatoria" : "";
  if (!REGEX_MAC.test(limpio)) {
    return "Formato de MAC inválido (ej. AA:BB:CC:DD:EE:FF)";
  }
  return "";
}

export function validarIPv4(valor, { requerido = false } = {}) {
  const limpio = String(valor ?? "").trim();
  if (!limpio) return requerido ? "La dirección IP es obligatoria" : "";
  if (!REGEX_IPV4.test(limpio)) {
    return "Dirección IPv4 inválida (ej. 192.168.10.25)";
  }
  return "";
}

export function validarTelefonoMX(valor, { requerido = false } = {}) {
  const digitos = String(valor ?? "").replace(/\D/g, "");
  if (!digitos) return requerido ? "El teléfono es obligatorio" : "";
  if (digitos.length !== 10) {
    return "El teléfono debe contener exactamente 10 dígitos";
  }
  return "";
}

export function validarEmail(valor, { requerido = false } = {}) {
  const limpio = String(valor ?? "").trim();
  if (!limpio) return requerido ? "El correo electrónico es obligatorio" : "";
  if (!REGEX_EMAIL.test(limpio)) {
    return "Correo electrónico inválido";
  }
  return "";
}

export function validarRFC(valor, { requerido = false } = {}) {
  const limpio = String(valor ?? "").trim().toUpperCase();
  if (!limpio) return requerido ? "El RFC es obligatorio" : "";
  if (!REGEX_RFC.test(limpio)) {
    return "RFC inválido (12 o 13 caracteres alfanuméricos)";
  }
  return "";
}

export function validarEnteroNoNegativo(valor, { requerido = true, etiqueta = "El valor" } = {}) {
  if (valor === "" || valor === null || valor === undefined) {
    return requerido ? `${etiqueta} es obligatorio` : "";
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0) {
    return `${etiqueta} debe ser un número entero mayor o igual a 0`;
  }
  return "";
}

export function validarMontoPositivo(
  valor,
  { permitirCero = false, requerido = true, etiqueta = "El monto" } = {}
) {
  if (valor === "" || valor === null || valor === undefined) {
    return requerido ? `${etiqueta} es obligatorio` : "";
  }
  const n = Number(valor);
  if (!Number.isFinite(n)) return `${etiqueta} debe ser un número válido`;
  if (permitirCero ? n < 0 : n <= 0) {
    return permitirCero
      ? `${etiqueta} no puede ser negativo`
      : `${etiqueta} debe ser mayor a 0`;
  }
  if (Math.round(n * 100) !== n * 100) {
    return `${etiqueta} admite máximo 2 decimales`;
  }
  return "";
}

/**
 * Ejecuta un diccionario de reglas { campo: [fn1, fn2] } y retorna { valido, errores }.
 */
export function ejecutarValidacion(esquema) {
  const errores = {};
  for (const [campo, checks] of Object.entries(esquema)) {
    const lista = Array.isArray(checks) ? checks : [checks];
    for (const mensajeError of lista) {
      if (mensajeError) {
        errores[campo] = mensajeError;
        break;
      }
    }
  }
  return {
    valido: Object.keys(errores).length === 0,
    errores,
  };
}