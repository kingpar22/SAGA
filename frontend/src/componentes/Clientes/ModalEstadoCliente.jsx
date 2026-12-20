export default function ModalEstadoCliente({
  abierto,
  estadoPendiente,
  guardando = false,
  errorModal = "",
  onClose,
  onConfirmar,
}) {
  if (!abierto || !estadoPendiente) return null;

  const { cliente, nuevoEstado } = estadoPendiente;
  const estadoLower = String(nuevoEstado || "").toLowerCase();

  const titulo =
    nuevoEstado === "ACTIVO"
      ? "Activar cliente"
      : nuevoEstado === "INACTIVO"
        ? "Inactivar cliente"
        : "Dar de baja al cliente";

  const iconoClase =
    nuevoEstado === "ACTIVO"
      ? "fas fa-user-check"
      : nuevoEstado === "INACTIVO"
        ? "fas fa-user-clock"
        : "fas fa-user-slash";

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !guardando) {
          onClose?.();
        }
      }}
    >
      <div className={`saga-modal clientes-estado-modal estado-${estadoLower}`}>
        <div className="saga-modal-header">
          <div>
            <h2>{titulo}</h2>
            <p>{cliente.folio}</p>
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

        <div className="saga-modal-body clientes-estado-body">
          <div className="clientes-estado-icono">
            <i className={iconoClase}></i>
          </div>

          <h3>{cliente.nombre || cliente.folio}</h3>

          {nuevoEstado === "INACTIVO" && (
            <div className="clientes-estado-aviso">
              <strong>Automatización de servicios</strong>
              <p>
                El cliente pasará a <b>Inactivo</b> y todos sus servicios en{" "}
                <b>Activo</b> pasarán a <b>Suspendido</b>.
              </p>
            </div>
          )}

          {nuevoEstado === "BAJA" && (
            <div className="clientes-estado-aviso">
              <strong>Proceso de baja automático</strong>
              <p>
                El cliente pasará a <b>Baja</b>. Sus servicios no dados de baja
                pasarán a <b>En proceso de baja</b>.
              </p>
            </div>
          )}

          {nuevoEstado === "ACTIVO" && (
            <div className="clientes-estado-aviso">
              <strong>Reactivación del cliente</strong>
              <p>
                El cliente volverá a <b>Activo</b>. Sus servicios no se
                reactivarán automáticamente.
              </p>
            </div>
          )}

          {errorModal && (
            <div className="clientes-error">
              <i className="fas fa-circle-exclamation"></i>
              {errorModal}
            </div>
          )}
        </div>

        <div className="saga-modal-footer">
          <button
            type="button"
            className="saga-btn saga-btn-secondary"
            disabled={guardando}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={`saga-btn ${
              nuevoEstado === "ACTIVO" ? "saga-btn-success" : "saga-btn-danger"
            }`}
            disabled={guardando}
            onClick={onConfirmar}
          >
            {guardando ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>Procesando...
              </>
            ) : (
              "Confirmar"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}