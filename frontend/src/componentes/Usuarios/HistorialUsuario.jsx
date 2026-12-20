import { useEffect, useState } from "react";
import "./HistorialUsuario.css";
import { apiRequest } from "../../servicios/apiClient.js";

const ETIQUETAS = {
  CREAR_USUARIO: "Usuario creado",
  EDITAR_USUARIO: "Datos del usuario actualizados",
  RESTABLECER_PASSWORD_USUARIO: "Contraseña restablecida",
  CAMBIAR_ESTADO_USUARIO: "Estado de cuenta actualizado",
  CAMBIAR_MI_PASSWORD: "Contraseña cambiada",
};

const CLAVES_VISIBLES = [
  "username",
  "nombre_mostrar",
  "email",
  "estado",
  "rol",
  "roles",
  "password_actualizada",
  "password_restablecida",
  "sesiones_revocadas",
];

function fechaTexto(valor) {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "—";
  return fecha.toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function leerObjeto(valor) {
  if (!valor) return {};
  if (typeof valor === "object") return valor;
  try {
    const parsed = JSON.parse(valor);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function mostrarValor(valor) {
  if (Array.isArray(valor)) return valor.length ? valor.join(", ") : "—";
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "object") return JSON.stringify(valor);
  return String(valor);
}

export default function HistorialUsuario({ usuario, onCerrar }) {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState([]);
  const [paginas, setPaginas] = useState(1);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [detalleAbiertoId, setDetalleAbiertoId] = useState(null);

  useEffect(() => {
    if (!usuario?.id) return;
    let activo = true;

    (async () => {
      setCargando(true);
      setError("");
      setDetalleAbiertoId(null);
      try {
        const json = await apiRequest(
          `/usuarios/${usuario.id}/historial?pagina=${pagina}`,
          { cache: "no-store" }
        );
        if (!activo) return;
        setDatos(Array.isArray(json.historial) ? json.historial : []);
        setPaginas(Math.max(1, Number(json.paginas) || 1));
        setTotal(Number(json.total) || 0);
      } catch (err) {
        if (activo) setError(err.message || "No se pudo consultar el historial");
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [usuario?.id, pagina]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onCerrar?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCerrar]);

  if (!usuario) return null;

  return (
    <div
      className="usuario-modal-overlay saga-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar?.();
      }}
    >
      <div
        className="usuario-modal historial-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Historial del usuario"
      >
        <div className="historial-header">
          <div>
            <h2 className="historial-titulo">🕘 Historial del usuario</h2>
            <p className="historial-subtitulo">
              {usuario.nombre_mostrar || usuario.username} · @{usuario.username}
            </p>
          </div>
          <button
            type="button"
            className="usuario-modal-cerrar saga-btn-close"
            onClick={onCerrar}
            aria-label="Cerrar historial"
          >
            ×
          </button>
        </div>

        <div className="historial-resumen-bar">
          <span>Movimientos registrados en auditoría</span>
          <span className="historial-badge-total">{total}</span>
        </div>

        <div className="historial-lista">
          {cargando ? (
            <p className="historial-vacio">Cargando historial...</p>
          ) : error ? (
            <div className="saga-form-error" role="alert">
              {error}
            </div>
          ) : datos.length === 0 ? (
            <p className="historial-vacio">
              No hay movimientos registrados para este usuario.
            </p>
          ) : (
            datos.map((registro) => {
              const antes = leerObjeto(registro.datos_anteriores);
              const despues = leerObjeto(registro.datos_nuevos);
              const resUpper = String(registro.resultado || "").toUpperCase();
              const esError = resUpper === "FALLIDO" || resUpper === "ERROR";
              const estaAbierto = detalleAbiertoId === registro.id;

              const cambios = CLAVES_VISIBLES.filter(
                (clave) =>
                  Object.prototype.hasOwnProperty.call(despues, clave) &&
                  JSON.stringify(antes[clave]) !== JSON.stringify(despues[clave])
              );

              return (
                <article
                  key={registro.id}
                  className={`historial-item ${esError ? "historial-item--error" : ""}`}
                >
                  <div className="historial-item-top">
                    <h3 className="historial-evento-titulo">
                      {ETIQUETAS[registro.accion] ||
                        registro.accion?.replaceAll("_", " ") ||
                        "Movimiento"}
                    </h3>
                    <span className="historial-fecha">
                      {fechaTexto(registro.created_at)}
                    </span>
                  </div>

                  <p className="historial-descripcion">
                    {registro.descripcion || "Movimiento registrado"}
                  </p>

                  <div className="historial-meta">
                    <span>
                      Responsable:{" "}
                      <strong>{registro.responsable || "Sistema"}</strong>
                    </span>
                    {registro.resultado && (
                      <span
                        className={`historial-resultado-badge ${
                          esError ? "fail" : "ok"
                        }`}
                      >
                        {registro.resultado}
                      </span>
                    )}
                  </div>

                  {registro.motivo && (
                    <p className="historial-motivo">
                      <strong>Motivo:</strong> {registro.motivo}
                    </p>
                  )}

                  {cambios.length > 0 && (
                    <div className="historial-detalles">
                      <button
                        type="button"
                        className="historial-detalles-toggle"
                        aria-expanded={estaAbierto}
                        onClick={() =>
                          setDetalleAbiertoId((actual) =>
                            actual === registro.id ? null : registro.id
                          )
                        }
                      >
                        <span>{estaAbierto ? "▾" : "▸"}</span>
                        <span>Ver detalles del cambio</span>
                      </button>

                      {estaAbierto && (
                        <div className="historial-detalles-panel">
                          {cambios.map((clave) => (
                            <div key={clave}>
                              <strong>{clave.replaceAll("_", " ")}:</strong>{" "}
                              <span>
                                {Object.prototype.hasOwnProperty.call(antes, clave)
                                  ? `${mostrarValor(antes[clave])} → `
                                  : ""}
                                {mostrarValor(despues[clave])}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}

          {!cargando && paginas > 1 && (
            <div className="historial-paginacion">
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                disabled={cargando || pagina <= 1}
                onClick={() => setPagina((p) => p - 1)}
              >
                Anterior
              </button>
              <span>
                Página {pagina} de {paginas}
              </span>
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                disabled={cargando || pagina >= paginas}
                onClick={() => setPagina((p) => p + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </div>

        <div className="usuario-modal-actions">
          <button
            type="button"
            className="saga-btn saga-btn-secondary"
            onClick={onCerrar}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}