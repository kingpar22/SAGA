export default function SagaConfirmModal({
  abierto,
  titulo = "Confirmar acción",
  mensaje,
  detalle,
  textoConfirmar = "Confirmar",
  textoCancelar = "Cancelar",
  variante = "danger",
  cargando = false,
  onConfirmar,
  onCancelar,
}) {
  if (!abierto) return null;

  return (
    <div className="saga-modal-overlay" role="dialog" aria-modal="true">
      <div className="saga-modal saga-modal-sm" style={{ maxWidth: 440 }}>
        <div className="saga-modal-header">
          <h3 className="saga-modal-title">{titulo}</h3>
          <button
            type="button"
            className="saga-btn-close"
            onClick={onCancelar}
            disabled={cargando}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="saga-modal-body" style={{ display: "grid", gap: 10 }}>
          <p style={{ margin: 0, fontSize: 14 }}>{mensaje}</p>
          {detalle && (
            <div className="saga-form-info" style={{ margin: 0 }}>
              {detalle}
            </div>
          )}
        </div>

        <div className="saga-modal-footer">
          <button
            type="button"
            className="saga-btn saga-btn-secondary"
            onClick={onCancelar}
            disabled={cargando}
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            className={`saga-btn ${
              variante === "primary" ? "saga-btn-primary" : "saga-btn-danger"
            }`}
            onClick={onConfirmar}
            disabled={cargando}
          >
            {cargando ? "Procesando..." : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
