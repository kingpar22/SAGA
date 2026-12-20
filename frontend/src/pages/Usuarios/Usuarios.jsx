import { useCallback, useEffect, useMemo, useState } from "react";
import "./Usuarios.css";
import HistorialUsuario from "../../pages/Usuarios/HistorialUsuario.jsx";
import { useUsuariosModales } from "./useUsuariosModales.js";
import ModalFormUsuario from "../../componentes/Usuarios/ModalFormUsuario.jsx";
import ModalVerUsuario from "../../componentes/Usuarios/ModalVerUsuario.jsx";
import ModalPasswordUsuario from "../../componentes/Usuarios/ModalPasswordUsuario.jsx";
import ModalEstadoUsuario from "../../componentes/Usuarios/ModalEstadoUsuario.jsx";
import ModalAccesosEspeciales from "../../componentes/Usuarios/ModalAccesosEspeciales.jsx";
import SagaAlert from "../../componentes/IU/SagaAlert.jsx";
import SagaPagination from "../../componentes/IU/SagaPagination.jsx";
import { usePermisos, esUsuarioSuperadmin } from "../../hooks/comunes/usePermisos.js";
import { usePaginacion } from "../../hooks/comunes/usePaginacion.js";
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

export default function Usuarios() {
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

  const [aviso, setAviso] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [registrosPorPagina, setRegistrosPorPagina] = useState(10);

  const mostrarAviso = useCallback((mensaje, tipo = "exito") => {
    setAviso({
      tipo: tipo === "error" ? "error" : "success",
      mensaje,
    });
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const temporizador = window.setTimeout(() => setAviso(null), 3500);
    return () => window.clearTimeout(temporizador);
  }, [aviso]);

  const cargarUsuarios = useCallback(async ({ mostrarCarga = true } = {}) => {
    if (mostrarCarga) setCargando(true);
    setError("");
    try {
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
    let activo = true;
    apiRequest("/usuarios")
      .then((datos) => {
        if (!activo) return;
        setUsuarios(Array.isArray(datos.usuarios) ? datos.usuarios : []);
        setError("");
      })
      .catch((err) => {
        if (!activo) return;
        console.error("Error cargando usuarios:", err);
        setError(err.message || "No se pudieron obtener los usuarios");
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const {
    modalAbierto,
    roles,
    guardando,
    errorFormulario,
    abrirModalNuevoUsuario,
    cerrarModalNuevoUsuario,
    crearNuevoUsuario,
    modalEditar,
    usuarioEditando,
    guardandoEdicion,
    errorEdicion,
    abrirModalEditar,
    cerrarModalEditar,
    guardarEdicionUsuario,
    modalVer,
    usuarioVer,
    abrirModalVer,
    cerrarModalVer,
    modalPassword,
    usuarioPassword,
    guardandoPassword,
    errorPassword,
    abrirModalPassword,
    cerrarModalPassword,
    guardarNuevaPassword,
    modalEstado,
    usuarioEstado,
    cambiandoEstado,
    errorEstado,
    abrirModalEstado,
    cerrarModalEstado,
    cambiarEstadoUsuario,
    modalHistorialAbierto,
    usuarioParaHistorial,
    abrirHistorialGeneral,
    cerrarHistorialGeneral,
    modalAccesos,
    usuarioAccesos,
    abrirModalAccesos,
    cerrarModalAccesos,
  } = useUsuariosModales({ cargarUsuarios, mostrarAviso });

  const usuariosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return usuarios;
    return usuarios.filter((usuario) => {
      const contenido = [
        usuario.nombre_mostrar,
        usuario.username,
        usuario.email,
        usuario.roles,
        usuario.estado,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return contenido.includes(texto);
    });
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

  const abrirAccesosSeguro = useCallback(
    (usuario) => {
      if (!puedeVerAccesosEspeciales || esUsuarioSuperadmin(usuario)) return;
      abrirModalAccesos(usuario);
    },
    [puedeVerAccesosEspeciales, abrirModalAccesos]
  );

  return (
    <section className="usuarios-page">
      <SagaAlert
        tipo={aviso?.tipo}
        mensaje={aviso?.mensaje}
        onClose={() => setAviso(null)}
      />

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
            <label htmlFor="usuarios-page-size">Mostrar</label>
            <select
              id="usuarios-page-size"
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
                usuariosPaginados.map((usuario) => {
                  const superadminUsuario = esUsuarioSuperadmin(usuario);
                  return (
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

                          {puedeVerAccesosEspeciales && !superadminUsuario && (
                            <button
                              type="button"
                              className="btn-accion btn-accesos saga-btn-action saga-btn-access"
                              title="Accesos especiales"
                              onClick={() => abrirAccesosSeguro(usuario)}
                            >
                              🛡️
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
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
        esSuperadmin={esUsuarioSuperadmin(usuarioAccesos)}
        puedeOtorgar={puedeOtorgarAccesosEspeciales}
        puedeRevocar={puedeRevocarAccesosEspeciales}
        formatearFecha={formatearFecha}
        onAviso={mostrarAviso}
        onCerrar={cerrarModalAccesos}
      />
    </section>
  );
}