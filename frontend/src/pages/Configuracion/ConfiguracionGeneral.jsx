/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { API_URL } from "../../servicios/api.js";
import DatosEmpresa from "./DatosEmpresa";
import "./Configuracion.css";

const TABS = [
  { id: "empresa", titulo: "Empresa", subtitulo: "Datos del ISP", icono: "fa-building" },
  { id: "cobranza", titulo: "Cobranza", subtitulo: "Ciclos y vencimientos", icono: "fa-file-invoice-dollar" },
  { id: "cortes", titulo: "Cortes", subtitulo: "Cortes y reconexiones", icono: "fa-scissors" },
  { id: "seguridad", titulo: "Seguridad", subtitulo: "Accesos y sesiones", icono: "fa-shield-halved" },
  { id: "red", titulo: "Dispositivos", subtitulo: "MikroTik y red", icono: "fa-network-wired" },
  { id: "auditoria", titulo: "Auditoría", subtitulo: "Historial de cambios", icono: "fa-clock-rotate-left" },
];

const BADGE_CRITICIDAD = {
  NORMAL: { texto: "Normal", clase: "badge-normal", icono: "fa-circle-check" },
  SENSIBLE: { texto: "Sensible · Admin", clase: "badge-sensible", icono: "fa-user-shield" },
  CRITICO: { texto: "Crítico · Superadmin", clase: "badge-critico", icono: "fa-triangle-exclamation" },
};

function ConfiguracionGeneral({ usuario, onCambiosPendientes }) {
  const [tabActiva, setTabActiva] = useState("empresa");
  const [configs, setConfigs] = useState({});
  const [originales, setOriginales] = useState({});
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  // Modal de confirmación para cambios críticos
  const [modalCritico, setModalCritico] = useState(false);
  const [motivoCambio, setMotivoCambio] = useState("");
  const [confirmacionTexto, setConfirmacionTexto] = useState("");

  const permisos = Array.isArray(usuario?.permisos) ? usuario.permisos : [];
  const roles = (Array.isArray(usuario?.roles) ? usuario.roles : []).map((r) =>
    String(typeof r === "string" ? r : r?.codigo).toUpperCase()
  );

  const esSuperadmin = roles.includes("SUPERADMIN");
  const esAdmin = esSuperadmin || roles.includes("ADMIN") || roles.includes("ADMINISTRADOR");
  const puedeEditarEmpresa = permisos.includes("configuracion.empresa");
  const puedeEditarCatalogos = permisos.includes("configuracion.catalogos");

  const headersAuth = () => ({
    Authorization: `Bearer ${sessionStorage.getItem("saga_token")}`,
  });

  const puedeEditarRegla = (item) => {
    if (!puedeEditarCatalogos || !item?.editable) return false;
    if (item.criticidad === "CRITICO") return esSuperadmin;
    if (item.criticidad === "SENSIBLE") return esAdmin;
    return true;
  };

  async function cargarConfiguraciones() {
    setCargando(true);
    setError("");
    try {
      const resp = await fetch(`${API_URL}/configuracion/general`, {
        credentials: "include",
        headers: headersAuth(),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.mensaje || "Error cargando configuraciones");

      setConfigs(data.configuraciones || {});
      const valoresPlanos = Object.fromEntries(
        Object.entries(data.configuraciones || {}).map(([k, v]) => [k, v.valor])
      );
      setOriginales(valoresPlanos);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  async function cargarHistorial() {
    try {
      const resp = await fetch(`${API_URL}/configuracion/general/historial?limite=50`, {
        credentials: "include",
        headers: headersAuth(),
      });
      const data = await resp.json();
      if (resp.ok && data.ok) {
        setHistorial(data.historial || []);
      }
    } catch (err) {
      console.error("Error cargando historial:", err);
    }
  }

  useEffect(() => {
    cargarConfiguraciones();
    cargarHistorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Detectar cambios pendientes en secciones técnicas (cobranza, cortes, seguridad, red)
  const clavesModificadas = Object.keys(configs).filter(
    (clave) => configs[clave]?.valor !== originales[clave]
  );
  const hayCambiosTecnicos = clavesModificadas.length > 0;

  useEffect(() => {
    if (tabActiva !== "empresa") {
      onCambiosPendientes?.(hayCambiosTecnicos);
    }
  }, [hayCambiosTecnicos, tabActiva, onCambiosPendientes]);

  const cambiarTab = (nuevaTab) => {
    if (nuevaTab === tabActiva) return;
    if (hayCambiosTecnicos) {
      if (!window.confirm("Tienes cambios sin guardar en esta sección. ¿Descartarlos y cambiar de pestaña?")) {
        return;
      }
      descartarCambiosTecnicos();
    }
    setError("");
    setMensaje("");
    setTabActiva(nuevaTab);
    if (nuevaTab === "auditoria") {
      cargarHistorial();
    }
  };

  const actualizarCampo = (clave, nuevoValor) => {
    setMensaje("");
    setError("");
    setConfigs((prev) => ({
      ...prev,
      [clave]: { ...prev[clave], valor: nuevoValor },
    }));
  };

  const descartarCambiosTecnicos = () => {
    setConfigs((prev) => {
      const restaurado = { ...prev };
      for (const k of Object.keys(restaurado)) {
        restaurado[k] = { ...restaurado[k], valor: originales[k] };
      }
      return restaurado;
    });
    setError("");
    setMensaje("");
  };

  const iniciarGuardado = () => {
    if (!hayCambiosTecnicos || guardando) return;
    const incluyeCriticos = clavesModificadas.some(
      (k) => configs[k]?.criticidad === "CRITICO"
    );
    if (incluyeCriticos) {
      setMotivoCambio("");
      setConfirmacionTexto("");
      setModalCritico(true);
      return;
    }
    ejecutarGuardado(false);
  };

  const ejecutarGuardado = async (confirmado = false) => {
    setGuardando(true);
    setError("");
    setMensaje("");
    try {
      const payload = Object.fromEntries(
        clavesModificadas.map((k) => [k, configs[k].valor])
      );

      const resp = await fetch(`${API_URL}/configuracion/general`, {
        method: "PUT",
        credentials: "include",
        headers: { ...headersAuth(), "Content-Type": "application/json" },
        body: JSON.stringify({
          configuraciones: payload,
          confirmacionCritica: confirmado,
          motivo: motivoCambio,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.mensaje || "No se pudo guardar la configuración");

      setModalCritico(false);
      setMensaje(data.mensaje || "Configuraciones actualizadas correctamente.");
      await cargarConfiguraciones();
      await cargarHistorial();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const itemsSeccion = Object.entries(configs).filter(
    ([, item]) => item.seccion === tabActiva
  );

  return (
    <div className="saga-company-page">
      {/* CABECERA MAESTRA */}
      <div className="saga-company-hero saga-card">
        <div className="saga-company-hero-icon">
          <i className="fas fa-sliders" aria-hidden="true" />
        </div>
        <div className="saga-company-hero-text">
          <div className="saga-company-eyebrow">CENTRO DE ADMINISTRACIÓN · SAGA V3</div>
          <h2>Configuración general</h2>
          <p>
            Define las reglas globales de operación, facturación, suspensiones y seguridad del sistema.
          </p>
        </div>
        <span className="saga-company-status">
          <i className="fas fa-shield-alt" aria-hidden="true" />{" "}
          {esSuperadmin ? "Modo SUPERADMIN" : esAdmin ? "Modo ADMIN" : "Modo Consulta"}
        </span>
      </div>

      {/* BARRA DE 6 SECCIONES */}
      <nav className="saga-config-tabs" aria-label="Secciones de configuración">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`saga-config-tab ${tabActiva === tab.id ? "activa" : ""}`}
            onClick={() => cambiarTab(tab.id)}
          >
            <i className={`fas ${tab.icono}`} aria-hidden="true" />
            <div>
              <strong>{tab.titulo}</strong>
              <span>{tab.subtitulo}</span>
            </div>
          </button>
        ))}
      </nav>

      {/* CONTENIDO DE SECCIÓN 1: EMPRESA */}
      {tabActiva === "empresa" && (
        <DatosEmpresa
          puedeEditar={puedeEditarEmpresa}
          onCambiosPendientes={onCambiosPendientes}
        />
      )}

      {/* CONTENIDO DE SECCIONES 2 A 5: REGLAS DEL SISTEMA */}
      {["cobranza", "cortes", "seguridad", "red"].includes(tabActiva) && (
        <>
          {error && <div className="saga-form-error" role="alert">{error}</div>}
          {mensaje && <div className="saga-form-success" role="status">{mensaje}</div>}

          {tabActiva === "cortes" && (
            <div className="saga-card saga-config-banner-seguridad">
              <i className="fas fa-shield-halved" aria-hidden="true" />
              <div>
                <strong>Protección de cortes activa:</strong>{" "}
                {configs.cortes_reales_activos?.valor
                  ? "ATENCIÓN: Los cortes reales en MikroTik están ACTIVADOS."
                  : "Los cortes reales están DESACTIVADOS. El motor opera únicamente en modo simulación."}
              </div>
            </div>
          )}

          <section className="saga-card saga-company-panel">
            {cargando ? (
              <p>Cargando parámetros del sistema...</p>
            ) : itemsSeccion.length === 0 ? (
              <p>No hay parámetros configurados para esta sección.</p>
            ) : (
              <div className="saga-config-grid">
                {itemsSeccion.map(([clave, item]) => {
                  const editable = puedeEditarRegla(item);
                  const badge = BADGE_CRITICIDAD[item.criticidad] || BADGE_CRITICIDAD.NORMAL;

                  return (
                    <div key={clave} className={`saga-config-item ${!editable ? "bloqueado" : ""}`}>
                      <div className="saga-config-item-info">
                        <div className="saga-config-item-head">
                          <label htmlFor={`cfg-${clave}`}>{item.etiqueta || clave}</label>
                          <span className={`saga-criticidad-badge ${badge.clase}`}>
                            <i className={`fas ${badge.icono}`} aria-hidden="true" /> {badge.texto}
                          </span>
                        </div>
                        <p>{item.descripcion}</p>
                      </div>

                      <div className="saga-config-item-control">
                        {item.tipo === "BOOLEAN" ? (
                          <label className="saga-switch">
                            <input
                              id={`cfg-${clave}`}
                              type="checkbox"
                              checked={Boolean(item.valor)}
                              disabled={!editable || guardando}
                              onChange={(e) => actualizarCampo(clave, e.target.checked)}
                            />
                            <span>{item.valor ? "Activado" : "Desactivado"}</span>
                          </label>
                        ) : item.tipo === "INTEGER" ? (
                          <input
                            id={`cfg-${clave}`}
                            type="number"
                            className="saga-input"
                            min={item.minimo ?? undefined}
                            max={item.maximo ?? undefined}
                            value={item.valor ?? ""}
                            disabled={!editable || guardando}
                            onChange={(e) =>
                              actualizarCampo(
                                clave,
                                e.target.value === "" ? "" : Number(e.target.value)
                              )
                            }
                          />
                        ) : (
                          <input
                            id={`cfg-${clave}`}
                            type="text"
                            className="saga-input"
                            placeholder="HH:MM"
                            value={item.valor ?? ""}
                            disabled={!editable || guardando}
                            onChange={(e) => actualizarCampo(clave, e.target.value)}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="saga-company-footer">
            <div className="saga-company-footer-note">
              <i className={`fas ${hayCambiosTecnicos ? "fa-exclamation-circle" : "fa-lock"}`} aria-hidden="true" />
              {hayCambiosTecnicos
                ? `Tienes ${clavesModificadas.length} cambio(s) pendiente(s) de aplicar.`
                : "Los parámetros sensibles y críticos quedan registrados en auditoría."}
            </div>
            {puedeEditarCatalogos && (
              <div className="saga-company-actions">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  disabled={!hayCambiosTecnicos || guardando}
                  onClick={descartarCambiosTecnicos}
                >
                  Descartar
                </button>
                <button
                  type="button"
                  className="saga-btn saga-btn-primary"
                  disabled={!hayCambiosTecnicos || guardando}
                  onClick={iniciarGuardado}
                >
                  <i className="fas fa-save" aria-hidden="true" />{" "}
                  {guardando ? "Aplicando..." : "Guardar reglas"}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* CONTENIDO DE SECCIÓN 6: AUDITORÍA E HISTORIAL */}
      {tabActiva === "auditoria" && (
        <section className="saga-card saga-company-panel">
          <div className="saga-company-section-head">
            <div className="saga-company-section-icon">
              <i className="fas fa-clock-rotate-left" aria-hidden="true" />
            </div>
            <div>
              <h3>Historial de cambios de configuración</h3>
              <p>Trazabilidad completa de modificaciones realizadas en el sistema.</p>
            </div>
          </div>

          {historial.length === 0 ? (
            <p>Aún no hay cambios registrados en el historial de configuración.</p>
          ) : (
            <div className="saga-table-responsive">
              <table className="saga-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Usuario</th>
                    <th>Acción</th>
                    <th>Detalle</th>
                    <th>Anterior → Nuevo</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.map((reg) => (
                    <tr key={reg.id}>
                      <td>{new Date(reg.created_at).toLocaleString("es-MX")}</td>
                      <td>{reg.usuario_nombre || reg.usuario_username || "Sistema"}</td>
                      <td><strong>{reg.accion}</strong></td>
                      <td>{reg.descripcion}</td>
                      <td>
                        <code>
                          {JSON.stringify(reg.datos_anteriores?.valor ?? reg.datos_anteriores)}
                        </code>{" "}
                        →{" "}
                        <code>
                          {JSON.stringify(reg.datos_nuevos?.valor ?? reg.datos_nuevos)}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* MODAL DE CONFIRMACIÓN PARA CAMBIOS CRÍTICOS (SUPERADMIN) */}
      {modalCritico && (
        <div className="cambios-modal-overlay" role="presentation">
          <div className="cambios-modal" role="dialog" aria-modal="true">
            <div className="cambios-modal-icono">
              <i className="fas fa-triangle-exclamation" />
            </div>
            <div className="cambios-modal-contenido">
              <h2>Confirmar cambio CRÍTICO</h2>
              <p>
                Estás a punto de modificar reglas críticas que afectan la operación automática de S.A.G.A.
              </p>
              <div className="saga-form-group" style={{ marginTop: 12, textAlign: "left" }}>
                <label htmlFor="motivo-critico">Motivo del cambio (recomendado):</label>
                <input
                  id="motivo-critico"
                  type="text"
                  className="saga-input"
                  placeholder="Ej. Ajuste tras pruebas de simulación"
                  value={motivoCambio}
                  onChange={(e) => setMotivoCambio(e.target.value)}
                />
              </div>
              <div className="saga-form-group" style={{ marginTop: 10, textAlign: "left" }}>
                <label htmlFor="confirmar-palabra">
                  Escribe <strong>CONFIRMAR</strong> para aplicar los cambios:
                </label>
                <input
                  id="confirmar-palabra"
                  type="text"
                  className="saga-input"
                  value={confirmacionTexto}
                  onChange={(e) => setConfirmacionTexto(e.target.value)}
                />
              </div>
            </div>
            <div className="cambios-modal-acciones">
              <button
                type="button"
                className="cambios-modal-seguir"
                onClick={() => setModalCritico(false)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="saga-btn saga-btn-primary"
                disabled={confirmacionTexto.trim().toUpperCase() !== "CONFIRMAR" || guardando}
                onClick={() => ejecutarGuardado(true)}
              >
                {guardando ? "Aplicando..." : "Confirmar y guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ConfiguracionGeneral;