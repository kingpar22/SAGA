/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";

const CREDENCIALES_INICIAL = {
  router_mikrotik_id: "",
  username_pppoe: "",
  password: "",
  ip_remota: "",
  ip_local: "",
  caller_id: "",
  comentario_mikrotik: "",
  perfil_mikrotik: "",
  estado_deseado: "ACTIVA",
  servidor_xtream_id: "",
  identificador_externo: "",
  username: "",
  conexiones_maximas: 1,
  fecha_expiracion: "",
  estado: "ACTIVA",
};

export default function ModalCredencialesServicio({
  abierto,
  cliente,
  servicio,
  catalogosRed,
  onClose,
  onGuardado,
}) {
  const [form, setForm] = useState(CREDENCIALES_INICIAL);
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto || !servicio) return;
    const expStr = servicio.xtream?.fecha_expiracion
      ? String(servicio.xtream.fecha_expiracion).slice(0, 16)
      : "";

    setForm({
      router_mikrotik_id:
        servicio.pppoe?.router_mikrotik_id ?? servicio.si_router_mikrotik_id ?? "",
      username_pppoe: servicio.pppoe?.username_pppoe || "",
      password: servicio.pppoe?.password || "",
      ip_remota: servicio.pppoe?.ip_remota || servicio.ip_asignada || "",
      ip_local: servicio.pppoe?.ip_local || "",
      caller_id: servicio.pppoe?.caller_id || "",
      comentario_mikrotik: servicio.pppoe?.comentario_mikrotik || "",
      perfil_mikrotik: servicio.pppoe?.perfil_mikrotik || servicio.perfil_red || "",
      estado_deseado: servicio.pppoe?.estado_deseado || "ACTIVA",
      servidor_xtream_id:
        servicio.xtream?.servidor_xtream_id ?? servicio.stv_servidor_xtream_id ?? "",
      identificador_externo: servicio.xtream?.identificador_externo || "",
      username: servicio.xtream?.username || "",
      conexiones_maximas: servicio.xtream?.conexiones_maximas ?? 1,
      fecha_expiracion: expStr,
      estado: servicio.xtream?.estado || "ACTIVA",
    });
    setMostrarPassword(false);
    setError("");
    setGuardando(false);
  }, [abierto, servicio]);

  if (!abierto || !cliente || !servicio) return null;

  const esInternet = servicio.tipo_codigo === "INTERNET";
  const routers = catalogosRed?.routers || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (esInternet && (!form.router_mikrotik_id || !form.username_pppoe.trim())) {
      setError("Selecciona el router MikroTik e indica el usuario PPPoE.");
      return;
    }
    if (!esInternet && (!form.servidor_xtream_id || !form.username.trim())) {
      setError("Indica el ID del servidor Xtream y el usuario.");
      return;
    }

    try {
      setGuardando(true);
      setError("");

      const payload = esInternet
        ? {
            router_mikrotik_id: Number(form.router_mikrotik_id),
            username_pppoe: form.username_pppoe.trim(),
            password: form.password,
            ip_remota: form.ip_remota,
            ip_local: form.ip_local,
            caller_id: form.caller_id,
            comentario_mikrotik: form.comentario_mikrotik,
            perfil_mikrotik: form.perfil_mikrotik,
            estado_deseado: form.estado_deseado,
          }
        : {
            servidor_xtream_id: Number(form.servidor_xtream_id),
            identificador_externo: form.identificador_externo,
            username: form.username.trim(),
            password: form.password,
            conexiones_maximas: Number(form.conexiones_maximas || 1),
            fecha_expiracion: form.fecha_expiracion || null,
            estado: form.estado,
          };

      const datos = await apiRequest(
        `/clientes/${cliente.id}/servicios/${servicio.id}/credenciales`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      if (typeof onGuardado === "function") {
        await onGuardado(datos.mensaje || "Credenciales guardadas correctamente");
      }
      onClose?.();
    } catch (err) {
      setError(err.message || "No se pudieron guardar las credenciales");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) =>
        e.target === e.currentTarget && !guardando && onClose?.()
      }
    >
      <div className="saga-modal saga-modal-lg clientes-modal">
        <div className="saga-modal-header">
          <div>
            <h2>
              {esInternet ? "Cuenta PPPoE (MikroTik)" : "Cuenta Xtream (Televisión)"}
            </h2>
            <p>
              {servicio.folio} · {cliente.nombres || cliente.nombre || ""}
            </p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            disabled={guardando}
            onClick={() => onClose?.()}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="saga-modal-body clientes-form">
            {error && (
              <div className="clientes-error">
                <i className="fas fa-circle-exclamation"></i>
                {error}
              </div>
            )}

            <div className="clientes-form-grid">
              {esInternet ? (
                <>
                  <label className="saga-form-group">
                    <span>Router MikroTik *</span>
                    <select
                      className="saga-select"
                      value={form.router_mikrotik_id}
                      onChange={(e) =>
                        setForm({ ...form, router_mikrotik_id: e.target.value })
                      }
                      disabled={guardando}
                      required
                    >
                      <option value="">Selecciona un router</option>
                      {routers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo} · {r.nombre} ({r.host})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>Usuario PPPoE *</span>
                    <input
                      className="saga-input"
                      value={form.username_pppoe}
                      onChange={(e) =>
                        setForm({ ...form, username_pppoe: e.target.value })
                      }
                      disabled={guardando}
                      required
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Contraseña PPPoE</span>
                    <div className="cliente-clave-input">
                      <input
                        className="saga-input"
                        type={mostrarPassword ? "text" : "password"}
                        value={form.password}
                        onChange={(e) =>
                          setForm({ ...form, password: e.target.value })
                        }
                        placeholder="Dejar vacía para conservar la actual"
                        disabled={guardando}
                      />
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        onClick={() => setMostrarPassword((v) => !v)}
                        disabled={guardando}
                      >
                        <i
                          className={`fas ${
                            mostrarPassword ? "fa-eye-slash" : "fa-eye"
                          }`}
                        ></i>
                      </button>
                    </div>
                  </label>
                  <label className="saga-form-group">
                    <span>Perfil MikroTik</span>
                    <input
                      className="saga-input"
                      value={form.perfil_mikrotik}
                      onChange={(e) =>
                        setForm({ ...form, perfil_mikrotik: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>IP remota</span>
                    <input
                      className="saga-input"
                      value={form.ip_remota}
                      onChange={(e) =>
                        setForm({ ...form, ip_remota: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>IP local</span>
                    <input
                      className="saga-input"
                      value={form.ip_local}
                      onChange={(e) =>
                        setForm({ ...form, ip_local: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Caller ID / MAC</span>
                    <input
                      className="saga-input"
                      value={form.caller_id}
                      onChange={(e) =>
                        setForm({ ...form, caller_id: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Estado deseado</span>
                    <select
                      className="saga-select"
                      value={form.estado_deseado}
                      onChange={(e) =>
                        setForm({ ...form, estado_deseado: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="ACTIVA">ACTIVA</option>
                      <option value="SUSPENDIDA">SUSPENDIDA</option>
                      <option value="DESHABILITADA">DESHABILITADA</option>
                    </select>
                  </label>
                  <label className="saga-form-group clientes-span-2">
                    <span>Comentario MikroTik</span>
                    <textarea
                      className="saga-textarea"
                      rows="2"
                      value={form.comentario_mikrotik}
                      onChange={(e) =>
                        setForm({ ...form, comentario_mikrotik: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="saga-form-group">
                    <span>ID Servidor Xtream *</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="1"
                      value={form.servidor_xtream_id}
                      onChange={(e) =>
                        setForm({ ...form, servidor_xtream_id: e.target.value })
                      }
                      disabled={guardando}
                      required
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Usuario Xtream *</span>
                    <input
                      className="saga-input"
                      value={form.username}
                      onChange={(e) =>
                        setForm({ ...form, username: e.target.value })
                      }
                      disabled={guardando}
                      required
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Contraseña Xtream</span>
                    <div className="cliente-clave-input">
                      <input
                        className="saga-input"
                        type={mostrarPassword ? "text" : "password"}
                        value={form.password}
                        onChange={(e) =>
                          setForm({ ...form, password: e.target.value })
                        }
                        placeholder="Dejar vacía para conservar la actual"
                        disabled={guardando}
                      />
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        onClick={() => setMostrarPassword((v) => !v)}
                        disabled={guardando}
                      >
                        <i
                          className={`fas ${
                            mostrarPassword ? "fa-eye-slash" : "fa-eye"
                          }`}
                        ></i>
                      </button>
                    </div>
                  </label>
                  <label className="saga-form-group">
                    <span>ID externo</span>
                    <input
                      className="saga-input"
                      value={form.identificador_externo}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          identificador_externo: e.target.value,
                        })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Conexiones máximas</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="1"
                      value={form.conexiones_maximas}
                      onChange={(e) =>
                        setForm({ ...form, conexiones_maximas: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Estado</span>
                    <select
                      className="saga-select"
                      value={form.estado}
                      onChange={(e) =>
                        setForm({ ...form, estado: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="ACTIVA">ACTIVA</option>
                      <option value="SUSPENDIDA">SUSPENDIDA</option>
                      <option value="EXPIRADA">EXPIRADA</option>
                      <option value="DESHABILITADA">DESHABILITADA</option>
                      <option value="DESCONOCIDA">DESCONOCIDA</option>
                    </select>
                  </label>
                  <label className="saga-form-group clientes-span-2">
                    <span>Fecha de expiración</span>
                    <input
                      className="saga-input"
                      type="datetime-local"
                      value={form.fecha_expiracion}
                      onChange={(e) =>
                        setForm({ ...form, fecha_expiracion: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                </>
              )}
            </div>
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              disabled={guardando}
              onClick={() => onClose?.()}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-primary"
              disabled={guardando}
            >
              {guardando ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>Guardando...
                </>
              ) : (
                <>
                  <i className="fas fa-save"></i>Guardar credenciales
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}