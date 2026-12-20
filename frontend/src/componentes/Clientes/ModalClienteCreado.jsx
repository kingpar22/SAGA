export default function ModalClienteCreado({
  abierto,
  cliente,
  puedeCrearServicios = false,
  onClose,
  onAgregarServicio,
}) {
  if (!abierto || !cliente) return null;

  const nombreCompleto = [
    cliente.nombres,
    cliente.apellido_paterno,
    cliente.apellido_materno,
  ]
    .filter(Boolean)
    .join(" ") || cliente.nombre || cliente.folio;

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div className="saga-modal clientes-modal clientes-modal-exito">
        <div className="saga-modal-header">
          <div>
            <h2>Cliente creado</h2>
            <p>{cliente.folio}</p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            aria-label="Cerrar"
            onClick={() => onClose?.()}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <div className="saga-modal-body cliente-creado-body">
          <div className="cliente-creado-icono">
            <i className="fas fa-check"></i>
          </div>
          <h3>{nombreCompleto}</h3>
          <p>
            El cliente ya está registrado. Puedes cerrar o agregar ahora su
            servicio.
          </p>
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
              className="saga-btn saga-btn-primary"
              onClick={() => onAgregarServicio?.(cliente)}
            >
              <i className="fas fa-plus"></i> Agregar servicio
            </button>
          )}
        </div>
      </div>
    </div>
  );
}