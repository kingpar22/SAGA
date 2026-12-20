/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/use-memo */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL } from '../../servicios/api.js';
import './Sesiones.css';

const TZ_LOCAL = 'America/Mexico_City';

function parseFecha(v) {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'string') {
    const limpio = v.trim();
    const tieneZona = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(limpio);
    const iso = tieneZona ? limpio : `${limpio.replace(' ', 'T')}Z`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

const fecha = (v) => {
  if (!v) return 'Sin registro';
  const d = parseFecha(v);
  if (!d) return String(v);
  return d.toLocaleString('es-MX', {
    timeZone: TZ_LOCAL,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

function modelo(s) {
  if (s.nombre_dispositivo) return s.nombre_dispositivo;
  const ua = s.user_agent || s.dispositivo || '';
  const android = ua.match(/Android[^;)]*;\s*([^;)]+?)\s*(?:Build\/|\))/i);
  if (android) {
    const candidate = android[1].replace(/^(?:[a-z]{2}(?:-[A-Z]{2})?;\s*)+/, '').trim();
    if (candidate && !/^(?:wv|Mobile|Linux|Android|K|U)$/i.test(candidate) && candidate.length < 65) {
      return candidate;
    }
  }
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  return null;
}

function plataforma(s) {
  const ua = `${s.user_agent || ''} ${s.dispositivo || ''}`;
  if (/Android/i.test(ua)) return { nombre: 'Android', icono: '📱' };
  if (/iPhone|iPad|iOS/i.test(ua)) return { nombre: 'iPhone y iPad', icono: '📱' };
  if (/Windows/i.test(ua)) return { nombre: 'Windows', icono: '💻' };
  if (/Macintosh|Mac OS X/i.test(ua)) return { nombre: 'macOS', icono: '💻' };
  if (/Linux/i.test(ua)) return { nombre: 'Linux', icono: '🖥️' };
  return { nombre: 'Otros dispositivos', icono: '🖥️' };
}

function navegador(s) {
  const ua = s.user_agent || s.dispositivo || '';
  if (/Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Chrome\//i.test(ua)) return 'Google Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Navegador sin identificar';
}

function sesionActual() {
  try {
    const token = sessionStorage.getItem('saga_token');
    if (!token) return null;
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part)).sid || null;
  } catch {
    return null;
  }
}

export default function Sesiones() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('activas');
  const [search, setSearch] = useState('');
  const [view, setView] = useState('dispositivos');
  const [selected, setSelected] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [editando, setEditando] = useState(null);
  const [nombre, setNombre] = useState('');
  const [errorNombre, setErrorNombre] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const currentSid = useMemo(sesionActual, []);

  const request = useCallback(async (path, opts = {}) => {
    const token = sessionStorage.getItem('saga_token');
    const r = await fetch(`${API_URL}/sesiones${path}`, {
      ...opts,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.mensaje || 'Error al consultar sesiones');
    return d;
  }, []);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const d = await request('/');
      setRows(Array.isArray(d.sesiones) ? d.sesiones : []);
      setNow(Date.now());
      setError('');
    } catch (e) {
      if (!silent) setError(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => load(true), 15000);
    const tick = window.setInterval(() => setNow(Date.now()), 5000);
    const token = sessionStorage.getItem('saga_token');
    const onFocus = () => load(true);
    window.addEventListener('focus', onFocus);

    if (!token) {
      return () => {
        window.clearInterval(interval);
        window.clearInterval(tick);
        window.removeEventListener('focus', onFocus);
      };
    }

    const socket = io(API_URL.replace(/\/api\/?$/, ''), {
      auth: { token },
      transports: ['polling', 'websocket'],
    });
    socket.on('connect_error', () => {});
    socket.on('saga:sesiones-actualizadas', () => load(true));

    return () => {
      window.clearInterval(interval);
      window.clearInterval(tick);
      window.removeEventListener('focus', onFocus);
      socket?.removeAllListeners?.();
      socket?.disconnect?.();
    };
  }, [load]);

  useEffect(() => {
    if (!selected && !editando && !confirmacion) return;
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (confirmacion) setConfirmacion(null);
      else if (editando) setEditando(null);
      else if (selected) setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, editando, confirmacion, busy]);

  const guardarNombre = async () => {
    if (!editando || busy) return;
    const limpio = nombre.trim();
    if (!limpio) {
      setErrorNombre('Escribe un nombre para identificar este dispositivo.');
      return;
    }
    try {
      setBusy(true);
      setErrorNombre('');
      setError('');
      setMessage('');
      await request(`/${editando.id}/nombre`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: limpio }),
      });
      setRows((prev) =>
        prev.map((s) =>
          s.id === editando.id ||
          (editando.dispositivo_hash &&
            s.usuario_id === editando.usuario_id &&
            s.dispositivo_hash === editando.dispositivo_hash)
            ? { ...s, nombre_dispositivo: limpio }
            : s
        )
      );
      setEditando(null);
      setSelected(null);
      setExpandedId(null);
      setMessage('Nombre actualizado correctamente');
      await load(true);
    } catch (e) {
      setErrorNombre(e.message || 'No se pudo guardar el nombre.');
    } finally {
      setBusy(false);
    }
  };

  const isActive = useCallback((s) => {
    if (s.revocado_at) return false;
    const exp = parseFecha(s.expira_at);
    return exp ? exp.getTime() > now : false;
  }, [now]);

  const counts = useMemo(() => ({
    activas: rows.filter(isActive).length,
    usuarios: new Set(rows.filter(isActive).map((s) => s.usuario_id)).size,
    revocadas: rows.filter((s) => !!s.revocado_at).length,
  }), [rows, isActive]);

  const visible = useMemo(() => rows.filter((s) => {
    const estado = filter === 'todas' || (filter === 'activas' ? isActive(s) : !isActive(s));
    const match = `${s.username || ''} ${s.nombre_mostrar || ''} ${s.ip || ''} ${plataforma(s).nombre} ${navegador(s)} ${modelo(s) || ''}`
      .toLowerCase()
      .includes(search.trim().toLowerCase());
    return estado && match;
  }), [rows, filter, search, isActive]);

  const groups = useMemo(() => {
    const result = {};
    visible.forEach((s) => {
      const p = plataforma(s);
      if (!result[p.nombre]) result[p.nombre] = { ...p, sesiones: [] };
      result[p.nombre].sesiones.push(s);
    });
    return Object.values(result);
  }, [visible]);

  const isOwnCurrentSession = (s) => Boolean(currentSid && s.sesion_id === currentSid);
  const canRevoke = (s) => isActive(s) && !isOwnCurrentSession(s) && !s.es_superadmin;
  const countActive = (userId) =>
    rows.filter((s) => Number(s.usuario_id) === Number(userId) && isActive(s) && !isOwnCurrentSession(s)).length;

  const ejecutarRevocacion = async () => {
    if (!confirmacion || busy) return;
    const { s, todas } = confirmacion;
    try {
      setBusy(true);
      setError('');
      setMessage('');
      const d = await request(
        todas ? `/usuario/${s.usuario_id}/revocar-todas` : `/${s.id}/revocar`,
        { method: 'PATCH' }
      );
      setMessage(d.mensaje || 'Sesión cerrada');
      setConfirmacion(null);
      setSelected(null);
      await load(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const detalle = (s) => (
    <div className="sd-detail">
      <div><span>Usuario</span><strong>{s.username} {s.nombre_mostrar ? `· ${s.nombre_mostrar}` : ''}</strong></div>
      <div><span>Dispositivo</span><strong>{modelo(s) || plataforma(s).nombre} · {navegador(s)}</strong></div>
      <div><span>Dirección IP</span><strong>{s.ip || 'No registrada'}</strong></div>
      <div><span>Inicio</span><strong>{fecha(s.created_at)}</strong></div>
      <div><span>Última actividad</span><strong>{fecha(s.ultima_actividad_at)}</strong></div>
      <div><span>Vencimiento</span><strong>{fecha(s.expira_at)}</strong></div>
      <div><span>Estado</span><strong>{isActive(s) ? 'Activa' : s.revocado_at ? 'Revocada' : 'Expirada'}</strong></div>
      {s.revocado_at && (
        <>
          <div><span>Fecha de revocación</span><strong>{fecha(s.revocado_at)}</strong></div>
          <div><span>Motivo</span><strong>{s.motivo_revocacion || 'No especificado'}</strong></div>
          {s.revocado_por && <div><span>Revocada por (ID)</span><strong>{s.revocado_por}</strong></div>}
        </>
      )}
      <div className="sd-detail-actions">
        <button
          type="button"
          className="sd-detail-button"
          onClick={() => {
            setEditando(s);
            setNombre(s.nombre_dispositivo || modelo(s) || '');
            setErrorNombre('');
          }}
        >
          ✎ Asignar nombre
        </button>
        {canRevoke(s) && (
          <button
            className="sd-danger"
            type="button"
            onClick={() => setConfirmacion({ s, todas: false })}
          >
            Cerrar esta sesión
          </button>
        )}
        {canRevoke(s) && countActive(s.usuario_id) > 1 && (
          <button
            className="sd-outline-danger"
            type="button"
            onClick={() => setConfirmacion({ s, todas: true })}
          >
            Cerrar todas las de {s.username}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="sesiones-page sd-page">
      <header className="sd-header">
        <div>
          <h1>Control de sesiones</h1>
          <p>Dispositivos conectados y accesos de SAGA</p>
        </div>
        <button
          type="button"
          className="sd-refresh"
          disabled={loading}
          onClick={() => {
            setMessage('');
            load();
          }}
        >
          ↻ Actualizar
        </button>
      </header>

      <div className="sd-stats">
        <div><span>Sesiones activas</span><strong>{counts.activas}</strong></div>
        <div><span>Usuarios conectados</span><strong>{counts.usuarios}</strong></div>
        <div><span>Sesiones revocadas</span><strong>{counts.revocadas}</strong></div>
      </div>

      {error && <p className="sesiones-error" role="alert">{error}</p>}
      {message && <p className="sesiones-success" role="status">{message}</p>}

      <div className="sd-toolbar">
        <div className="sd-tabs">
          <button
            type="button"
            className={view === 'dispositivos' ? 'on' : ''}
            onClick={() => {
              setMessage('');
              setView('dispositivos');
            }}
          >
            ▣ Dispositivos
          </button>
          <button
            type="button"
            className={view === 'tabla' ? 'on' : ''}
            onClick={() => {
              setMessage('');
              setView('tabla');
            }}
          >
            ☷ Tabla general
          </button>
        </div>
        <div className="sd-filters">
          <input
            aria-label="Buscar sesiones"
            placeholder="Buscar usuario, IP, navegador..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filtrar sesiones"
            value={filter}
            onChange={(e) => {
              setMessage('');
              setFilter(e.target.value);
            }}
          >
            <option value="activas">Activas</option>
            <option value="historial">Revocadas y expiradas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
      </div>

      <p className="sd-counter">
        {visible.length} sesiones · Actualización en vivo y respaldo cada 15 segundos
      </p>

      {loading ? (
        <div className="sd-empty">Cargando sesiones...</div>
      ) : visible.length === 0 ? (
        <div className="sd-empty">No se encontraron sesiones con estos filtros.</div>
      ) : view === 'dispositivos' ? (
        <div className="sd-groups">
          {groups.map((g) => (
            <section className="sd-group" key={g.nombre}>
              <div className="sd-group-title">
                <span className="sd-os-icon">{g.icono}</span>
                <div>
                  <h2>{g.sesiones.length} {g.sesiones.length === 1 ? 'sesión' : 'sesiones'} en {g.nombre}</h2>
                  <p>Selecciona un dispositivo para ver los detalles</p>
                </div>
              </div>
              {g.sesiones.map((s) => (
                <div className="sd-device" key={s.id}>
                  <button
                    className="sd-device-main"
                    type="button"
                    aria-expanded={expandedId === s.id}
                    onClick={() => setExpandedId((v) => (v === s.id ? null : s.id))}
                  >
                    <span className="sd-device-icon">{g.icono}</span>
                    <span className="sd-device-text">
                      <strong>{modelo(s) || `${g.nombre} · ${navegador(s)}`}</strong>
                      <small>{s.username} · {navegador(s)} · {s.ip || 'IP no registrada'}</small>
                      <small>Última actividad: {fecha(s.ultima_actividad_at)}</small>
                      <small className={isActive(s) ? 'sd-active' : 'sd-muted'}>
                        {isOwnCurrentSession(s) ? '✓ Esta es tu sesión actual · ' : ''}
                        {isActive(s) ? '● Activa' : s.revocado_at ? 'Revocada' : 'Expirada'}
                      </small>
                    </span>
                    <span className="sd-chevron">{expandedId === s.id ? '⌄' : '›'}</span>
                  </button>
                  {expandedId === s.id && detalle(s)}
                </div>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="sd-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Dispositivo</th>
                <th>IP</th>
                <th>Inicio</th>
                <th>Última actividad</th>
                <th>Estado</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.username}</strong><small>{s.nombre_mostrar}</small></td>
                  <td>{modelo(s) || plataforma(s).nombre} · {navegador(s)}</td>
                  <td>{s.ip || '—'}</td>
                  <td>{fecha(s.created_at)}</td>
                  <td>{fecha(s.ultima_actividad_at)}</td>
                  <td className={isActive(s) ? 'sd-active' : 'sd-muted'}>
                    {isActive(s) ? 'Activa' : s.revocado_at ? 'Revocada' : 'Expirada'}
                  </td>
                  <td>
                    <button type="button" className="sd-detail-button" onClick={() => setSelected(s)}>
                      Ver detalles
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="sd-note">
        Las sesiones de SUPERADMIN y tu sesión actual están protegidas contra la revocación desde este panel. El servidor también aplica estas restricciones. El navegador no siempre proporciona el modelo exacto del dispositivo.
      </p>

      {selected && (
        <div className="sd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className="sd-modal" role="dialog" aria-modal="true" aria-labelledby="sd-detail-title">
            <div className="sd-modal-head">
              <h2 id="sd-detail-title">Detalles de la sesión</h2>
              <button type="button" aria-label="Cerrar" onClick={() => setSelected(null)}>✕</button>
            </div>
            {detalle(selected)}
            <div className="sd-modal-footer">
              <button type="button" onClick={() => setSelected(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {editando && (
        <div className="sd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setEditando(null); }}>
          <div className="sd-modal sd-confirm" role="dialog" aria-modal="true" aria-labelledby="sd-rename-title">
            <div className="sd-modal-head">
              <h2 id="sd-rename-title">Asignar nombre al dispositivo</h2>
              <button type="button" aria-label="Cerrar" disabled={busy} onClick={() => setEditando(null)}>✕</button>
            </div>
            <p>Identifica el navegador de <strong>{editando.username}</strong> con un nombre fácil de reconocer, por ejemplo «PC de caja» o «Celular de oficina».</p>
            <label className="sd-name-label" htmlFor="sd-device-name">Nombre del dispositivo</label>
            {errorNombre && <p className="sd-name-error" role="alert">{errorNombre}</p>}
            <input
              id="sd-device-name"
              className="sd-name-input"
              type="text"
              autoFocus
              maxLength={80}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardarNombre(); } }}
              placeholder="Ej. Laptop de recepción"
              disabled={busy}
            />
            <p className="sd-name-help">El nombre se conservará en futuros inicios de sesión desde este navegador cuando tenga un identificador reconocido.</p>
            <div className="sd-modal-footer">
              <button type="button" disabled={busy} onClick={() => setEditando(null)}>Cancelar</button>
              <button type="button" className="sd-save-name" disabled={busy} onClick={guardarNombre}>
                {busy ? 'Guardando...' : 'Guardar nombre'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmacion && (
        <div className="sd-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setConfirmacion(null); }}>
          <div className="sd-modal sd-confirm" role="dialog" aria-modal="true" aria-labelledby="sd-confirm-title">
            <h2 id="sd-confirm-title">{confirmacion.todas ? 'Cerrar todas las sesiones' : 'Cerrar sesión'}</h2>
            <p>¿Deseas {confirmacion.todas ? 'cerrar todas las sesiones activas' : 'cerrar esta sesión'} de <strong>{confirmacion.s.username}</strong>?</p>
            <p>Los dispositivos afectados perderán el acceso a SAGA.</p>
            <div className="sd-modal-footer">
              <button type="button" disabled={busy} onClick={() => setConfirmacion(null)}>Cancelar</button>
              <button type="button" disabled={busy} className="sd-danger" onClick={ejecutarRevocacion}>
                {busy ? 'Cerrando...' : 'Confirmar cierre'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}