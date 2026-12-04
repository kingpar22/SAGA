import { useEffect, useState } from "react";

export default function ModalFormUsuario({
  abierto,
  modo = "crear", // "crear" | "editar"
  usuario = null,
  roles = [],
  guardando = false,
  error = "",
  onCerrar,
  onGuardar,
}) {
  const esEdicion = modo === "editar";

  const [form, setForm] = useState({
    nombre_mostrar: "",
    username: "",
    email: "",
    rol_id: "",
    password: "",
    estado: "ACTIVO",
  });
  const [mostrarPassword, setMostrarPassword] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMostrarPassword(false);
    if (esEdicion && usuario) {
      setForm({
        nombre_mostrar: usuario.nombre_mostrar || "",
        username: usuario.username || "",
        email: usuario.email || "",
        rol_id: usuario.rol_id ? String(usuario.rol_id) : "",
        password: "",
        estado: usuario.estado || "ACTIVO",
      });
    } else {
      setForm({
        nombre_mostrar: "",
        username: "",
        email: "",
        rol_id: "",
        password: "",
        estado: "ACTIVO",
      });
    }
  }, [abierto, esEdicion, usuario]);

  if (!abierto) return null;

  const manejarCambio = (e) => {
    const { name, value } = e.target;
    setForm((actual) => ({ ...actual, [name]: value }));
  };

  const formularioInvalido =
    guardando ||
    !form.nombre_mostrar.trim() ||
    !form.username.trim() ||
    !form.rol_id ||
    (!esEdicion && form.password.length < 8);

  const manejarSubmit = (e) => {
    e.preventDefault();
    if (formularioInvalido) return;

    const payload = {
      nombre_mostrar: form.nombre_mostrar.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      rol_id: Number(form.rol_id),
      estado: form.estado,
    };

    if (!esEdicion) {
      payload.password = form.password;
    }

    onGuardar?.(payload);
  };

  const handleCerrar = () => {
    if (guardando) return;
    onCerrar?.();
  };

  const prefijoId = esEdicion ? "editar_" : "";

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
            <h2>{esEdicion ? "Editar usuario" : "Nuevo usuario"}</h2>
            <p>
              {esEdicion
                ? "Modifica la información de la cuenta."
                : "Crea una nueva cuenta de acceso al sistema."}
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
            <label htmlFor={`${prefijoId}nombre_mostrar`}>
              Nombre para mostrar
            </label>
            <input
              id={`${prefijoId}nombre_mostrar`}
              name="nombre_mostrar"
              type="text"
              value={form.nombre_mostrar}
              onChange={manejarCambio}
              disabled={guardando}
              required
            />
          </div>

          <div className="usuario-form-row saga-form-row">
            <div className="usuario-form-group saga-form-group">
              <label htmlFor={`${prefijoId}username`}>Usuario</label>
              <input
                id={`${prefijoId}username`}
                name="username"
                type="text"
                value={form.username}
                onChange={manejarCambio}
                disabled={guardando}
                autoComplete={esEdicion ? undefined : "off"}
                required
              />
            </div>

            <div className="usuario-form-group saga-form-group">
              <label htmlFor={`${prefijoId}email`}>Correo</label>
              <input
                id={`${prefijoId}email`}
                name="email"
                type="email"
                value={form.email}
                onChange={manejarCambio}
                disabled={guardando}
              />
            </div>
          </div>

          <div className="usuario-form-row saga-form-row">
            <div className="usuario-form-group saga-form-group">
              <label htmlFor={`${prefijoId}rol_id`}>Rol</label>
              <select
                id={`${prefijoId}rol_id`}
                name="rol_id"
                value={form.rol_id}
                onChange={manejarCambio}
                disabled={guardando}
                required
              >
                <option value="">Selecciona un rol</option>
                {roles.map((rol) => (
                  <option key={rol.id} value={rol.id}>
                    {rol.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="usuario-form-group saga-form-group">
              <label htmlFor={`${prefijoId}estado`}>Estado</label>
              <select
                id={`${prefijoId}estado`}
                name="estado"
                value={form.estado}
                onChange={manejarCambio}
                disabled={guardando}
              >
                <option value="ACTIVO">Activo</option>
                <option value="INACTIVO">Inactivo</option>
                <option value="BLOQUEADO">Bloqueado</option>
              </select>
            </div>
          </div>

          {!esEdicion && (
            <div className="usuario-form-group saga-form-group">
              <label htmlFor="password">Contraseña</label>
              <div className="usuario-password">
                <input
                  id="password"
                  name="password"
                  type={mostrarPassword ? "text" : "password"}
                  value={form.password}
                  onChange={manejarCambio}
                  disabled={guardando}
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword((prev) => !prev)}
                  disabled={guardando}
                >
                  {mostrarPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="usuario-form-error saga-form-error">{error}</div>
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
              {guardando
                ? "Guardando..."
                : esEdicion
                  ? "Guardar cambios"
                  : "Crear usuario"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}