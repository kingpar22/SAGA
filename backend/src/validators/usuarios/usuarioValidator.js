"use strict";

const ESTADOS_USUARIO = ["ACTIVO", "INACTIVO", "BLOQUEADO"];
const ESTADOS_CAMBIO_RAPIDO = ["ACTIVO", "INACTIVO"];
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const crearError = (mensaje, status = 400) => {
  const err = new Error(mensaje);
  err.status = status;
  return err;
};

const validarIdPositivo = (valor, etiqueta = "ID de usuario") => {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw crearError(`${etiqueta} no válido`, 400);
  }
  return id;
};

const normalizarEmail = (email) => {
  if (email === undefined || email === null || email === "") {
    return null;
  }
  if (typeof email !== "string") {
    throw crearError("El correo electrónico no es válido", 400);
  }
  const limpio = email.trim().toLowerCase();
  if (!limpio) return null;
  if (limpio.length > 190 || !REGEX_EMAIL.test(limpio)) {
    throw crearError("El correo electrónico no tiene un formato válido", 400);
  }
  return limpio;
};

const validarCamposBaseUsuario = (body = {}, { exigirPassword = false } = {}) => {
  const { username, password, nombre_mostrar, email, rol_id, estado } = body;

  if (
    typeof username !== "string" ||
    !username.trim() ||
    typeof nombre_mostrar !== "string" ||
    !nombre_mostrar.trim() ||
    rol_id === undefined ||
    rol_id === null ||
    rol_id === "" ||
    (exigirPassword && (typeof password !== "string" || password.length === 0))
  ) {
    throw crearError(
      exigirPassword
        ? "Usuario, nombre, contraseña y rol son obligatorios"
        : "Usuario, nombre, rol y estado son obligatorios",
      400
    );
  }

  const usernameLimpio = username.trim();
  const nombreLimpio = nombre_mostrar.trim();
  const emailLimpio = normalizarEmail(email);
  const rolIdNum = Number(rol_id);
  const estadoNormalizado =
    estado === undefined && exigirPassword ? "ACTIVO" : estado;

  if (usernameLimpio.length < 4 || usernameLimpio.length > 60) {
    throw crearError("El nombre de usuario debe tener entre 4 y 60 caracteres", 400);
  }

  if (nombreLimpio.length > 150) {
    throw crearError("El nombre a mostrar no puede exceder 150 caracteres", 400);
  }

  if (exigirPassword) {
    if (typeof password !== "string" || password.length < 8) {
      throw crearError("La contraseña debe tener al menos 8 caracteres", 400);
    }
    if (password.length > 128) {
      throw crearError("La contraseña no puede exceder 128 caracteres", 400);
    }
  }

  if (!Number.isSafeInteger(rolIdNum) || rolIdNum <= 0) {
    throw crearError("El rol seleccionado no es válido", 400);
  }

  if (!ESTADOS_USUARIO.includes(estadoNormalizado)) {
    throw crearError("El estado seleccionado no es válido", 400);
  }

  return {
    username: usernameLimpio,
    ...(exigirPassword ? { password } : {}),
    nombre_mostrar: nombreLimpio,
    email: emailLimpio,
    rol_id: rolIdNum,
    estado: estadoNormalizado,
  };
};

const validarCrearUsuarioInput = (body = {}) => {
  return validarCamposBaseUsuario(body, { exigirPassword: true });
};

const validarEditarUsuarioInput = (params = {}, body = {}) => {
  const usuarioId = validarIdPositivo(params.id, "ID de usuario");
  const datos = validarCamposBaseUsuario(body, { exigirPassword: false });
  return { usuarioId, datos };
};

const validarRestablecerPasswordInput = (params = {}, body = {}) => {
  const usuarioId = validarIdPositivo(params.id, "ID de usuario");
  const { password } = body;

  if (typeof password !== "string" || password.length < 8) {
    throw crearError("La nueva contraseña debe tener al menos 8 caracteres", 400);
  }
  if (password.length > 128) {
    throw crearError("La nueva contraseña no puede exceder 128 caracteres", 400);
  }

  return { usuarioId, password };
};

const validarCambiarEstadoInput = (params = {}, body = {}) => {
  const usuarioId = validarIdPositivo(params.id, "ID de usuario");
  const estado = body?.estado;

  if (!ESTADOS_CAMBIO_RAPIDO.includes(estado)) {
    throw crearError("Estado de usuario no válido", 400);
  }

  return { usuarioId, estado };
};

const validarCambiarMiPasswordInput = (usuarioReq, body = {}) => {
  const usuarioId = Number(usuarioReq?.id);
  if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
    throw crearError("Sesión de usuario no válida", 401);
  }

  const { password_actual, password_nueva } = body;

  if (typeof password_actual !== "string" || password_actual.length === 0) {
    throw crearError("La contraseña actual es obligatoria", 400);
  }

  if (typeof password_nueva !== "string" || password_nueva.length < 8) {
    throw crearError("La nueva contraseña debe tener al menos 8 caracteres", 400);
  }

  if (password_nueva.length > 128) {
    throw crearError("La nueva contraseña no puede exceder 128 caracteres", 400);
  }

  if (password_actual === password_nueva) {
    throw crearError("La nueva contraseña debe ser diferente a la actual", 400);
  }

  return { usuarioId, password_actual, password_nueva };
};

module.exports = {
  validarIdPositivo,
  validarCrearUsuarioInput,
  validarEditarUsuarioInput,
  validarRestablecerPasswordInput,
  validarCambiarEstadoInput,
  validarCambiarMiPasswordInput,
};