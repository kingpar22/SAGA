const jwt = require('jsonwebtoken');
const pool = require('../config/database');
async function verificarToken(req,res,next){
  try{
    const parts=(req.headers.authorization||'').split(' ');
    if(parts.length!==2||parts[0]!=='Bearer')return res.status(401).json({ok:false,mensaje:'Token requerido'});
    const data=jwt.verify(parts[1],process.env.JWT_SECRET);
    if(!data.id||!data.sid)return res.status(401).json({ok:false,mensaje:'Token sin sesión identificada; inicia sesión nuevamente'});
    const [[row]]=await pool.query(`SELECT s.id, u.estado AS usuario_estado, e.estado AS empleado_estado, u.empleado_id FROM sesiones_persistentes s JOIN usuarios u ON u.id=s.usuario_id LEFT JOIN empleados e ON e.id=u.empleado_id WHERE s.sesion_id=? AND s.usuario_id=? AND s.revocado_at IS NULL AND s.expira_at>NOW() LIMIT 1`,[data.sid,data.id]);
    if(!row||row.usuario_estado!=='ACTIVO'||(row.empleado_id!==null&&row.empleado_estado!=='ACTIVO'))return res.status(401).json({ok:false,codigo:'SESION_REVOCADA',mensaje:'Tu sesión fue cerrada o tu cuenta está inactiva'});
    req.usuario=data;
    // Actualizar actividad sin esperar para responder; falla no invalida el acceso.
    pool.query('UPDATE sesiones_persistentes SET ultima_actividad_at=NOW() WHERE id=?',[row.id]).catch(e=>console.error('Actividad sesión:',e));
    next();
  }catch(e){if(e.name==='TokenExpiredError')return res.status(401).json({ok:false,mensaje:'La sesión expiró'});if(e.name==='JsonWebTokenError')return res.status(401).json({ok:false,mensaje:'Token inválido'});console.error('Verificar sesión:',e);return res.status(503).json({ok:false,mensaje:'No se pudo verificar la sesión'});}
}
module.exports={verificarToken};
