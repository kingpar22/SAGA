/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";

export default function ModalCredenciales({
  abierto,
  onCerrar,
  servicio,
  formCredenciales,
  setFormCredenciales,
  routers = [],
  guardando = false,
  errorModal = "",
  onSubmit,
}) {
  const [mostrarPass, setMostrarPass] = useState(false);

  useEffect(() => {
    if (abierto) {
      setMostrarPass(false);
    }
  }, [abierto, servicio?.id]);

  if (!abierto || !servicio) return null;

  const codigoTipo = String(
    servicio.tipo_servicio_codigo || servicio.tipo_codigo || ""
  ).toUpperCase();
  const esInternet = codigoTipo === "INTERNET";
  const valorUsuario =
    formCredenciales.usuario ??
    formCredenciales.username_pppoe ??
    formCredenciales.username ??
    "";

  return (
    <div
      className="saga-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !guardando) {
          onCerrar?.();
        }
      }}
    >
      <div className="saga-modal saga-modal-md">
        <div className="saga-modal-header">
          <div>
            <h3 className="saga-modal-title">
              Credenciales {esInternet ? "PPPoE" : "Xtream IPTV"}
            </h3>
            <p className="saga-modal-subtitle">
              Servicio: {servicio.folio || `#${servicio.id}`}
            </p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            onClick={onCerrar}
            disabled={guardando}
            aria-label="Cerrar modal"
          >
            ×
          </button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="saga-modal-body">
            {errorModal && (
              <div className="saga-form-error" style={{ marginBottom: 12 }}>
                {errorModal}
              </div>
            )}

            <div className="saga-form-group">
              <label>{esInternet ? "Usuario PPPoE" : "Usuario Xtream"}</label>
              <input
                type="text"
                className="saga-input"
                value={valorUsuario}
                onChange={(e) =>
                  setFormCredenciales((prev) => ({
                    ...prev,
                    usuario: e.target.value,
                  }))
                }
                disabled={guardando}
                required
              />
            </div>

            <div className="saga-form-group">
              <label>
                Contraseña{" "}
                <span className="saga-text-muted" style={{ fontWeight: 400 }}>
                  (dejar en blanco para conservar la actual)
                </span>
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type={mostrarPass ? "text" : "password"}
                  className="saga-input"
                  value={formCredenciales.password || ""}
                  onChange={(e) =>
                    setFormCredenciales((prev) => ({
                      ...prev,
                      password: e.target.value,
                    }))
                  }
                  placeholder="••••••••"
                  disabled={guardando}
                />
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setMostrarPass((v) => !v)}
                  disabled={guardando}
                >
                  {mostrarPass ? "Ocultar" : "Ver"}
                </button>
              </div>
            </div>

            {esInternet && (
              <div className="saga-form-group">
                <label>Router MikroTik asignado</label>
                <select
                  className="saga-select"
                  value={formCredenciales.router_mikrotik_id || ""}
                  onChange={(e) =>
                    setFormCredenciales((prev) => ({
                      ...prev,
                      router_mikrotik_id: e.target.value,
                    }))
                  }
                  disabled={guardando}
                >
                  <option value="">Sin router específico</option>
                  {routers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre} ({r.host})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={onCerrar}
              disabled={guardando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-primary"
              disabled={guardando}
            >
              {guardando ? "Guardando..." : "Guardar Credenciales"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}