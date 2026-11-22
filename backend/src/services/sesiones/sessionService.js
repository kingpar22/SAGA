const jwt = require('jsonwebtoken');
const pool = require('../../config/database');
let io;
const setIO = (instance) => { io = instance; };
const notifyPermissions = (userId) => { if (io && Number.isInteger(Number(userId))) io.to(`user:${Number(userId)}`).emit('saga:permisos-actualizados'); };
const notifyChanged = () => { if(io) io.to('saga:administradores').emit('saga:sesiones-actualizadas'); };
const notify = (ids, reason='Sesión cerrada por un administrador') => {
  notifyChanged();
  if (!io) return;
  for (const id of ids) {
    const room = `session:${id}`;
    io.to(room).emit('saga:sesion-revocada', { mensaje: reason });
    // Entregar primero el evento antes de desconectar el socket.
    setTimeout(()=>io?.in(room).disconnectSockets(true),250);
  }
};
async function revoke(conn, userId, actorId, reason, exceptId=null) {
  const params = [userId];
  let extra = '';
  if (exceptId) { extra=' AND id<>?'; params.push(exceptId); }
  const [rows] = await conn.query(`SELECT sesion_id FROM sesiones_persistentes WHERE usuario_id=? AND revocado_at IS NULL AND expira_at>NOW()${extra} FOR UPDATE`, params);
  await conn.query(`UPDATE sesiones_persistentes SET revocado_at=NOW(), revocado_por=?, motivo_revocacion=? WHERE usuario_id=? AND revocado_at IS NULL${extra}`, [actorId,reason,...params]);
  return rows.map(x=>x.sesion_id).filter(Boolean);
}
function setupSocket(httpServer, allowedOrigin) {
  const {Server}=require('socket.io');
  const server=new Server(httpServer,{cors:{origin:allowedOrigin,credentials:true}});
  server.use(async(socket,next)=>{
    try {
      const token=socket.handshake.auth?.token;
      if (!token) return next(new Error('Sin token'));
      const payload=jwt.verify(token,process.env.JWT_SECRET);
      if (!payload.sid) return next(new Error('Sesión no identificada'));
      const [[session]]=await pool.query(`SELECT s.id FROM sesiones_persistentes s JOIN usuarios u ON u.id=s.usuario_id LEFT JOIN empleados e ON e.id=u.empleado_id WHERE s.sesion_id=? AND s.usuario_id=? AND s.revocado_at IS NULL AND s.expira_at>NOW() AND u.estado='ACTIVO' AND (u.empleado_id IS NULL OR e.estado='ACTIVO')`,[payload.sid,payload.id]);
      if(!session)return next(new Error('Sesión revocada'));
      socket.data.sessionId=payload.sid;
      socket.data.userId=Number(payload.id);
      const [[admin]]=await pool.query(`SELECT EXISTS(SELECT 1 FROM usuario_roles ur JOIN roles r ON r.id=ur.rol_id WHERE ur.usuario_id=? AND r.activo=1 AND r.codigo IN ('ADMINISTRADOR','SUPERADMIN')) AS permitido`,[payload.id]);
      socket.data.isAdmin=!!admin?.permitido;
      next();
    }catch(e){next(new Error('Sesión no autorizada'));}
  });
  server.on('connection',socket=>{ socket.join(`session:${socket.data.sessionId}`); socket.join(`user:${socket.data.userId}`); if(socket.data.isAdmin) socket.join('saga:administradores'); });
  setIO(server);
  return server;
}
module.exports={notify,notifyChanged,notifyPermissions,revoke,setupSocket};
