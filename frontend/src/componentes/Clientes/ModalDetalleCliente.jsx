/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";

function formatearFecha(valor) {
  if (!valor) return "—";
  const texto = String(valor).slice(0, 10);
  const partes = texto.split("-");
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleDateString("es-MX");
}

function formatearMoneda(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `$${num.toFixed(2)}`;
}

export default function ModalDetalleCliente({
  abierto,
  cliente,
  pestanaInicial = "datos",
  servicios = [],
  cargandoServicios = false,
  puedeVerServicios = false,
  puedeCrearServicios = false,
  puedeEditarServicios = false,
  puedeEditarCliente = false,
  onClose,
  onSeleccionarPestanaServicios,
  onAgregarServicio,
  onEditarCliente,
  onEditarCredenciales,
  onEditarTecnicos,
  onCambiarPaquete,
  onCopiarTexto,
}) {
  const [pestana, setPestana] = useState(pestanaInicial);
  const [clavesVisibles, setClavesVisibles] = useState({});

  useEffect(() => {
    if (abierto) {
      setPestana(pestanaInicial);
    }
  }, [abierto, pestanaInicial, cliente?.id]);

  if (!abierto || !cliente) return null;

  const toggleClave = (servicioId) => {
    setClavesVisibles((prev) => ({
      ...prev,
      [servicioId]: !prev[servicioId],
    }));
  };

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div className="saga-modal saga-modal-lg clientes-modal">
        <div className="saga-modal-header">
          <div>
            <h2>
              {cliente.nombres} {cliente.apellido_paterno || ""}{" "}
              {cliente.apellido_materno || ""}
            </h2>
            <p>{cliente.folio}</p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            onClick={() => onClose?.()}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="saga-modal-body">
          <div className="cliente-pestanas" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={pestana === "datos"}
              className={`cliente-pestana-btn ${pestana === "datos" ? "activa" : ""}`}
              onClick={() => setPestana("datos")}
            >
              <i className="fas fa-id-card"></i> Datos del cliente
            </button>

            {puedeVerServicios && (
              <button
                type="button"
                role="tab"
                aria-selected={pestana === "servicios"}
                className={`cliente-pestana-btn ${pestana === "servicios" ? "activa" : ""}`}
                onClick={async () => {
                  setPestana("servicios");
                  if (typeof onSeleccionarPestanaServicios === "function") {
                    await onSeleccionarPestanaServicios(cliente.id);
                  }
                }}
              >
                <i className="fas fa-network-wired"></i> Servicios ({servicios.length})
              </button>
            )}
          </div>

          {pestana === "datos" && (
            <div className="cliente-detalle-grid">
              <div>
                <span>Tipo</span>
                <strong>
                  {cliente.tipo_persona === "MORAL" ? "Persona moral" : "Persona física"}
                </strong>
              </div>
              <div>
                <span>Estado</span>
                <strong>{cliente.estado || cliente.estado_cliente || "—"}</strong>
              </div>
              <div>
                <span>Fecha de alta</span>
                <strong>{formatearFecha(cliente.fecha_alta)}</strong>
              </div>
              <div>
                <span>Teléfono</span>
                <strong>{cliente.telefono || "—"}</strong>
              </div>
              <div>
                <span>WhatsApp</span>
                <strong>{cliente.whatsapp || "—"}</strong>
              </div>
              <div>
                <span>Correo</span>
                <strong>{cliente.correo || "—"}</strong>
              </div>
              <div className="clientes-span-2">
                <span>Domicilio</span>
                <strong>
                  {[
                    cliente.calle,
                    cliente.numero_exterior && `#${cliente.numero_exterior}`,
                    cliente.numero_interior && `Int. ${cliente.numero_interior}`,
                    cliente.colonia,
                    cliente.codigo_postal && `CP ${cliente.codigo_postal}`,
                    cliente.municipio,
                    cliente.estado_geografico,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </strong>
              </div>
              <div className="clientes-span-2">
                <span>Referencias</span>
                <strong>{cliente.referencias || "—"}</strong>
              </div>
              <div className="clientes-span-2">
                <span>Observaciones</span>
                <strong>{cliente.observaciones || "—"}</strong>
              </div>
            </div>
          )}

          {pestana === "servicios" && puedeVerServicios && (
            <section className="cliente-servicios-seccion">
              <div className="cliente-servicios-header">
                <div>
                  <h3>Servicios contratados</h3>
                  <p>
                    {servicios.length} servicio(s) · Consulta y edita plan, red y
                    credenciales sin entrar a MikroTik/Xtream
                  </p>
                </div>
                {puedeCrearServicios && (
                  <button
                    type="button"
                    className="saga-btn saga-btn-primary"
                    onClick={() => onAgregarServicio?.(cliente)}
                  >
                    <i className="fas fa-plus"></i> Agregar servicio
                  </button>
                )}
              </div>

              {cargandoServicios ? (
                <div className="cliente-servicios-vacio">
                  <i className="fas fa-spinner fa-spin"></i>
                  <p>Cargando servicios...</p>
                </div>
              ) : (
                <div className="cliente-servicios-lista">
                  {servicios.length ? (
                    servicios.map((s) => {
                      const paqueteEtiqueta =
                        s.tipo_codigo === "INTERNET"
                          ? s.plan_nombre || "Sin plan"
                          : s.paquete_tv_nombre || "Sin paquete";
                      const precioEfectivo =
                        formatearMoneda(s.precio_personalizado) ||
                        formatearMoneda(
                          s.tipo_codigo === "INTERNET"
                            ? s.plan_precio
                            : s.paquete_tv_precio
                        );
                      const claveVisible = Boolean(clavesVisibles[s.id]);

                      return (
                        <article className="cliente-servicio-card" key={s.id}>
                          <div className="cliente-servicio-icono">
                            <i
                              className={
                                s.tipo_codigo === "INTERNET" ? "fas fa-wifi" : "fas fa-tv"
                              }
                            ></i>
                          </div>
                          <div className="cliente-servicio-info">
                            <div className="cliente-servicio-titulo">
                              <strong>{s.nombre_servicio || s.tipo_nombre}</strong>
                              <span
                                className={`servicio-estado servicio-${String(
                                  s.estado_codigo || ""
                                ).toLowerCase()}`}
                              >
                                {s.estado_nombre}
                              </span>
                            </div>
                            <span>
                              {s.folio} · {s.zona_nombre}
                              {s.dia_corte ? ` · Corte día ${s.dia_corte}` : ""}
                            </span>
                            <small>
                              {paqueteEtiqueta}
                              {precioEfectivo ? ` · ${precioEfectivo}/mes` : ""}
                              {s.router_nombre
                                ? ` · Router: ${s.router_nombre} (${s.router_estado || "—"})`
                                : ""}
                              {s.nodo_nombre ? ` · Nodo: ${s.nodo_nombre}` : ""}
                              {s.nap_codigo ? ` · NAP: ${s.nap_codigo}` : ""}
                            </small>

                            {s.tipo_codigo === "INTERNET" ? (
                              <div className="cliente-servicio-credenciales">
                                <span>
                                  PPPoE:{" "}
                                  <strong>
                                    {s.pppoe?.username_pppoe || "Sin configurar"}
                                  </strong>
                                  {s.pppoe?.password ? (
                                    <>
                                      {" · "}Clave:{" "}
                                      <code>
                                        {claveVisible ? s.pppoe.password : "••••••••"}
                                      </code>
                                      <button
                                        type="button"
                                        className="saga-btn saga-btn-secondary"
                                        onClick={() => toggleClave(s.id)}
                                        title={
                                          claveVisible ? "Ocultar clave" : "Mostrar clave"
                                        }
                                      >
                                        <i
                                          className={`fas ${
                                            claveVisible ? "fa-eye-slash" : "fa-eye"
                                          }`}
                                        ></i>
                                      </button>
                                      <button
                                        type="button"
                                        className="saga-btn saga-btn-secondary"
                                        onClick={() =>
                                          onCopiarTexto?.(
                                            s.pppoe.password,
                                            "Contraseña PPPoE"
                                          )
                                        }
                                        title="Copiar contraseña"
                                      >
                                        <i className="fas fa-copy"></i>
                                      </button>
                                    </>
                                  ) : null}
                                </span>
                                <small>
                                  IP: {s.pppoe?.ip_remota || s.ip_asignada || "—"} · MAC:{" "}
                                  {s.mac_cliente || "—"} · Sync:{" "}
                                  {s.pppoe?.estado_sincronizacion || "PENDIENTE"} · Real:{" "}
                                  {s.pppoe?.estado_real || "DESCONOCIDA"}
                                </small>
                              </div>
                            ) : (
                              <div className="cliente-servicio-credenciales">
                                <span>
                                  Xtream:{" "}
                                  <strong>
                                    {s.xtream?.username || "Sin configurar"}
                                  </strong>
                                  {s.xtream?.password ? (
                                    <>
                                      {" · "}Clave:{" "}
                                      <code>
                                        {claveVisible ? s.xtream.password : "••••••••"}
                                      </code>
                                      <button
                                        type="button"
                                        className="saga-btn saga-btn-secondary"
                                        onClick={() => toggleClave(s.id)}
                                        title={
                                          claveVisible ? "Ocultar clave" : "Mostrar clave"
                                        }
                                      >
                                        <i
                                          className={`fas ${
                                            claveVisible ? "fa-eye-slash" : "fa-eye"
                                          }`}
                                        ></i>
                                      </button>
                                      <button
                                        type="button"
                                        className="saga-btn saga-btn-secondary"
                                        onClick={() =>
                                          onCopiarTexto?.(
                                            s.xtream.password,
                                            "Contraseña Xtream"
                                          )
                                        }
                                        title="Copiar contraseña"
                                      >
                                        <i className="fas fa-copy"></i>
                                      </button>
                                    </>
                                  ) : null}
                                </span>
                                <small>
                                  Medio: {s.medio_conexion || "—"} · Puerto:{" "}
                                  {s.puerto_cliente || "—"} · Estado:{" "}
                                  {s.xtream?.estado || "DESCONOCIDA"}
                                </small>
                              </div>
                            )}

                            {s.ultimo_log_mensaje && (
                              <small className="cliente-servicio-log">
                                [{s.ultimo_log_sistema} · {s.ultimo_log_resultado}]{" "}
                                {s.ultimo_log_mensaje}
                              </small>
                            )}
                          </div>

                          {puedeEditarServicios && (
                            <div className="cliente-servicio-acciones">
                              <button
                                type="button"
                                className="saga-btn saga-btn-secondary"
                                onClick={() => onEditarCredenciales?.(s)}
                              >
                                <i className="fas fa-key"></i> Credenciales
                              </button>
                              <button
                                type="button"
                                className="saga-btn saga-btn-secondary"
                                onClick={() => onEditarTecnicos?.(s)}
                              >
                                <i className="fas fa-sliders"></i> Datos técnicos
                              </button>
                              <button
                                type="button"
                                className="saga-btn saga-btn-secondary"
                                onClick={() => onCambiarPaquete?.(s)}
                              >
                                <i className="fas fa-exchange-alt"></i> Cambiar paquete
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  ) : (
                    <div className="cliente-servicios-vacio">
                      <i className="fas fa-layer-group"></i>
                      <p>Este cliente todavía no tiene servicios.</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        <div className="saga-modal-footer">
          <button
            type="button"
            className="saga-btn saga-btn-secondary"
            onClick={() => onClose?.()}
          >
            Cerrar
          </button>
          {puedeCrearServicios && (
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={() => onAgregarServicio?.(cliente)}
            >
              <i className="fas fa-plus"></i> Agregar servicio
            </button>
          )}
          {puedeEditarCliente && (
            <button
              type="button"
              className="saga-btn saga-btn-primary"
              onClick={() => {
                onClose?.();
                onEditarCliente?.(cliente.id);
              }}
            >
              <i className="fas fa-pen"></i> Editar cliente
            </button>
          )}
        </div>
      </div>
    </div>
  );
}