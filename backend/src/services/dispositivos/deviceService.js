const crypto = require('node:crypto');
const COOKIE = 'saga_dispositivo';
const cookieOptions = () => ({httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', path:'/', maxAge:365*24*60*60*1000});
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
// Identificador aleatorio por navegador; no fingerprint ni geolocalización.
function obtenerDispositivo(req) {
  const raw = req.cookies?.[COOKIE];
  if (typeof raw === 'string' && /^[a-f0-9]{64}$/.test(raw)) return {token:raw,hash:sha(raw),nuevo:false};
  const token=crypto.randomBytes(32).toString('hex');
  return {token,hash:sha(token),nuevo:true};
}
function fijarCookie(res, device) { if(device.nuevo)res.cookie(COOKIE,device.token,cookieOptions()); }
module.exports={obtenerDispositivo,fijarCookie};
