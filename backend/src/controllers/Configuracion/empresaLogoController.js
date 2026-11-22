
const pool = require("../../config/database");
const { registrarAuditoria } = require("../../services/auditoria/auditoriaService");

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const sharp = require("sharp");

const CARPETA_LOGOS = path.resolve(
  __dirname,
  "../../../uploads/empresa"
);

const detectarImagen = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;

  // PNG
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return { extension: "png", mime: "image/png" };
  }

  // JPEG
  if (
    buffer.length >= 4 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff &&
    buffer[buffer.length - 2] === 0xff &&
    buffer[buffer.length - 1] === 0xd9
  ) {
    return { extension: "jpg", mime: "image/jpeg" };
  }

  // WebP
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { extension: "webp", mime: "image/webp" };
  }

  return null;
};


const procesarLogo = async (buffer) => {
  const tipo = detectarImagen(buffer);

  if (!tipo) {
    const error = new Error(
      "Solo se permiten imágenes PNG, JPG o WebP válidas"
    );
    error.status = 400;
    throw error;
  }

  let metadatos;

  try {
    metadatos = await sharp(buffer, {
      failOn: "error",
      limitInputPixels: 16_000_000,
    }).metadata();
  } catch {
    const error = new Error(
      "El archivo no contiene una imagen válida"
    );
    error.status = 400;
    throw error;
  }

  const formatosPermitidos = ["png", "jpeg", "webp"];

  if (!formatosPermitidos.includes(metadatos.format)) {
    const error = new Error("Formato de imagen no permitido");
    error.status = 400;
    throw error;
  }

  if (
    !metadatos.width ||
    !metadatos.height ||
    metadatos.width > 4000 ||
    metadatos.height > 4000
  ) {
    const error = new Error(
      "La imagen no debe superar 4000 × 4000 píxeles"
    );
    error.status = 400;
    throw error;
  }

  try {
    return await sharp(buffer, {
      failOn: "error",
      limitInputPixels: 16_000_000,
    })
      .rotate()
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch {
    const error = new Error(
      "No se pudo procesar la imagen seleccionada"
    );
    error.status = 400;
    throw error;
  }
};


const obtenerRutaLocal = (logoPath) => {
  const coincidencia =
    /^\/uploads\/empresa\/([a-f0-9-]+\.(?:png|jpg|webp))$/i.exec(
      logoPath || ""
    );

  if (!coincidencia) return null;

  return path.join(CARPETA_LOGOS, coincidencia[1]);
};

const eliminarArchivo = async (ruta) => {
  if (!ruta) return;

  try {
    await fs.unlink(ruta);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("No se pudo eliminar el archivo:", error);
    }
  }
};

const subirLogoEmpresa = async (req, res) => {
  let imagenProcesada;
  let conexion;
  let rutaNueva = null;
  let confirmado = false;

  try {
    imagenProcesada = await procesarLogo(req.file?.buffer);
  } catch (error) {
    return res.status(error.status || 400).json({
      ok: false,
      mensaje: error.message,
    });
  }

  try {
    await fs.mkdir(CARPETA_LOGOS, { recursive: true });

    const nombre = `${crypto.randomUUID()}.png`;
    rutaNueva = path.join(CARPETA_LOGOS, nombre);

    await fs.writeFile(rutaNueva, imagenProcesada, { flag: "wx" });

    conexion = await pool.getConnection();
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT id, logo_path
       FROM datos_empresa
       WHERE activo = 1
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    if (!filas.length) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "No se encontró la empresa",
      });
    }

    const empresa = filas[0];
    const logoAnterior = empresa.logo_path;
    const logoNuevo = `/uploads/empresa/${nombre}`;

    await conexion.query(
      "UPDATE datos_empresa SET logo_path = ? WHERE id = ?",
      [logoNuevo, empresa.id]
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "ACTUALIZAR_LOGO_EMPRESA",
        modulo: "CONFIGURACION",
        entidad: "datos_empresa",
        entidad_id: empresa.id,
        descripcion: "Actualización del logotipo de la empresa",
        datos_anteriores: { logo_path: logoAnterior },
        datos_nuevos: { logo_path: logoNuevo },
      },
      req
    );

    await conexion.commit();
    confirmado = true;

    await eliminarArchivo(obtenerRutaLocal(logoAnterior));

    return res.json({
      ok: true,
      mensaje: "Logotipo actualizado correctamente",
      logo_path: logoNuevo,
    });
  } catch (error) {
    if (conexion && !confirmado) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error("Error al revertir transacción:", rollbackError);
      }
    }

    if (!confirmado) {
      await eliminarArchivo(rutaNueva);
    }

    console.error("Error al subir logotipo:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al guardar el logotipo",
    });
  } finally {
    if (conexion) conexion.release();
  }
};

const eliminarLogoEmpresa = async (req, res) => {
  let conexion;
  let confirmado = false;

  try {
    conexion = await pool.getConnection();
    await conexion.beginTransaction();

    const [filas] = await conexion.query(
      `SELECT id, logo_path
       FROM datos_empresa
       WHERE activo = 1
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`
    );

    if (!filas.length) {
      await conexion.rollback();

      return res.status(404).json({
        ok: false,
        mensaje: "No se encontró la empresa",
      });
    }

    const empresa = filas[0];

    if (!empresa.logo_path) {
      await conexion.commit();
      confirmado = true;

      return res.json({
        ok: true,
        mensaje: "La empresa no tiene un logotipo registrado",
        logo_path: null,
      });
    }

    await conexion.query(
      "UPDATE datos_empresa SET logo_path = NULL WHERE id = ?",
      [empresa.id]
    );

    await registrarAuditoria(
      conexion,
      {
        accion: "ELIMINAR_LOGO_EMPRESA",
        modulo: "CONFIGURACION",
        entidad: "datos_empresa",
        entidad_id: empresa.id,
        descripcion: "Eliminación del logotipo de la empresa",
        datos_anteriores: { logo_path: empresa.logo_path },
        datos_nuevos: { logo_path: null },
      },
      req
    );

    await conexion.commit();
    confirmado = true;

    await eliminarArchivo(obtenerRutaLocal(empresa.logo_path));

    return res.json({
      ok: true,
      mensaje: "Logotipo eliminado correctamente",
      logo_path: null,
    });
  } catch (error) {
    if (conexion && !confirmado) {
      try {
        await conexion.rollback();
      } catch (rollbackError) {
        console.error("Error al revertir transacción:", rollbackError);
      }
    }

    console.error("Error al eliminar logotipo:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al eliminar el logotipo",
    });
  } finally {
    if (conexion) conexion.release();
  }
};


const obtenerLogoEmpresa = async (req, res) => {
  try {
    const [filas] = await pool.query(
      `SELECT logo_path
       FROM datos_empresa
       WHERE activo = 1
       ORDER BY id ASC
       LIMIT 1`
    );

    if (!filas.length || !filas[0].logo_path) {
      return res.status(404).json({
        ok: false,
        mensaje: "La empresa no tiene un logotipo registrado",
      });
    }

    const ruta = obtenerRutaLocal(filas[0].logo_path);

    if (!ruta) {
      return res.status(404).json({
        ok: false,
        mensaje: "La ruta del logotipo no es válida",
      });
    }

    const extension = path.extname(ruta).toLowerCase();

    const tipos = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".webp": "image/webp",
    };

    const tipo = tipos[extension];

    if (!tipo) {
      return res.status(404).json({
        ok: false,
        mensaje: "Formato de logotipo no compatible",
      });
    }

    const imagen = await fs.readFile(ruta);

    res.setHeader("Content-Type", tipo);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    return res.send(imagen);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({
        ok: false,
        mensaje: "No se encontró el archivo del logotipo",
      });
    }

    console.error("Error consultando logotipo:", error);

    return res.status(500).json({
      ok: false,
      mensaje: "Error interno al consultar el logotipo",
    });
  }
};


module.exports = {
  subirLogoEmpresa,
  eliminarLogoEmpresa,
  obtenerLogoEmpresa,
};
