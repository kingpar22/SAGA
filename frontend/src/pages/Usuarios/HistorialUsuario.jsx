import { useEffect, useState } from "react";
import { API_URL } from "../../servicios/api.js";

const etiquetas = {
  CREAR_USUARIO: "Usuario creado",
  EDITAR_USUARIO: "Datos del usuario actualizados",
  RESTABLECER_PASSWORD_USUARIO: "Contraseña restablecida",
  CAMBIAR_ESTADO_USUARIO: "Estado de cuenta actualizado",
  CAMBIAR_MI_PASSWORD: "Contraseña cambiada",
};
const fechaTexto = (valor) => {
  if (!valor) return "—";
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
};
const clavesVisibles = ["username", "nombre_mostrar", "email", "estado", "rol", "roles", "password_actualizada", "password_restablecida", "sesiones_revocadas"];
const leerDatos = (valor) => {
  if (!valor) return {};
  try { return typeof valor === "string" ? JSON.parse(valor) : valor; }
  catch { return {}; }
};
const mostrarValor = (valor) => Array.isArray(valor) ? valor.join(", ") : typeof valor === "boolean" ? (valor ? "Sí" : "No") : String(valor ?? "—");

export default function HistorialUsuario({ usuario, onCerrar }) {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState([]);
  const [paginas, setPaginas] = useState(1);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controlador = new AbortController();
    async function consultar() {
      setCargando(true);
      setError("");
      try {
        const respuesta = await fetch(`${API_URL}/usuarios/${usuario.id}/historial?pagina=${pagina}`, {
          headers: { Authorization: `Bearer ${sessionStorage.getItem("saga_token")}` },
          signal: controlador.signal,
          cache: "no-store",
        });
        const json = await respuesta.json();
        if (!respuesta.ok) throw new Error(json.mensaje || "No se pudo consultar el historial");
        setDatos(Array.isArray(json.historial) ? json.historial : []);
        setPaginas(Math.max(1, Number(json.paginas) || 1));
        setTotal(Number(json.total) || 0);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controlador.signal.aborted) setCargando(false);
      }
    }
    consultar();
    return () => controlador.abort();
  }, [usuario.id, pagina]);

  return (
    <div className="usuario-modal-overlay saga-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="usuario-modal" role="dialog" aria-modal="true" aria-label="Historial del usuario" style={{ width: "min(780px, 95vw)", maxHeight: "90vh", overflowY: "auto" }}>
        <div className="usuario-modal-header">
          <div><h2>🕘 Historial del usuario</h2><p>{usuario.nombre_mostrar || usuario.username} · @{usuario.username}</p></div>
          <button type="button" className="usuario-modal-cerrar saga-btn-close" onClick={onCerrar} aria-label="Cerrar historial">×</button>
        </div>
        <div style={{ padding: "18px 22px" }}>
          <p style={{ marginBottom: 16 }}>Movimientos registrados en auditoría: <strong>{total}</strong></p>
          {cargando ? <p>Cargando historial...</p> : error ? <div className="usuario-form-error saga-form-error" role="alert">{error}</div> : datos.length === 0 ? <p>No hay movimientos registrados para este usuario.</p> : (
            <div style={{ display: "grid", gap: 12 }}>
              {datos.map((registro) => {
                const antes = leerDatos(registro.datos_anteriores);
                const despues = leerDatos(registro.datos_nuevos);
                const cambios = clavesVisibles.filter((clave) => Object.prototype.hasOwnProperty.call(despues, clave) && JSON.stringify(antes[clave]) !== JSON.stringify(despues[clave]));
                return <article key={registro.id} style={{ border: "1px solid var(--border-color, #e2e8f0)", borderRadius: 12, padding: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <strong>{etiquetas[registro.accion] || registro.accion?.replaceAll("_", " ")}</strong>
                    <small>{fechaTexto(registro.created_at)}</small>
                  </div>
                  <p style={{ margin: "8px 0" }}>{registro.descripcion || "Movimiento registrado"}</p>
                  <div style={{ fontSize: 13, opacity: 0.85 }}>Responsable: <strong>{registro.responsable || "Sistema"}</strong> · Resultado: {registro.resultado || "—"}</div>
                  {registro.motivo && <p style={{ marginTop: 8 }}>Motivo: {registro.motivo}</p>}
                  {cambios.length > 0 && <details style={{ marginTop: 10 }}><summary style={{ cursor: "pointer" }}>Ver detalles del cambio</summary><div style={{ marginTop: 8, display: "grid", gap: 5 }}>{cambios.map((clave) => <div key={clave} style={{ fontSize: 13 }}><strong>{clave.replaceAll("_", " ")}:</strong> {Object.prototype.hasOwnProperty.call(antes, clave) ? `${mostrarValor(antes[clave])} → ` : ""}{mostrarValor(despues[clave])}</div>)}</div></details>}
                </article>;
              })}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 20 }}>
            <button type="button" className="saga-btn saga-btn-secondary" disabled={cargando || pagina <= 1} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
            <span>Página {pagina} de {paginas}</span>
            <button type="button" className="saga-btn saga-btn-secondary" disabled={cargando || pagina >= paginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</button>
          </div>
        </div>
        <div className="usuario-modal-actions"><button type="button" className="saga-btn saga-btn-secondary" onClick={onCerrar}>Cerrar</button></div>
      </div>
    </div>
  );
}
