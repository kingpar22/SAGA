/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import "./Usuarios.css";
import HistorialUsuario from "./HistorialUsuario.jsx";
import ModalFormUsuario from "../../componentes/Usuarios/ModalFormUsuario.jsx";
import ModalVerUsuario from "../../componentes/Usuarios/ModalVerUsuario.jsx";
import ModalPasswordUsuario from "../../componentes/Usuarios/ModalPasswordUsuario.jsx";
import ModalEstadoUsuario from "../../componentes/Usuarios/ModalEstadoUsuario.jsx";
import ModalAccesosEspeciales from "../../componentes/Usuarios/ModalAccesosEspeciales.jsx";
import SagaAlert from "../../componentes/IU/SagaAlert.jsx";
import SagaPagination from "../../componentes/IU/SagaPagination.jsx";
import { usePermisos, esUsuarioSuperadmin } from "../../hooks/usePermisos.js";
import { usePaginacion } from "../../hooks/usePaginacion.js";
import { apiRequest } from "../../servicios/apiClient.js";

function formatearFecha(fecha) {
  if (!fecha) return "—";
  const fechaObjeto = new Date(fecha);
  if (Number.isNaN(fechaObjeto.getTime())) return fecha;
  return fechaObjeto.toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Usuarios() {
  const { puede, esAdmin, esSuperadmin } = usePermisos();
  const esSuperadminSesion =
    typeof esSuperadmin === "boolean" ? esSuperadmin : Boolean(esAdmin);

  const tienePermiso = useCallback(
    (...codigos) => esSuperadminSesion || codigos.some((codigo) => puede(codigo)),
    [esSuperadminSesion, puede]
  );

  const puedeVerHistorial =
    tienePermiso("usuarios.ver") && tienePermiso("auditoria.ver");
  const puedeVerAccesosEspeciales = tienePermiso("accesos_especiales.ver");
  const puedeOtorgarAccesosEspeciales = tienePermiso(
    "accesos_especiales.otorgar"
  );
  const puedeRevocarAccesosEspeciales = tienePermiso(
    "accesos_especiales.revocar"
  );

  // ==========================================
  // ESTADOS - CREAR / EDITAR
  // ==========================================
  const [modalAbierto, setModalAbierto] = useState(false);
  const [roles, setRoles] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState("");

  const [modalEditar, setModalEditar] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState("");

  // ==========================================
  // ESTADOS - VER / CONTRASEÑA / ESTADO
  // ==========================================
  const [modalVer, setModalVer] = useState(false);
  const [usuarioVer, setUsuarioVer] = useState(null);

  const [modalPassword, setModalPassword] = useState(false);
  const [usuarioPassword, setUsuarioPassword] = useState(null);
  const [guardandoPassword, setGuardandoPassword] = useState(false);
  const [errorPassword, setErrorPassword] = useState("");

  const [modalEstado, setModalEstado] = useState(false);
  const [usuarioEstado, setUsuarioEstado] = useState(null);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const [errorEstado, setErrorEstado] = useState("");

  // ==========================================
  // ESTADOS - HISTORIAL Y ACCESOS ESPECIALES
  // ==========================================
  const [modalHistorialAbierto, setModalHistorialAbierto] = useState(false);
  const [usuarioParaHistorial, setUsuarioParaHistorial] = useState(null);

  const [modalAccesos, setModalAccesos] = useState(false);
  const [usuarioAccesos, setUsuarioAccesos] = useState(null);

  // ==========================================
  // ESTADOS - AVISOS Y LISTADO
  // ==========================================
  const [aviso, setAviso] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [registrosPorPagina, setRegistrosPorPagina] = useState(10);

  const mostrarAviso = useCallback((mensaje, tipo = "exito") => {
    setAviso({
      tipo: tipo === "error" ? "error" : "success",
      texto: mensaje,
    });
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const temporizador = window.setTimeout(() => setAviso(null), 3500);
    return () => window.clearTimeout(temporizador);
  }, [aviso]);

  const cargarUsuarios = useCallback(async () => {
    try {
      setCargando(true);
      setError("");
      const datos = await apiRequest("/usuarios");
      setUsuarios(Array.isArray(datos.usuarios) ? datos.usuarios : []);
    } catch (err) {
      console.error("Error cargando usuarios:", err);
      setError(err.message || "No se pudieron obtener los usuarios");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarUsuarios();
  }, [cargarUsuarios]);

  const cargarRoles = async (setErrorFn) => {
    try {
      const datos = await apiRequest("/usuarios/roles");
      setRoles(Array.isArray(datos.roles) ? datos.roles : []);
    } catch (err) {
      console.error("Error cargando roles:", err);
      setErrorFn?.(err.message || "No se pudieron obtener los roles");
    }
  };

  // ==========================================
  // CREAR USUARIO
  // ==========================================
  const abrirModalNuevoUsuario = async () => {
    setErrorFormulario("");
    setModalAbierto(true);
    await cargarRoles(setErrorFormulario);
  };

  const cerrarModalNuevoUsuario = () => {
    if (guardando) return;
    setModalAbierto(false);
    setErrorFormulario("");
  };

  const crearNuevoUsuario = async (datosUsuario) => {
    setErrorFormulario("");
    setGuardando(true);
    try {
      const datos = await apiRequest("/usuarios", {
        method: "POST",
        body: JSON.stringify(datosUsuario),
      });
      setModalAbierto(false);
      await cargarUsuarios();
      mostrarAviso(datos.mensaje || "Usuario creado correctamente");
    } catch (err) {
      console.error("ERROR AL CREAR USUARIO:", err);
      setErrorFormulario(err.message || "No se pudo crear el usuario");
    } finally {
      setGuardando(false);
    }
  };

  // ==========================================
  // VER / EDITAR USUARIO
  // ==========================================
  const abrirModalVer = (usuario) => {
    setUsuarioVer(usuario);
    setModalVer(true);
  };

  const cerrarModalVer = () => {
    setModalVer(false);
    setUsuarioVer(null);
  };

  const abrirModalEditar = async (usuario) => {
    setUsuarioEditando(usuario);
    setErrorEdicion("");
    setModalEditar(true);
    await cargarRoles(setErrorEdicion);
  };

  const cerrarModalEditar = () => {
    if (guardandoEdicion) return;
    setModalEditar(false);
    setUsuarioEditando(null);
    setErrorEdicion("");
  };

  const guardarEdicionUsuario = async (datosEdicion) => {
    if (!usuarioEditando) return;
    setErrorEdicion("");
    setGuardandoEdicion(true);
    try {
      const datos = await apiRequest(`/usuarios/${usuarioEditando.id}`, {
        method: "PUT",
        body: JSON.stringify(datosEdicion),
      });
      setModalEditar(false);
      setUsuarioEditando(null);
      await cargarUsuarios();
      mostrarAviso(datos.mensaje || "Usuario actualizado correctamente");
    } catch (err) {
      console.error("Error al editar usuario:", err);
      setErrorEdicion(err.message || "No se pudo actualizar el usuario");
    } finally {
      setGuardandoEdicion(false);
    }
  };

  // ==========================================
  // CONTRASEÑA Y ESTADO
  // ==========================================
  const abrirModalPassword = (usuario) => {
    setUsuarioPassword(usuario);
    setErrorPassword("");
    setModalPassword(true);
  };

  const cerrarModalPassword = () => {
    if (guardandoPassword) return;
    setModalPassword(false);
    setUsuarioPassword(null);
    setErrorPassword("");
  };

  const guardarNuevaPassword = async (nuevaPassword) => {
    if (!usuarioPassword) return;
    setErrorPassword("");
    try {
      setGuardandoPassword(true);
      const datos = await apiRequest(
        `/usuarios/${usuarioPassword.id}/password`,
        {
          method: "PUT",
          body: JSON.stringify({ password: nuevaPassword }),
        }
      );
      setModalPassword(false);
      setUsuarioPassword(null);
      mostrarAviso(datos.mensaje || "Contraseña restablecida correctamente");
    } catch (err) {
      console.error("Error al restablecer contraseña:", err);
      setErrorPassword(err.message || "No se pudo restablecer la contraseña");
    } finally {
      setGuardandoPassword(false);
    }
  };

  const abrirModalEstado = (usuario) => {
    setUsuarioEstado(usuario);
    setErrorEstado("");
    setModalEstado(true);
  };

  const cerrarModalEstado = () => {
    if (cambiandoEstado) return;
    setModalEstado(false);
    setUsuarioEstado(null);
    setErrorEstado("");
  };

  const cambiarEstadoUsuario = async () => {
    if (!usuarioEstado) return;
    const nuevoEstado =
      usuarioEstado.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO";
    try {
      setCambiandoEstado(true);
      setErrorEstado("");
      const datos = await apiRequest(`/usuarios/${usuarioEstado.id}/estado`, {
        method: "PUT",
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      setModalEstado(false);
      setUsuarioEstado(null);
      await cargarUsuarios();
      mostrarAviso(datos.mensaje || "Estado actualizado correctamente");
    } catch (err) {
      console.error("Error al cambiar estado:", err);
      setErrorEstado(err.message || "No se pudo cambiar el estado del usuario");
    } finally {
      setCambiandoEstado(false);
    }
  };

  // ==========================================
  // HISTORIAL Y ACCESOS ESPECIALES
  // ==========================================
  const abrirHistorialGeneral = (usuario) => {
    setUsuarioParaHistorial(usuario);
    setModalHistorialAbierto(true);
  };

  const cerrarHistorialGeneral = () => {
    setModalHistorialAbierto(false);
    setUsuarioParaHistorial(null);
  };

  const abrirModalAccesos = (usuario) => {
    if (!puedeVerAccesosEspeciales) return;
    setUsuarioAccesos(usuario);
    setModalAccesos(true);
  };

  const cerrarModalAccesos = () => {
    setModalAccesos(false);
    setUsuarioAccesos(null);
  };

  // ==========================================
  // FILTRADO Y PAGINACIÓN
  // ==========================================
  const usuariosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return usuarios;
    return usuarios.filter((usuario) =>
      [
        usuario.nombre_mostrar,
        usuario.username,
        usuario.email,
        usuario.roles,
        usuario.estado,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(texto)
    );
  }, [usuarios, busqueda]);

  const {
    paginaActual,
    setPaginaActual,
    totalPaginas,
    itemsPaginados: usuariosPaginados,
    totalItems,
  } = usePaginacion(usuariosFiltrados, registrosPorPagina, [
    busqueda,
    registrosPorPagina,
  ]);

  const esObjetivoSuperadmin =
    typeof esUsuarioSuperadmin === "function"
      ? esUsuarioSuperadmin
      : () => false;

  return (
    <section className="usuarios-page">
      <SagaAlert mensaje={aviso} onClose={() => setAviso(null)} />

      <div className="usuarios-header">
        <div>
          <h1>Administración de usuarios</h1>
          <p>Gestiona las cuentas de acceso, roles y permisos del sistema.</p>
        </div>
        <button
          type="button"
          className="btn-nuevo-usuario saga-btn saga-btn-primary"
          onClick={abrirModalNuevoUsuario}
        >
          + Nuevo usuario
        </button>
      </div>

      <div className="usuarios-card">
        <div className="usuarios-controles">
          <div className="usuarios-buscador saga-search">
            <span>🔍</span>
            <input
              type="text"
              placeholder="Buscar usuario..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="usuarios-registros">
            <label>Mostrar</label>
            <select
              value={registrosPorPagina}
              onChange={(e) => setRegistrosPorPagina(Number(e.target.value))}
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span>registros</span>
          </div>
        </div>

        {error && <div className="usuarios-error">{error}</div>}

        <div className="usuarios-tabla-wrapper saga-table-container">
          <table className="usuarios-tabla saga-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Usuario</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Último acceso</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan="7" className="usuarios-tabla-mensaje">
                    Cargando usuarios...
                  </td>
                </tr>
              ) : usuariosPaginados.length === 0 ? (
                <tr>
                  <td colSpan="7" className="usuarios-tabla-mensaje">
                    No se encontraron usuarios.
                  </td>
                </tr>
              ) : (
                usuariosPaginados.map((usuario) => (
                  <tr key={usuario.id}>
                    <td>
                      <div className="usuario-nombre-tabla">
                        <div className="usuario-avatar">
                          {(
                            usuario.nombre_mostrar ||
                            usuario.username ||
                            "U"
                          )
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                        <span>{usuario.nombre_mostrar || "Sin nombre"}</span>
                      </div>
                    </td>
                    <td>
                      <strong>{usuario.username}</strong>
                    </td>
                    <td>{usuario.email || "—"}</td>
                    <td>
                      <span className="usuario-rol">
                        {usuario.roles || usuario.rol_nombre || "Sin rol"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`usuario-estado ${
                          usuario.estado === "ACTIVO"
                            ? "activo"
                            : usuario.estado === "BLOQUEADO"
                              ? "bloqueado"
                              : "inactivo"
                        }`}
                      >
                        {usuario.estado}
                      </span>
                    </td>
                    <td>{formatearFecha(usuario.ultimo_login_at)}</td>
                    <td>
                      <div className="usuarios-acciones">
                        <button
                          type="button"
                          className="btn-accion btn-ver saga-btn-action saga-btn-view"
                          title="Ver usuario"
                          onClick={() => abrirModalVer(usuario)}
                        >
                          👁
                        </button>
                        <button
                          type="button"
                          className="btn-accion btn-editar saga-btn-action saga-btn-edit"
                          title="Editar usuario"
                          onClick={() => abrirModalEditar(usuario)}
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          className="btn-accion btn-password saga-btn-action saga-btn-password"
                          title="Restablecer contraseña"
                          onClick={() => abrirModalPassword(usuario)}
                        >
                          🔑
                        </button>
                        <button
                          type="button"
                          className="btn-accion btn-estado saga-btn-action saga-btn-state"
                          title={
                            usuario.estado === "ACTIVO"
                              ? "Desactivar usuario"
                              : "Activar usuario"
                          }
                          onClick={() => abrirModalEstado(usuario)}
                        >
                          {usuario.estado === "ACTIVO" ? "◉" : "✓"}
                        </button>
                        {puedeVerHistorial && (
                          <button
                            type="button"
                            className="btn-accion btn-historial saga-btn-action"
                            title="Historial del usuario"
                            aria-label={`Ver historial de ${usuario.username}`}
                            onClick={() => abrirHistorialGeneral(usuario)}
                          >
                            🕘
                          </button>
                        )}
                        {puedeVerAccesosEspeciales &&
                          !esObjetivoSuperadmin(usuario) && (
                            <button
                              type="button"
                              className="btn-accion btn-accesos saga-btn-action saga-btn-access"
                              title="Accesos especiales"
                              onClick={() => abrirModalAccesos(usuario)}
                            >
                              🛡️
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <SagaPagination
          paginaActual={paginaActual}
          totalPaginas={totalPaginas}
          totalItems={totalItems}
          tamanoPagina={registrosPorPagina}
          etiqueta="usuarios"
          onPageChange={setPaginaActual}
        />
      </div>

      <ModalFormUsuario
        abierto={modalAbierto}
        modo="crear"
        roles={roles}
        guardando={guardando}
        error={errorFormulario}
        onCerrar={cerrarModalNuevoUsuario}
        onGuardar={crearNuevoUsuario}
      />

      <ModalFormUsuario
        abierto={modalEditar && Boolean(usuarioEditando)}
        modo="editar"
        usuario={usuarioEditando}
        roles={roles}
        guardando={guardandoEdicion}
        error={errorEdicion}
        onCerrar={cerrarModalEditar}
        onGuardar={guardarEdicionUsuario}
      />

      <ModalVerUsuario
        abierto={modalVer && Boolean(usuarioVer)}
        usuario={usuarioVer}
        onCerrar={cerrarModalVer}
      />

      <ModalPasswordUsuario
        abierto={modalPassword && Boolean(usuarioPassword)}
        usuario={usuarioPassword}
        guardando={guardandoPassword}
        error={errorPassword}
        onCerrar={cerrarModalPassword}
        onConfirmar={guardarNuevaPassword}
      />

      <ModalEstadoUsuario
        abierto={modalEstado && Boolean(usuarioEstado)}
        usuario={usuarioEstado}
        cambiando={cambiandoEstado}
        error={errorEstado}
        onCerrar={cerrarModalEstado}
        onConfirmar={cambiarEstadoUsuario}
      />

      {modalHistorialAbierto && usuarioParaHistorial && (
        <HistorialUsuario
          usuario={usuarioParaHistorial}
          onCerrar={cerrarHistorialGeneral}
        />
      )}

      <ModalAccesosEspeciales
        abierto={modalAccesos && Boolean(usuarioAccesos)}
        usuario={usuarioAccesos}
        esSuperadmin={esObjetivoSuperadmin(usuarioAccesos)}
        puedeOtorgar={puedeOtorgarAccesosEspeciales}
        puedeRevocar={puedeRevocarAccesosEspeciales}
        formatearFecha={formatearFecha}
        onAviso={mostrarAviso}
        onCerrar={cerrarModalAccesos}
      />
    </section>
  );
}

export default Usuarios;