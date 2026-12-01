import { formatoFechaLegible, formatoMoneda } from "../../utils/finanzasHelpers.js";

export default function ModalCobro({
  abierto,
  onCerrar,
  nombreCliente,
  coloniaVerificada,
  telefonoVerificado,
  errorModalCobro,
  cargosExigibles = [],
  cargosSeleccionados,
  onToggleCargo,
  onActualizarMontoCargo,
  totalSeleccionadoCobro,
  detallesPago = [],
  metodosPago = [],
  onIgualarMonto,
  onAgregarFilaMetodo,
  onActualizarDetalleMetodo,
  onEliminarDetalleMetodo,
  diferenciaCobro,
  totalMetodosCobro,
  observacionesPago,
  onChangeObservaciones,
  onReiniciar,
  procesandoPago,
  onConfirmar,
}) {
  if (!abierto) return null;

  return (
    <div className="saga-modal-overlay">
      <div className="saga-modal saga-modal-lg">
        <div className="saga-modal-header">
          <div>
            <h3 className="saga-modal-title">Registrar Cobro</h3>
            <p className="saga-modal-subtitle">
              Cliente: {nombreCliente}
              {coloniaVerificada ? ` • ${coloniaVerificada}` : ""}
              {telefonoVerificado ? ` • Tel: ${telefonoVerificado}` : ""}
            </p>
          </div>
          <button type="button" className="saga-btn-close" onClick={onCerrar}>
            ×
          </button>
        </div>

        <form onSubmit={onConfirmar}>
          <div className="saga-modal-body">
            {errorModalCobro && (
              <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                <strong>Atención:</strong> {errorModalCobro}
              </div>
            )}

            <div className="saga-modal-section">
              <h4 className="saga-modal-section-title">1. Cargos por cubrir</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {cargosExigibles.map((c) => {
                  const marcado = cargosSeleccionados[c.id] !== undefined;
                  return (
                    <div
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                        padding: "10px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--saga-border-light)",
                        background: marcado
                          ? "var(--saga-bg-subtle, #f8fafc)"
                          : "#fff",
                      }}
                    >
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          cursor: "pointer",
                          flex: 1,
                          minWidth: 0,
                          margin: 0,
                        }}
                      >
                        <input
                          type="checkbox"
                          className="saga-checkbox"
                          checked={marcado}
                          onChange={() => onToggleCargo(c)}
                        />
                        <span
                          style={{
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          <strong>{c.folio || `Cargo #${c.id}`}</strong> —{" "}
                          {c.concepto_nombre} (
                          {c.periodo || formatoFechaLegible(c.fecha_vencimiento)})
                        </span>
                      </label>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          flexShrink: 0,
                        }}
                      >
                        <span
                          className="saga-table-secondary"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          Saldo: {formatoMoneda(c.saldo_pendiente)}
                        </span>
                        {marcado && (
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={Number(c.saldo_pendiente)}
                            className="saga-input"
                            style={{ width: 110, height: 34 }}
                            value={cargosSeleccionados[c.id]}
                            onChange={(e) =>
                              onActualizarMontoCargo(c, e.target.value)
                            }
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                <span className="saga-table-secondary">
                  Para abonos parciales pactados (0%, 20%, 30%, 40%), usa
                  "Promesa / Abono Parcial".
                </span>
                <span>
                  Total cargos: {formatoMoneda(totalSeleccionadoCobro)}
                </span>
              </div>
            </div>

            <div className="saga-modal-section">
              <div className="finanzas-seccion-header">
                <h4 className="saga-modal-section-title" style={{ margin: 0 }}>
                  2. Forma(s) de pago recibida
                </h4>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary"
                    style={{ minHeight: 32, padding: "4px 10px" }}
                    onClick={onIgualarMonto}
                  >
                    Igualar monto
                  </button>
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary"
                    style={{ minHeight: 32, padding: "4px 10px" }}
                    onClick={onAgregarFilaMetodo}
                  >
                    + Agregar método
                  </button>
                </div>
              </div>

              {detallesPago.map((det, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      detallesPago.length > 1
                        ? "1.2fr 0.9fr 1.2fr auto"
                        : "1.2fr 0.9fr 1.3fr",
                    gap: 12,
                    alignItems: "end",
                    marginBottom: 10,
                  }}
                >
                  <div className="saga-form-group" style={{ marginBottom: 0 }}>
                    <label>Método de pago</label>
                    <select
                      className="saga-select"
                      value={det.metodo_pago_id}
                      onChange={(e) =>
                        onActualizarDetalleMetodo(
                          idx,
                          "metodo_pago_id",
                          e.target.value
                        )
                      }
                      required
                    >
                      <option value="">Selecciona...</option>
                      {metodosPago.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="saga-form-group" style={{ marginBottom: 0 }}>
                    <label>Monto recibido</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="saga-input"
                      value={det.monto}
                      onChange={(e) =>
                        onActualizarDetalleMetodo(idx, "monto", e.target.value)
                      }
                      required
                    />
                  </div>

                  <div className="saga-form-group" style={{ marginBottom: 0 }}>
                    <label>Referencia / Folio</label>
                    <input
                      type="text"
                      className="saga-input"
                      placeholder="Opcional en efectivo"
                      value={det.referencia}
                      onChange={(e) =>
                        onActualizarDetalleMetodo(
                          idx,
                          "referencia",
                          e.target.value
                        )
                      }
                    />
                  </div>

                  {detallesPago.length > 1 && (
                    <button
                      type="button"
                      className="saga-btn-action saga-btn-state"
                      title="Retirar este método de pago"
                      onClick={() => onEliminarDetalleMetodo(idx)}
                    >
                      <i className="fas fa-trash" />
                    </button>
                  )}
                </div>
              ))}

              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 18,
                  fontSize: 14,
                  fontWeight: 800,
                }}
              >
                {diferenciaCobro > 0.009 && (
                  <span className="saga-text-success">
                    Cambio: {formatoMoneda(diferenciaCobro)}
                  </span>
                )}
                <span>Total recibido: {formatoMoneda(totalMetodosCobro)}</span>
              </div>
            </div>

            <div
              className="saga-form-group"
              style={{ marginTop: 14, marginBottom: 0 }}
            >
              <label>Observaciones del recibo (opcional)</label>
              <input
                type="text"
                className="saga-input"
                value={observacionesPago}
                onChange={(e) => onChangeObservaciones(e.target.value)}
                placeholder="Ej. Pago en ventanilla, liquidación de mensualidad"
              />
            </div>
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={onReiniciar}
            >
              Restablecer
            </button>
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={onCerrar}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-success"
              disabled={procesandoPago || totalMetodosCobro <= 0}
            >
              {procesandoPago ? "Registrando..." : "Confirmar Cobro"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}