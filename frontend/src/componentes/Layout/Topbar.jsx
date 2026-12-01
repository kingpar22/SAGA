/* eslint-disable no-unused-vars */
/* eslint-disable no-useless-assignment */
import { useEffect, useRef, useState } from "react";
import "./Topbar.css";
import LogoutConfirm from "./LogoutConfirm.jsx";
import { API_URL } from "../../servicios/api.js";
function Topbar({ abrirMenu, paginaActual, onLogout }) {
  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const perfilRef = useRef(null);
  const [modalPerfil, setModalPerfil] = useState(false);
  const [datosPerfil, setDatosPerfil] = useState(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(false);
  const [errorPerfil, setErrorPerfil] = useState("");
  // ==========================================
  // CAMBIAR CONTRASEÑA
  // ==========================================
  const [modalPassword, setModalPassword] = useState(false);
  const [formPassword, setFormPassword] = useState({
    actual: "",
    nueva: "",
    confirmar: "",
  });
  const [mostrarPassword, setMostrarPassword] = useState({
    actual: false,
    nueva: false,
    confirmar: false,
  });
  const [guardandoPassword, setGuardandoPassword] = useState(false);
  const [errorPassword, setErrorPassword] = useState("");
  const [exitoPassword, setExitoPassword] = useState("");
  const [notificacion, setNotificacion] = useState("");

  const paginas = {
    dashboard: { titulo: "Dashboard", subtitulo: "Panel de administración" },
    clientes: { titulo: "Clientes", subtitulo: "Gestión de clientes" },
    usuarios: { titulo: "Usuarios", subtitulo: "Administración de usuarios" },

    "roles-permisos": {
      titulo: "Roles y permisos",
      subtitulo: "Administración de accesos",
    },

    sesiones: {
      titulo: "Control de sesiones",
      subtitulo: "Dispositivos conectados y accesos",
    },
    plantillas: { titulo: "Plantillas", subtitulo: "Gestión de plantillas" },
    empleados: { titulo: "Empleados", subtitulo: "Gestión de empleados" },
    finanzas: { titulo: "Finanzas", subtitulo: "Gestión financiera" },
    inventario: { titulo: "Inventario", subtitulo: "Control de inventario" },
    planes: { titulo: "Planes", subtitulo: "Gestión de planes de internet" },

    "configuracion-empresa": {
      titulo: "Configuración del Sistema",
      subtitulo: "Empresa, facturación, cortes y operación global",
    },
  };
  const pagina = paginas[paginaActual] || paginas.dashboard;
  let usuario = {};
  try {
    usuario = JSON.parse(sessionStorage.getItem("saga_usuario")) || {};
  } catch {
    usuario = {};
  }
  const nombre =
    usuario.nombre_mostrar || usuario.nombre || usuario.username || "Usuario";
  const rol =
    Array.isArray(usuario.roles) && usuario.roles.length > 0
      ? usuario.roles.map((rol) => rol.nombre).join(", ")
      : "Usuario";
  const inicial = nombre.trim().charAt(0).toUpperCase() || "U";
  useEffect(() => {
    const cerrarAlHacerClickFuera = (event) => {
      if (perfilRef.current && !perfilRef.current.contains(event.target)) {
        setPerfilAbierto(false);
      }
    };
    document.addEventListener("mousedown", cerrarAlHacerClickFuera);
    return () =>
      document.removeEventListener("mousedown", cerrarAlHacerClickFuera);
  }, []);
  // ==========================================
  // ABRIR MODAL DE CONTRASEÑA
  // ==========================================
  const cambiarPassword = () => {
    setPerfilAbierto(false);
    setFormPassword({
      actual: "",
      nueva: "",
      confirmar: "",
    });
    setMostrarPassword({
      actual: false,
      nueva: false,
      confirmar: false,
    });
    setErrorPassword("");
    setExitoPassword("");
    setModalPassword(true);
  };
  // ==========================================
  // ACTUALIZAR CAMPOS
  // ==========================================
  const manejarCambioPassword = (e) => {
    const { name, value } = e.target;
    setFormPassword((anterior) => ({
      ...anterior,
      [name]: value,
    }));
    setErrorPassword("");
    setExitoPassword("");
  };
  // ==========================================
  // GUARDAR NUEVA CONTRASEÑA
  // ==========================================
  const guardarPassword = async (e) => {
    e.preventDefault();
    if (guardandoPassword) return;
    setErrorPassword("");
    setExitoPassword("");
    if (
      !formPassword.actual ||
      !formPassword.nueva ||
      !formPassword.confirmar
    ) {
      setErrorPassword("Completa todos los campos.");
      return;
    }
    if (formPassword.nueva.length < 8) {
      setErrorPassword("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (formPassword.nueva !== formPassword.confirmar) {
      setErrorPassword("Las nuevas contraseñas no coinciden.");
      return;
    }
    if (formPassword.actual === formPassword.nueva) {
      setErrorPassword("La nueva contraseña debe ser diferente a la actual.");
      return;
    }
    setGuardandoPassword(true);
    try {
      const token = sessionStorage.getItem("saga_token");
      const respuesta = await fetch(`${API_URL}/usuarios/perfil/password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          password_actual: formPassword.actual,
          password_nueva: formPassword.nueva,
        }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(datos.mensaje || "No se pudo cambiar la contraseña.");
      }
      // Limpiar formulario
      setFormPassword({
        actual: "",
        nueva: "",
        confirmar: "",
      });
      setMostrarPassword({
        actual: false,
        nueva: false,
        confirmar: false,
      });
      // Cerrar modal
      setModalPassword(false);
      // Mostrar confirmación fuera del modal
      setNotificacion(datos.mensaje || "Contraseña actualizada correctamente.");
      // Ocultar automáticamente después de 3 segundos
      setTimeout(() => {
        setNotificacion("");
      }, 3000);
    } catch (error) {
      console.error("Error al cambiar contraseña:", error);
      setErrorPassword(error.message || "No se pudo cambiar la contraseña.");
    } finally {
      setGuardandoPassword(false);
    }
  };
  const verPerfil = async () => {
    setPerfilAbierto(false);
    setModalPerfil(true);
    setCargandoPerfil(true);
    setErrorPerfil("");
    setDatosPerfil(null);
    try {
      const token = sessionStorage.getItem("saga_token");
      const respuesta = await fetch(`${API_URL}/usuarios/perfil`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        throw new Error(datos.mensaje || "No se pudo obtener el perfil");
      }
      setDatosPerfil(datos.usuario);
    } catch (error) {
      console.error("Error al obtener perfil:", error);
      setErrorPerfil(error.message || "No se pudo obtener el perfil");
    } finally {
      setCargandoPerfil(false);
    }
  };
  return (
    <>
      {notificacion && (
        <div className="saga-toast-success">
          <div className="saga-toast-icon">
            <i className="fas fa-check"></i>
          </div>
          <div className="saga-toast-content">
            <strong>Contraseña actualizada</strong>
            <span>{notificacion}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotificacion("")}
            aria-label="Cerrar notificación"
          >
            <i className="fas fa-xmark"></i>
          </button>
        </div>
      )}
      <header className="topbar">
        <button
          className="mobile-menu-button"
          onClick={abrirMenu}
          aria-label="Abrir menú"
        >
          <i className="fas fa-bars"></i>
        </button>
        <div className="topbar-title">
          <h1>{pagina.titulo}</h1>
          <p>{pagina.subtitulo}</p>
        </div>
        <div className="topbar-actions">
          <button className="notification-button" aria-label="Notificaciones">
            <i className="fas fa-bell"></i>
            <span className="notification-badge">3</span>
          </button>
          <div className="profile-container" ref={perfilRef}>
            <button
              className={`topbar-user ${perfilAbierto ? "open" : ""}`}
              onClick={() => setPerfilAbierto((actual) => !actual)}
              aria-expanded={perfilAbierto}
              aria-label="Abrir menú de perfil"
            >
              <div className="user-avatar">{inicial}</div>
              <div className="user-info">
                <strong>{nombre}</strong>
                <span>{rol}</span>
              </div>
              <i
                className={`fas fa-chevron-down user-arrow ${
                  perfilAbierto ? "rotated" : ""
                }`}
              ></i>
            </button>
            {perfilAbierto && (
              <div className="profile-menu">
                <div className="profile-menu-header">
                  <div className="profile-menu-avatar">{inicial}</div>
                  <div>
                    <strong>{nombre}</strong>
                    <span>{rol}</span>
                  </div>
                </div>
                <div className="profile-menu-divider"></div>
                <button className="profile-menu-item" onClick={verPerfil}>
                  <i className="fas fa-user"></i>
                  <span>Mi perfil</span>
                </button>
                <button className="profile-menu-item" onClick={cambiarPassword}>
                  <i className="fas fa-key"></i>
                  <span>Cambiar contraseña</span>
                </button>
                <div className="profile-menu-divider"></div>
                <button
                  className="profile-menu-item logout"
                  onClick={() => {
                    setPerfilAbierto(false);
                    setConfirmarSalida(true);
                  }}
                >
                  <i className="fas fa-right-from-bracket"></i>
                  <span>Cerrar sesión</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {modalPerfil && (
        <div className="perfil-modal-overlay">
          <div className="perfil-modal">
            <div className="perfil-modal-header">
              <div>
                <h2>Mi perfil</h2>
                <p>Información de tu cuenta</p>
              </div>
              <button
                type="button"
                className="perfil-modal-cerrar"
                onClick={() => setModalPerfil(false)}
              >
                <i className="fas fa-xmark"></i>
              </button>
            </div>
            <div className="perfil-modal-body">
              {cargandoPerfil && (
                <div className="perfil-modal-cargando">
                  <i className="fas fa-spinner fa-spin"></i>
                  <span>Cargando perfil...</span>
                </div>
              )}
              {errorPerfil && (
                <div className="perfil-modal-error">
                  <i className="fas fa-circle-exclamation"></i>
                  <span>{errorPerfil}</span>
                </div>
              )}
              {!cargandoPerfil && datosPerfil && (
                <>
                  <div className="perfil-modal-principal">
                    <div className="perfil-modal-avatar">
                      {(
                        datosPerfil.nombres ||
                        datosPerfil.nombre_mostrar ||
                        datosPerfil.username ||
                        "U"
                      )
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                    <div>
                      <h3>
                        {[
                          datosPerfil.nombres,
                          datosPerfil.apellido_paterno,
                          datosPerfil.apellido_materno,
                        ]
                          .filter(Boolean)
                          .join(" ") ||
                          datosPerfil.nombre_mostrar ||
                          datosPerfil.username}
                      </h3>
                      <span>{datosPerfil.roles || "Usuario"}</span>
                    </div>
                  </div>
                  <div className="perfil-modal-datos">
                    <div className="perfil-modal-dato">
                      <i className="fas fa-user"></i>
                      <div>
                        <small>Usuario</small>
                        <strong>{datosPerfil.username || "—"}</strong>
                      </div>
                    </div>
                    <div className="perfil-modal-dato">
                      <i className="fas fa-envelope"></i>
                      <div>
                        <small>Correo</small>
                        <strong>{datosPerfil.email || "Sin correo"}</strong>
                      </div>
                    </div>
                    <div className="perfil-modal-dato">
                      <i className="fas fa-id-badge"></i>
                      <div>
                        <small>Rol</small>
                        <strong>{datosPerfil.roles || "Sin rol"}</strong>
                      </div>
                    </div>
                    <div className="perfil-modal-dato">
                      <i className="fas fa-circle-check"></i>
                      <div>
                        <small>Estado</small>
                        <strong>{datosPerfil.estado || "—"}</strong>
                      </div>
                    </div>
                    {datosPerfil.telefono && (
                      <div className="perfil-modal-dato">
                        <i className="fas fa-phone"></i>
                        <div>
                          <small>Teléfono</small>
                          <strong>{datosPerfil.telefono}</strong>
                        </div>
                      </div>
                    )}
                    {datosPerfil.folio && (
                      <div className="perfil-modal-dato">
                        <i className="fas fa-address-card"></i>
                        <div>
                          <small>Folio de empleado</small>
                          <strong>{datosPerfil.folio}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="perfil-modal-footer">
              <button type="button" onClick={() => setModalPerfil(false)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      <LogoutConfirm
        abierto={confirmarSalida}
        onCancelar={() => setConfirmarSalida(false)}
        onConfirmar={() => {
          setConfirmarSalida(false);
          onLogout?.();
        }}
      />
      {/* =====================================
    MODAL CAMBIAR CONTRASEÑA
====================================== */}
      {modalPassword && (
        <div className="password-modal-overlay">
          <div
            className="password-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="password-modal-titulo"
          >
            <div className="password-modal-header">
              <div>
                <h2 id="password-modal-titulo">Cambiar contraseña</h2>
                <p>Actualiza la contraseña de tu cuenta</p>
              </div>
              <button
                type="button"
                className="password-modal-cerrar"
                onClick={() => setModalPassword(false)}
                disabled={guardandoPassword}
                aria-label="Cerrar"
              >
                <i className="fas fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={guardarPassword}>
              <div className="password-modal-body">
                {errorPassword && (
                  <div className="password-modal-mensaje error">
                    <i className="fas fa-circle-exclamation"></i>
                    <span>{errorPassword}</span>
                  </div>
                )}
                {[
                  {
                    name: "actual",
                    label: "Contraseña actual",
                    placeholder: "Ingresa tu contraseña actual",
                    autoComplete: "current-password",
                  },
                  {
                    name: "nueva",
                    label: "Nueva contraseña",
                    placeholder: "Mínimo 8 caracteres",
                    autoComplete: "new-password",
                  },
                  {
                    name: "confirmar",
                    label: "Confirmar nueva contraseña",
                    placeholder: "Repite la nueva contraseña",
                    autoComplete: "new-password",
                  },
                ].map((campo) => (
                  <div className="password-modal-campo" key={campo.name}>
                    <label htmlFor={`perfil-${campo.name}`}>
                      {campo.label}
                    </label>
                    <div className="password-modal-input">
                      <input
                        id={`perfil-${campo.name}`}
                        name={campo.name}
                        type={mostrarPassword[campo.name] ? "text" : "password"}
                        value={formPassword[campo.name]}
                        onChange={manejarCambioPassword}
                        placeholder={campo.placeholder}
                        autoComplete={campo.autoComplete}
                        disabled={guardandoPassword}
                        required
                      />
                      <button
                        type="button"
                        disabled={guardandoPassword}
                        aria-label={
                          mostrarPassword[campo.name]
                            ? "Ocultar contraseña"
                            : "Mostrar contraseña"
                        }
                        onClick={() => {
                          setMostrarPassword((anterior) => ({
                            ...anterior,
                            [campo.name]: !anterior[campo.name],
                          }));
                        }}
                      >
                        <i
                          className={
                            mostrarPassword[campo.name]
                              ? "fas fa-eye-slash"
                              : "fas fa-eye"
                          }
                        ></i>
                      </button>
                    </div>
                    {campo.name === "nueva" && (
                      <small>Debe tener al menos 8 caracteres.</small>
                    )}
                  </div>
                ))}
              </div>
              <div className="password-modal-footer">
                <button
                  type="button"
                  className="password-btn-cancelar"
                  onClick={() => setModalPassword(false)}
                  disabled={guardandoPassword}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="password-btn-guardar"
                  disabled={guardandoPassword}
                >
                  {guardandoPassword ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>
                      Guardando...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-key"></i>
                      Guardar contraseña
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
export default Topbar;
