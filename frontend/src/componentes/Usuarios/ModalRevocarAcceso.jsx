import { useEffect, useState } from "react";

export default function ModalRevocarAcceso({
  abierto,
  usuario = null,
  acceso = null,
  revocando = false,
  error = "",
  onCerrar,
  onConfirmar,
}) {
  const [motivo, setMotivo] = useState("");
  const [errorLocal, setErrorLocal] = useState("");

  useEffect(() => {
    if (!abierto) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMotivo("");
    setErrorLocal("");
  }, [abierto, acceso?.id]);

  useEffect(() => {
    if (!abierto) return;
    const manejarTecla = (e) => {
      if (e.key === "Escape" && !revocando) {
        onCerrar?.();
      }
    };
    window.addEventListener("keydown", manejarTecla);
    return () => window.removeEventListener("keydown", manejarTecla);
  }, [abierto, revocando, onCerrar]);

  if (!abierto || !acceso || !usuario) return null;

  const mensajeError = errorLocal || error;

  const manejarConfirmar = () => {
    const limpio = motivo.trim();
    if (limpio.length < 3) {
      setErrorLocal("Debes indicar el motivo de la revocación");
      return;
    }
    setErrorLocal("");
    onConfirmar?.(limpio);
  };

  return (
    <div
      className="usuario-modal-overlay saga-modal-overlay modal-revocacion-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !revocando) {
          onCerrar?.();
        }
      }}
    >
      <div className="modal-revocar-acceso">
        <div className="modal-revocar-icono">!</div>
        <h2>Revocar acceso especial</h2>

        <p>
          Se revocará el permiso{" "}
          <strong>{acceso.descripcion || acceso.codigo}</strong> del usuario{" "}
          <strong>{usuario.username}</strong>.
        </p>

        <div className="modal-revocar-codigo">{acceso.codigo}</div>

        <div className="usuario-form-group saga-form-group">
          <label htmlFor="motivo_revocacion">Motivo de la revocación</label>
          <textarea
            id="motivo_revocacion"
            rows="3"
            maxLength="255"
            placeholder="Indica por qué se revoca este acceso..."
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              if (errorLocal) setErrorLocal("");
            }}
            disabled={revocando}
          />
          <small>{motivo.length}/255</small>
        </div>

        {mensajeError && (
          <div className="usuario-form-error saga-form-error">
            {mensajeError}
          </div>
        )}

        <div className="modal-revocar-acciones">
          <button
            type="button"
            className="btn-cancelar saga-btn saga-btn-secondary"
            onClick={() => !revocando && onCerrar?.()}
            disabled={revocando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-confirmar-revocacion saga-btn saga-btn-danger"
            onClick={manejarConfirmar}
            disabled={revocando || motivo.trim().length < 3}
          >
            {revocando ? "Revocando..." : "Revocar acceso"}
          </button>
        </div>
      </div>
    </div>
  );
}