import { useEffect, useState } from "react";

export default function ModalPasswordUsuario({
  abierto,
  usuario = null,
  guardando = false,
  error = "",
  onCerrar,
  onConfirmar,
}) {
  const [formPassword, setFormPassword] = useState({
    password: "",
    confirmarPassword: "",
  });
  const [mostrarNuevaPassword, setMostrarNuevaPassword] = useState(false);
  const [mostrarConfirmarPassword, setMostrarConfirmarPassword] = useState(false);
  const [errorLocal, setErrorLocal] = useState("");

  useEffect(() => {
    if (!abierto) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormPassword({ password: "", confirmarPassword: "" });
    setMostrarNuevaPassword(false);
    setMostrarConfirmarPassword(false);
    setErrorLocal("");
  }, [abierto, usuario]);

  if (!abierto || !usuario) return null;

  const handleCerrar = () => {
    if (guardando) return;
    onCerrar?.();
  };

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setErrorLocal("");
    setFormPassword((actual) => ({ ...actual, [name]: value }));
  };

  const manejarSubmit = (e) => {
    e.preventDefault();
    if (guardando) return;

    if (formPassword.password.length < 8) {
      setErrorLocal("La contraseña debe tener al menos 8 caracteres");
      return;
    }

    if (formPassword.password !== formPassword.confirmarPassword) {
      setErrorLocal("Las contraseñas no coinciden");
      return;
    }

    onConfirmar?.(formPassword.password);
  };

  const mensajeError = errorLocal || error;
  const formularioInvalido =
    guardando ||
    formPassword.password.length < 8 ||
    formPassword.confirmarPassword.length < 8;

  return (
    <div
      className="usuario-modal-overlay saga-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          handleCerrar();
        }
      }}
    >
      <div className="usuario-modal" role="dialog" aria-modal="true">
        <div className="usuario-modal-header">
          <div>
            <h2>Restablecer contraseña</h2>
            <p>
              Nueva contraseña para <strong>{usuario.username}</strong>.
            </p>
          </div>
          <button
            type="button"
            className="usuario-modal-cerrar saga-btn-close"
            onClick={handleCerrar}
            disabled={guardando}
          >
            ×
          </button>
        </div>

        <form className="usuario-form" onSubmit={manejarSubmit} noValidate>
          <div className="usuario-form-group saga-form-group">
            <label htmlFor="nueva_password">Nueva contraseña</label>
            <div className="usuario-password">
              <input
                id="nueva_password"
                name="password"
                type={mostrarNuevaPassword ? "text" : "password"}
                value={formPassword.password}
                onChange={manejarCambio}
                disabled={guardando}
                minLength={8}
                required
              />
              <button
                type="button"
                onClick={() => setMostrarNuevaPassword((prev) => !prev)}
                disabled={guardando}
              >
                {mostrarNuevaPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
          </div>

          <div className="usuario-form-group saga-form-group">
            <label htmlFor="confirmar_password">Confirmar contraseña</label>
            <div className="usuario-password">
              <input
                id="confirmar_password"
                name="confirmarPassword"
                type={mostrarConfirmarPassword ? "text" : "password"}
                value={formPassword.confirmarPassword}
                onChange={manejarCambio}
                disabled={guardando}
                minLength={8}
                required
              />
              <button
                type="button"
                onClick={() => setMostrarConfirmarPassword((prev) => !prev)}
                disabled={guardando}
              >
                {mostrarConfirmarPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
          </div>

          {mensajeError && (
            <div className="usuario-form-error saga-form-error">
              {mensajeError}
            </div>
          )}

          <div className="usuario-modal-actions">
            <button
              type="button"
              className="btn-cancelar saga-btn saga-btn-secondary"
              onClick={handleCerrar}
              disabled={guardando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-crear saga-btn saga-btn-primary"
              disabled={formularioInvalido}
            >
              {guardando ? "Restableciendo..." : "Restablecer contraseña"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}