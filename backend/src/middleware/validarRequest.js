"use strict";


function validarRequest(validadorFn) {
  return (req, res, next) => {
    try {
      const resultado = validadorFn(req);
      if (!resultado || resultado.ok === false) {
        return res.status(400).json({
          ok: false,
          mensaje: resultado?.mensaje || "Datos de entrada inválidos",
          errores: resultado?.errores || {},
        });
      }

      if (resultado.datos !== undefined) {
        req.validado = resultado.datos;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { validarRequest };