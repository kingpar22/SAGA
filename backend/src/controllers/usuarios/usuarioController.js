"use strict";

const {
  notify,
  notifyPermissions,
} = require("../../services/sesiones/sessionService");
const {
  validarIdPositivo,
  validarCrearUsuarioInput,
  validarEditarUsuarioInput,
  validarRestablecerPasswordInput,
  validarCambiarEstadoInput,
  validarCambiarMiPasswordInput,
} = require("../../validators/usuarios/usuarioValidator");
const usuarioService = require("../../services/usuarios/usuarioService");

const responderError = (res, error, mensajePorDefecto) => {
  const status =
    error?.status && Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) {
    console.error(mensajePorDefecto, error);
  }
  return res.status(status).json({
    ok: false,
    mensaje: status >= 500 ? mensajePorDefecto : error.message,
  });
};

const listarUsuarios = async (req, res) => {
  try {
    const usuarios = await usuarioService.listarUsuarios();
    return res.status(200).json({
      ok: true,
      total: usuarios.length,
      usuarios,
    });
  } catch (error) {
    return responderError(res, error, "Error interno al obtener los usuarios");
  }
};

const listarRoles = async (req, res) => {
  try {
    const roles = await usuarioService.listarRolesActivos();
    return res.status(200).json({
      ok: true,
      roles,
    });
  } catch (error) {
    return responderError(res, error, "Error interno al obtener los roles");
  }
};

const crearUsuario = async (req, res) => {
  try {
    const datos = validarCrearUsuarioInput(req.body);
    const usuario = await usuarioService.crearUsuario(
      datos,
      req.usuario?.id ?? null,
      req,
    );
    return res.status(201).json({
      ok: true,
      mensaje: "Usuario creado correctamente",
      usuario,
    });
  } catch (error) {
    return responderError(res, error, "Error interno al crear el usuario");
  }
};

const editarUsuario = async (req, res) => {
  try {
    const { usuarioId, datos } = validarEditarUsuarioInput(req.params, req.body);
    const resultado = await usuarioService.editarUsuario(
      usuarioId,
      datos,
      req.usuario?.id ?? null,
      req,
    );

    const motivoRevocacion =
      resultado.motivoRevocacion || "Tu sesión fue cerrada por cambios en tu cuenta";
    notify(resultado.sesionesRevocadas, motivoRevocacion);

    if (resultado.debeNotificarPermisos) {
      notifyPermissions(usuarioId);
    }

    return res.status(200).json({
      ok: true,
      mensaje: "Usuario actualizado correctamente",
      usuario: resultado.usuario,
    });
  } catch (error) {
    return responderError(res, error, "Error interno al actualizar el usuario");
  }
};

const restablecerPassword = async (req, res) => {
  try {
    const { usuarioId, password } = validarRestablecerPasswordInput(
      req.params,
      req.body,
    );
    const { sesionesRevocadas } = await usuarioService.restablecerPassword(
      usuarioId,
      password,
      req.usuario?.id ?? null,
      req,
    );

    notify(sesionesRevocadas, "Tu contraseña fue restablecida");

    return res.status(200).json({
      ok: true,
      mensaje: "Contraseña restablecida y sesiones revocadas",
    });
  } catch (error) {
    return responderError(res, error, "Error al restablecer contraseña");
  }
};

const cambiarEstadoUsuario = async (req, res) => {
  try {
    const { usuarioId, estado } = validarCambiarEstadoInput(
      req.params,
      req.body,
    );
    const { usuario, sesionesRevocadas } =
      await usuarioService.cambiarEstadoUsuario(
        usuarioId,
        estado,
        req.usuario?.id ?? null,
        req,
      );

    if (estado !== "ACTIVO") {
      notify(sesionesRevocadas, "Tu cuenta fue desactivada");
    }

    return res.status(200).json({
      ok: true,
      mensaje:
        estado === "ACTIVO"
          ? "Usuario activado correctamente"
          : "Usuario desactivado y sesiones revocadas",
      usuario,
    });
  } catch (error) {
    return responderError(
      res,
      error,
      "Error al cambiar el estado del usuario",
    );
  }
};

const obtenerMiPerfil = async (req, res) => {
  try {
    const usuarioId = validarIdPositivo(req.usuario?.id, "Sesión de usuario");
    const usuario = await usuarioService.obtenerPerfilPorId(usuarioId);
    return res.status(200).json({
      ok: true,
      usuario,
    });
  } catch (error) {
    const errNormalizado = new Error(error?.message || "Sesión no válida");
    errNormalizado.status = error?.status === 400 ? 401 : error?.status || 500;
    return responderError(
      res,
      errNormalizado,
      "Error interno al obtener el perfil",
    );
  }
};

const cambiarMiPassword = async (req, res) => {
  try {
    const { usuarioId, password_actual, password_nueva } =
      validarCambiarMiPasswordInput(req.usuario, req.body);

    await usuarioService.cambiarMiPassword(
      usuarioId,
      password_actual,
      password_nueva,
      req,
    );

    return res.status(200).json({
      ok: true,
      mensaje: "Contraseña actualizada correctamente",
    });
  } catch (error) {
    return responderError(
      res,
      error,
      "Error interno al cambiar la contraseña",
    );
  }
};

module.exports = {
  listarUsuarios,
  listarRoles,
  crearUsuario,
  editarUsuario,
  restablecerPassword,
  cambiarEstadoUsuario,
  obtenerMiPerfil,
  cambiarMiPassword,
};