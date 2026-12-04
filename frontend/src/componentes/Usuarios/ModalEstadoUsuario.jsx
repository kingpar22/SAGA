export default function ModalEstadoUsuario({
  abierto,
  usuario = null,
  cambiando = false,
  error = "",
  onCerrar,
  onConfirmar,
}) {
  if (!abierto || !usuario) return null;

  const esActivo = usuario.estado === "ACTIVO";

  const handleCerrar = () => {
    if (cambiando) return;
    onCerrar?.();
  };

  return (
    <div
      className="usuario-modal-overlay saga-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          handleCerrar();
        }
      }}
    >
      <div className="modal-estado" role="dialog" aria-modal="true">
        <div
          className={
            esActivo
              ? "modal-estado-icono desactivar"
              : "modal-estado-icono activar"
          }
        >
          {esActivo ? "!" : "✓"}
        </div>

        <h2>{esActivo ? "Desactivar usuario" : "Activar usuario"}</h2>

        <p>
          ¿Estás seguro de que deseas{" "}
          {esActivo ? "desactivar" : "activar"} al usuario{" "}
          <strong>{usuario.username}</strong>?
        </p>

        {esActivo ? (
          <div className="modal-estado-advertencia">
            El usuario no podrá iniciar sesión mientras permanezca inactivo.
          </div>
        ) : (
          <div className="modal-estado-informacion">
            El usuario podrá volver a iniciar sesión en el sistema.
          </div>
        )}

        {error && <div className="modal-estado-error">{error}</div>}

        <div className="modal-estado-acciones">
          <button
            type="button"
            className="btn-cancelar-estado saga-btn saga-btn-secondary"
            onClick={handleCerrar}
            disabled={cambiando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={esActivo ? "btn-desactivar" : "btn-activar"}
            onClick={() => onConfirmar?.()}
            disabled={cambiando}
          >
            {cambiando
              ? "Procesando..."
              : esActivo
                ? "Desactivar cuenta"
                : "Activar cuenta"}
          </button>
        </div>
      </div>
    </div>
  );
}