import { useEffect } from "react";

function formatearFecha(fecha) {
  if (!fecha) return "—";
  const fechaObjeto = new Date(fecha);
  if (Number.isNaN(fechaObjeto.getTime())) return fecha;
  return fechaObjeto.toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ModalVerUsuario({ abierto, usuario = null, onCerrar }) {
  useEffect(() => {
    if (!abierto) return;
    const alPresionarTecla = (e) => {
      if (e.key === "Escape") {
        onCerrar?.();
      }
    };
    window.addEventListener("keydown", alPresionarTecla);
    return () => window.removeEventListener("keydown", alPresionarTecla);
  }, [abierto, onCerrar]);

  if (!abierto || !usuario) return null;

  const inicial = (usuario.nombre_mostrar || usuario.username || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <div
      className="usuario-modal-overlay saga-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCerrar?.();
        }
      }}
    >
      <div
        className="usuario-modal usuario-modal-ver"
        role="dialog"
        aria-modal="true"
      >
        <div className="usuario-modal-header">
          <div>
            <h2>Información del usuario</h2>
            <p>Datos generales de la cuenta seleccionada.</p>
          </div>
          <button
            type="button"
            className="usuario-modal-cerrar saga-btn-close"
            onClick={onCerrar}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="usuario-ver-contenido">
          <div className="usuario-ver-avatar">{inicial}</div>
          <h3>{usuario.nombre_mostrar}</h3>
          <span className="usuario-ver-username">@{usuario.username}</span>

          <div className="usuario-ver-grid">
            <div>
              <span>Correo</span>
              <strong>{usuario.email || "—"}</strong>
            </div>
            <div>
              <span>Rol</span>
              <strong>
                {usuario.roles || usuario.rol_nombre || "Sin rol"}
              </strong>
            </div>
            <div>
              <span>Estado</span>
              <strong>{usuario.estado}</strong>
            </div>
            <div>
              <span>Último acceso</span>
              <strong>{formatearFecha(usuario.ultimo_login_at)}</strong>
            </div>
            <div>
              <span>Creado</span>
              <strong>{formatearFecha(usuario.created_at)}</strong>
            </div>
            <div>
              <span>Acceso a todas las zonas</span>
              <strong>{usuario.acceso_todas_zonas ? "Sí" : "No"}</strong>
            </div>
          </div>
        </div>

        <div className="usuario-modal-actions">
          <button
            type="button"
            className="btn-cancelar saga-btn saga-btn-secondary"
            onClick={onCerrar}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}