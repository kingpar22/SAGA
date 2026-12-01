function fechaHoyMasMeses(meses = 6) {
  const f = new Date();
  f.setMonth(f.getMonth() + meses);
  return f.toISOString().slice(0, 10);
}

function formatoMoneda(valor) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(Number(valor || 0));
}

export default function ModalPromesa({
  abierto,
  onCerrar,
  servicios = [],
  cargosExigibles = [],
  formPromesa,
  setFormPromesa,
  porcentajeAbono,
  onAplicarPorcentaje,
  errorModal,
  procesando,
  onSubmit,
}) {
  if (!abierto) return null;

  const hoyISO = new Date().toISOString().slice(0, 10);
  const maxISO = fechaHoyMasMeses(6);

  return (
    <div className="saga-modal-overlay">
      <div className="saga-modal saga-modal-md">
        <div className="saga-modal-header">
          <div>
            <h3 className="saga-modal-title">Registrar Promesa de Pago</h3>
            <p className="saga-modal-subtitle">Plazo máximo permitido: 6 meses</p>
          </div>
          <button type="button" className="saga-btn-close" onClick={onCerrar}>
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

            <div className="saga-form-row">
              <div className="saga-form-group">
                <label>Servicio asociado</label>
                <select
                  className="saga-select"
                  value={formPromesa.servicio_id}
                  onChange={(e) =>
                    setFormPromesa({ ...formPromesa, servicio_id: e.target.value })
                  }
                  required
                >
                  <option value="">Selecciona servicio...</option>
                  {servicios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.folio} — {s.plan_nombre || s.nombre_servicio || "Servicio"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="saga-form-group">
                <label>Cargo (opcional)</label>
                <select
                  className="saga-select"
                  value={formPromesa.cargo_id}
                  onChange={(e) => {
                    const cargoId = e.target.value;
                    const cargoObj = cargosExigibles.find(
                      (c) => String(c.id) === String(cargoId)
                    );
                    setFormPromesa({
                      ...formPromesa,
                      cargo_id: cargoId,
                      monto_comprometido: cargoObj
                        ? Number(cargoObj.saldo_pendiente).toFixed(2)
                        : formPromesa.monto_comprometido,
                    });
                  }}
                >
                  <option value="">General del servicio</option>
                  {cargosExigibles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.folio} ({formatoMoneda(c.saldo_pendiente)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="saga-form-row">
              <div className="saga-form-group">
                <label>Fecha límite de pago</label>
                <input
                  type="date"
                  className="saga-input"
                  min={hoyISO}
                  max={maxISO}
                  value={formPromesa.fecha_limite}
                  onChange={(e) =>
                    setFormPromesa({ ...formPromesa, fecha_limite: e.target.value })
                  }
                  required
                />
              </div>

              <div className="saga-form-group">
                <label>Monto comprometido</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  className="saga-input"
                  value={formPromesa.monto_comprometido}
                  onChange={(e) =>
                    setFormPromesa({
                      ...formPromesa,
                      monto_comprometido: e.target.value,
                    })
                  }
                  required
                />
              </div>
            </div>

            <div className="saga-form-group">
              <label>Abono inicial rápido</label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                {[0, 20, 30, 40, 50].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`saga-btn ${
                      porcentajeAbono === pct
                        ? "saga-btn-primary"
                        : "saga-btn-secondary"
                    }`}
                    style={{ minHeight: 30, padding: "2px 10px" }}
                    onClick={() => onAplicarPorcentaje(pct)}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                className="saga-input"
                value={formPromesa.abono_inicial}
                onChange={(e) =>
                  setFormPromesa({ ...formPromesa, abono_inicial: e.target.value })
                }
              />
            </div>

            <div className="saga-form-group" style={{ marginBottom: 0 }}>
              <label>Motivo / Acuerdo</label>
              <textarea
                className="saga-textarea"
                value={formPromesa.motivo}
                onChange={(e) =>
                  setFormPromesa({ ...formPromesa, motivo: e.target.value })
                }
                placeholder="Ej. Cliente solicita prórroga por quincena"
                required
              />
            </div>
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={onCerrar}
              disabled={procesando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-primary"
              disabled={procesando}
            >
              {procesando ? "Guardando..." : "Guardar Promesa"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
