
'use strict';

const CAMPOS_SENSIBLES =
  /^(password|password_hash|password_cifrado|contrasena|contraseña|token|access_token|refresh_token|authorization|cookie|secret|api_key|clave_secreta)$/i;

// Elimina información sensible antes de guardar datos en auditoría.
function limpiarDatos(valor, profundidad = 0) {
  if (valor === null || valor === undefined) return null;

  if (profundidad > 12) {
    return '[PROFUNDIDAD_LIMITADA]';
  }

  if (Array.isArray(valor)) {
    return valor.map((v) => limpiarDatos(v, profundidad + 1));
  }

  if (valor instanceof Date) {
    return valor.toISOString();
  }

  if (typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([clave, dato]) => [
        clave,
        CAMPOS_SENSIBLES.test(clave)
          ? '[REDACTADO]'
          : limpiarDatos(dato, profundidad + 1),
      ])
    );
  }

  if (typeof valor === 'bigint') {
    return valor.toString();
  }

  return valor;
}

// Convierte los datos a JSON de manera segura.
function jsonSeguro(valor) {
  return valor == null ? null : JSON.stringify(limpiarDatos(valor));
}

// Obtiene la IP desde Express.
function ipSolicitud(req) {
  // req.ip respeta la configuración trust proxy de Express.
  // No se utiliza directamente X-Forwarded-For.
  return (
    String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 45) ||
    null
  );
}

/**
 * Registra una operación en la tabla auditoria.
 *
 * @param {object} conn - Conexión mysql2.
 * @param {object} evento - Información de la operación.
 * @param {object} req - Solicitud Express.
 */
async function registrarAuditoria(conn, evento, req = null) {
  if (!conn || typeof conn.query !== 'function') {
    throw new Error('Se requiere una conexión de base de datos');
  }

  if (!evento?.accion || !evento?.modulo) {
    throw new Error('La acción y el módulo son obligatorios');
  }

  const origen = evento.origen || 'USUARIO';
  const resultado = evento.resultado || 'EXITOSO';

  const origenesValidos = [
    'USUARIO',
    'SISTEMA',
    'AUTOMATIZACION',
    'API',
    'MIGRACION',
  ];

  const resultadosValidos = ['EXITOSO', 'ERROR', 'DENEGADO'];

  if (!origenesValidos.includes(origen)) {
    throw new Error('Origen de auditoría inválido');
  }

  if (!resultadosValidos.includes(resultado)) {
    throw new Error('Resultado de auditoría inválido');
  }

  const valores = [
    evento.usuario_id ?? req?.usuario?.id ?? null,
    evento.session_id ?? null,
    String(evento.accion).slice(0, 100),
    String(evento.modulo).slice(0, 80),
    evento.entidad ? String(evento.entidad).slice(0, 80) : null,
    evento.entidad_id ?? null,
    evento.descripcion ?? null,
    evento.motivo ? String(evento.motivo).slice(0, 255) : null,
    jsonSeguro(evento.datos_anteriores),
    jsonSeguro(evento.datos_nuevos),
    evento.direccion_ip ?? ipSolicitud(req),
    evento.user_agent ?? (req?.get?.('user-agent') || null),
    origen,
    resultado,
  ];

  const [respuesta] = await conn.query(
    `INSERT INTO auditoria
      (
        usuario_id,
        session_id,
        accion,
        modulo,
        entidad,
        entidad_id,
        descripcion,
        motivo,
        datos_anteriores,
        datos_nuevos,
        direccion_ip,
        user_agent,
        origen,
        resultado
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    valores
  );

  return respuesta.insertId;
}

module.exports = {
  registrarAuditoria,
};
