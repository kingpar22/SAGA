
const multer = require("multer");

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const almacenamiento = multer.memoryStorage();

const subirLogo = multer({
  storage: almacenamiento,
  limits: {
    fileSize: MAX_LOGO_BYTES,
    files: 1,
    fields: 0,
  },
}).single("logo");

function recibirLogo(req, res, next) {
  subirLogo(req, res, (error) => {
    if (error) {
      if (error instanceof multer.MulterError) {
        const mensajes = {
          LIMIT_FILE_SIZE: "El logotipo no debe superar los 2 MB",
          LIMIT_FILE_COUNT: "Solo se permite un logotipo",
          LIMIT_UNEXPECTED_FILE: "El archivo debe enviarse en el campo logo",
          LIMIT_FIELD_COUNT: "No se permiten campos adicionales",
        };

        return res.status(400).json({
          ok: false,
          mensaje: mensajes[error.code] || "Error al recibir el logotipo",
        });
      }

      return res.status(400).json({
        ok: false,
        mensaje: "No se pudo procesar el archivo",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        ok: false,
        mensaje: "Debes seleccionar un logotipo",
      });
    }

    next();
  });
}

module.exports = {
  recibirLogo,
  MAX_LOGO_BYTES,
};
