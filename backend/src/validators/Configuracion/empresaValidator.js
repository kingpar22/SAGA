const CAMPOS_EDITABLES = {
  nombre_comercial: 150,
  razon_social: 200,
  rfc: 20,
  telefono: 30,
  whatsapp: 30,
  email: 150,
  sitio_web: 255,
  direccion: 2000,
  codigo_postal: 10,
  moneda: 3,
  zona_horaria: 60,
};

const CAMPOS_OBLIGATORIOS = new Set([
  "nombre_comercial",
  "moneda",
  "zona_horaria",
]);

const ZONAS_HORARIAS = new Set([
  "America/Mexico_City",
  "America/Cancun",
  "America/Hermosillo",
  "America/Tijuana",
]);

function validarDatosEmpresa(datos) {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) {
    return {
      ok: false,
      mensaje: "Debes enviar los datos de la empresa",
    };
  }

  const campos = Object.keys(datos);

  if (campos.length === 0) {
    return {
      ok: false,
      mensaje: "No se recibieron campos para actualizar",
    };
  }

  const camposInvalidos = campos.filter(
    (campo) => !Object.hasOwn(CAMPOS_EDITABLES, campo)
  );

  if (camposInvalidos.length) {
    return {
      ok: false,
      mensaje: `Campos no permitidos: ${camposInvalidos.join(", ")}`,
    };
  }

  const valores = {};

  for (const campo of campos) {
    const valor = datos[campo];

    if (valor !== null && typeof valor !== "string") {
      return {
        ok: false,
        mensaje: `El campo ${campo} debe ser texto o null`,
      };
    }

    let limpio = typeof valor === "string" ? valor.trim() : null;

    if (campo === "rfc" || campo === "moneda") {
      limpio = limpio ? limpio.toUpperCase() : null;
    }

    if (limpio === "") {
      limpio = null;
    }

    if (CAMPOS_OBLIGATORIOS.has(campo) && !limpio) {
      return {
        ok: false,
        mensaje: `El campo ${campo} es obligatorio`,
      };
    }

    if (limpio && limpio.length > CAMPOS_EDITABLES[campo]) {
      return {
        ok: false,
        mensaje: `El campo ${campo} supera ${CAMPOS_EDITABLES[campo]} caracteres`,
      };
    }

    valores[campo] = limpio;
  }

  if (
    valores.rfc &&
    !/^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/.test(valores.rfc)
  ) {
    return {
      ok: false,
      mensaje: "El RFC debe tener un formato mexicano válido de 12 o 13 caracteres",
    };
  }

  for (const campo of ["telefono", "whatsapp"]) {
    const valor = valores[campo];

    if (!valor) continue;

    if (!/^\+?[\d\s().-]+$/.test(valor)) {
      return {
        ok: false,
        mensaje: `El campo ${campo} contiene caracteres no permitidos`,
      };
    }

    const digitos = valor.replace(/\D/g, "");

    if (digitos.length < 10 || digitos.length > 15) {
      return {
        ok: false,
        mensaje: `El campo ${campo} debe contener entre 10 y 15 dígitos`,
      };
    }
  }

  if (
    valores.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valores.email)
  ) {
    return {
      ok: false,
      mensaje: "El correo electrónico no tiene un formato válido",
    };
  }

  if (valores.sitio_web) {
    try {
      const url = new URL(valores.sitio_web);

      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname.includes(".") ||
        url.username ||
        url.password
      ) {
        throw new Error("URL inválida");
      }
    } catch {
      return {
        ok: false,
        mensaje: "El sitio web debe ser una URL válida con http:// o https://",
      };
    }
  }

  if (
    valores.codigo_postal &&
    !/^\d{5}$/.test(valores.codigo_postal)
  ) {
    return {
      ok: false,
      mensaje: "El código postal debe contener exactamente 5 dígitos",
    };
  }

  if (valores.moneda && !/^[A-Z]{3}$/.test(valores.moneda)) {
    return {
      ok: false,
      mensaje: "La moneda debe tener tres letras, por ejemplo MXN",
    };
  }

  if (
    valores.zona_horaria &&
    !ZONAS_HORARIAS.has(valores.zona_horaria)
  ) {
    return {
      ok: false,
      mensaje: "La zona horaria seleccionada no está permitida",
    };
  }

  return {
    ok: true,
    valores,
  };
}

module.exports = {
  validarDatosEmpresa,
};