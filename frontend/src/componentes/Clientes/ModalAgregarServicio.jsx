export default function ModalAgregarServicio({
  abierto,
  cliente,
  servicioForm,
  setServicioForm,
  catalogosServicio,
  guardando = false,
  errorModal = "",
  onClose,
  onSubmit,
}) {
  if (!abierto || !cliente) return null;

  return (
    <div className="saga-modal-overlay clientes-modal-overlay">
      <div className="saga-modal saga-modal-lg clientes-modal servicio-modal">
        <div className="saga-modal-header">
          <div>
            <h2>Agregar servicio</h2>
            <p>
              {cliente.folio} · {cliente.nombres}
            </p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            disabled={guardando}
            onClick={onClose}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <form className="servicio-modal-form" onSubmit={onSubmit}>
          <div className="saga-modal-body clientes-form servicio-modal-body">
            {errorModal && (
              <div className="clientes-error">
                <i className="fas fa-circle-exclamation"></i>
                {errorModal}
              </div>
            )}

            <div className="servicio-aviso">
              <i className="fas fa-circle-info"></i>
              <div>
                <strong>
                  {servicioForm.modo_registro === "EXISTENTE"
                    ? "Servicio actual de producción"
                    : "Alta comercial"}
                </strong>
                <span>
                  {servicioForm.modo_registro === "EXISTENTE"
                    ? "Se guardará En migración. Después podrás registrar sus datos técnicos y credenciales PPPoE/Xtream sin entrar a MikroTik o Xtream."
                    : "El servicio quedará Pendiente de instalación. Podrás completar sus datos técnicos y credenciales aquí mismo."}
                </span>
              </div>
            </div>

            <div className="clientes-form-grid">
              <div className="saga-form-group clientes-span-2 servicio-modo">
                <span>¿Qué vas a registrar? *</span>
                <div className="servicio-modo-opciones">
                  <button
                    type="button"
                    className={`servicio-modo-btn ${
                      servicioForm.modo_registro === "NUEVO" ? "activo" : ""
                    }`}
                    onClick={() =>
                      setServicioForm({ ...servicioForm, modo_registro: "NUEVO" })
                    }
                  >
                    <i className="fas fa-screwdriver-wrench"></i>
                    <span>
                      <strong>Servicio nuevo</strong>
                      <small>Requiere instalación</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`servicio-modo-btn ${
                      servicioForm.modo_registro === "EXISTENTE" ? "activo" : ""
                    }`}
                    onClick={() =>
                      setServicioForm({
                        ...servicioForm,
                        modo_registro: "EXISTENTE",
                      })
                    }
                  >
                    <i className="fas fa-tower-broadcast"></i>
                    <span>
                      <strong>Servicio existente</strong>
                      <small>Ya opera en producción</small>
                    </span>
                  </button>
                </div>
              </div>

              <label className="saga-form-group">
                <span>Tipo de servicio *</span>
                <select
                  className="saga-select"
                  value={servicioForm.tipo_servicio_codigo}
                  onChange={(e) =>
                    setServicioForm({
                      ...servicioForm,
                      tipo_servicio_codigo: e.target.value,
                    })
                  }
                  required
                >
                  {catalogosServicio.tipos.map((x) => (
                    <option key={x.id} value={x.codigo}>
                      {x.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="saga-form-group">
                <span>Zona *</span>
                <select
                  className="saga-select"
                  value={servicioForm.zona_id}
                  onChange={(e) =>
                    setServicioForm({ ...servicioForm, zona_id: e.target.value })
                  }
                  required
                >
                  {catalogosServicio.zonas.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nombre}
                    </option>
                  ))}
                </select>
              </label>

              {servicioForm.tipo_servicio_codigo === "INTERNET" ? (
                <label className="saga-form-group clientes-span-2">
                  <span>Plan de Internet *</span>
                  <select
                    className="saga-select"
                    value={servicioForm.plan_internet_id}
                    onChange={(e) =>
                      setServicioForm({
                        ...servicioForm,
                        plan_internet_id: e.target.value,
                      })
                    }
                    required
                  >
                    {catalogosServicio.planes.length === 0 && (
                      <option value="">No hay planes disponibles</option>
                    )}
                    {catalogosServicio.planes.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nombre} · {x.velocidad_bajada_mbps}/
                        {x.velocidad_subida_mbps} Mbps · $
                        {Number(x.precio).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="saga-form-group clientes-span-2">
                  <span>Paquete de televisión *</span>
                  <select
                    className="saga-select"
                    value={servicioForm.paquete_tv_id}
                    onChange={(e) =>
                      setServicioForm({
                        ...servicioForm,
                        paquete_tv_id: e.target.value,
                      })
                    }
                    required
                    disabled={catalogosServicio.paquetes_tv.length === 0}
                  >
                    {catalogosServicio.paquetes_tv.length === 0 && (
                      <option value="">No hay paquetes de TV registrados</option>
                    )}
                    {catalogosServicio.paquetes_tv.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nombre} · ${Number(x.precio).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="saga-form-group">
                <span>Fecha de alta *</span>
                <input
                  className="saga-input"
                  type="date"
                  value={servicioForm.fecha_alta}
                  onChange={(e) =>
                    setServicioForm({ ...servicioForm, fecha_alta: e.target.value })
                  }
                  required
                />
              </label>

              <label className="saga-form-group">
                <span>Día de corte *</span>
                <input
                  className="saga-input"
                  type="number"
                  min="1"
                  max="31"
                  value={servicioForm.dia_corte}
                  onChange={(e) =>
                    setServicioForm({ ...servicioForm, dia_corte: e.target.value })
                  }
                  placeholder="Ej. 10"
                  required
                />
              </label>

              <label className="saga-form-group clientes-span-2">
                <span>Nombre del servicio</span>
                <input
                  className="saga-input"
                  value={servicioForm.nombre_servicio}
                  onChange={(e) =>
                    setServicioForm({
                      ...servicioForm,
                      nombre_servicio: e.target.value,
                    })
                  }
                />
              </label>

              <div className="clientes-span-2 servicio-condiciones-toggle">
                <label>
                  <input
                    type="checkbox"
                    checked={servicioForm.condiciones_especiales}
                    onChange={(e) =>
                      setServicioForm({
                        ...servicioForm,
                        condiciones_especiales: e.target.checked,
                      })
                    }
                  />
                  <span>
                    <strong>Condiciones especiales</strong>
                    <small>Acuerdo distinto al estándar</small>
                  </span>
                </label>
              </div>

              {servicioForm.condiciones_especiales && (
                <>
                  <label className="saga-form-group">
                    <span>Precio personalizado</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={servicioForm.precio_personalizado}
                      onChange={(e) =>
                        setServicioForm({
                          ...servicioForm,
                          precio_personalizado: e.target.value,
                        })
                      }
                    />
                  </label>

                  <label className="saga-form-group">
                    <span>Días de gracia</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="0"
                      value={servicioForm.dias_gracia}
                      onChange={(e) =>
                        setServicioForm({
                          ...servicioForm,
                          dias_gracia: e.target.value,
                        })
                      }
                    />
                  </label>

                  <div className="servicio-switches clientes-span-2">
                    <label>
                      <input
                        type="checkbox"
                        checked={servicioForm.suspension_automatica}
                        onChange={(e) =>
                          setServicioForm({
                            ...servicioForm,
                            suspension_automatica: e.target.checked,
                          })
                        }
                      />
                      Suspensión automática
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={servicioForm.reactivacion_automatica}
                        onChange={(e) =>
                          setServicioForm({
                            ...servicioForm,
                            reactivacion_automatica: e.target.checked,
                          })
                        }
                      />
                      Reactivación automática
                    </label>
                  </div>
                </>
              )}

              <label className="saga-form-group clientes-span-2">
                <span>Observaciones</span>
                <textarea
                  className="saga-textarea"
                  rows="2"
                  value={servicioForm.observaciones}
                  onChange={(e) =>
                    setServicioForm({
                      ...servicioForm,
                      observaciones: e.target.value,
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="saga-modal-footer servicio-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={onClose}
              disabled={guardando}
            >
              Finalizar sin agregar
            </button>
            <button
              type="submit"
              name="accion"
              value="otro"
              className="saga-btn saga-btn-secondary servicio-btn-otro"
              disabled={guardando}
            >
              <i className="fas fa-plus"></i> Guardar y agregar otro
            </button>
            <button
              type="submit"
              name="accion"
              value="finalizar"
              className="saga-btn saga-btn-primary"
              disabled={guardando}
            >
              {guardando ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>Guardando...
                </>
              ) : (
                <>
                  <i className="fas fa-check"></i>Guardar y finalizar
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}