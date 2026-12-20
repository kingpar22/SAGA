import { useCallback, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";

export function useUsuariosModales({ cargarUsuarios, mostrarAviso }) {
  // Crear usuario
  const [modalCrear, setModalCrear] = useState(false);
  const [roles, setRoles] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState("");

  // Editar usuario
  const [modalEditar, setModalEditar] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState("");

  // Ver usuario
  const [modalVer, setModalVer] = useState(false);
  const [usuarioVer, setUsuarioVer] = useState(null);

  // Contraseña
  const [modalPassword, setModalPassword] = useState(false);
  const [usuarioPassword, setUsuarioPassword] = useState(null);
  const [guardandoPassword, setGuardandoPassword] = useState(false);
  const [errorPassword, setErrorPassword] = useState("");

  // Estado (activar / desactivar)
  const [modalEstado, setModalEstado] = useState(false);
  const [usuarioEstado, setUsuarioEstado] = useState(null);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const [errorEstado, setErrorEstado] = useState("");

  // Historial y accesos especiales
  const [modalHistorialAbierto, setModalHistorialAbierto] = useState(false);
  const [usuarioParaHistorial, setUsuarioParaHistorial] = useState(null);

  const [modalAccesos, setModalAccesos] = useState(false);
  const [usuarioAccesos, setUsuarioAccesos] = useState(null);

  const cargarRoles = useCallback(
    async (setErrorDestino, { forzar = false } = {}) => {
      if (!forzar && roles.length > 0) return;
      try {
        const datos = await apiRequest("/usuarios/roles");
        setRoles(Array.isArray(datos.roles) ? datos.roles : []);
      } catch (err) {
        console.error("Error cargando roles:", err);
        setErrorDestino?.(err.message || "No se pudieron obtener los roles");
      }
    },
    [roles.length]
  );

  // --- Nuevo usuario ---
  const abrirModalNuevoUsuario = useCallback(async () => {
    setErrorFormulario("");
    setModalCrear(true);
    await cargarRoles(setErrorFormulario);
  }, [cargarRoles]);

  const cerrarModalNuevoUsuario = useCallback(() => {
    if (guardando) return;
    setModalCrear(false);
    setErrorFormulario("");
  }, [guardando]);

  const crearNuevoUsuario = useCallback(
    async (datosUsuario) => {
      setErrorFormulario("");
      setGuardando(true);
      try {
        const datos = await apiRequest("/usuarios", {
          method: "POST",
          body: JSON.stringify(datosUsuario),
        });
        setModalCrear(false);
        await cargarUsuarios();
        mostrarAviso?.(
          datos.mensaje || "Usuario creado correctamente",
          "exito"
        );
      } catch (err) {
        console.error("Error al crear usuario:", err);
        setErrorFormulario(err.message || "No se pudo crear el usuario");
      } finally {
        setGuardando(false);
      }
    },
    [cargarUsuarios, mostrarAviso]
  );

  // --- Ver usuario ---
  const abrirModalVer = useCallback((usuario) => {
    setUsuarioVer(usuario);
    setModalVer(true);
  }, []);

  const cerrarModalVer = useCallback(() => {
    setModalVer(false);
    setUsuarioVer(null);
  }, []);

  // --- Editar usuario ---
  const abrirModalEditar = useCallback(
    async (usuario) => {
      setUsuarioEditando(usuario);
      setErrorEdicion("");
      setModalEditar(true);
      await cargarRoles(setErrorEdicion);
    },
    [cargarRoles]
  );

  const cerrarModalEditar = useCallback(() => {
    if (guardandoEdicion) return;
    setModalEditar(false);
    setUsuarioEditando(null);
    setErrorEdicion("");
  }, [guardandoEdicion]);

  const guardarEdicionUsuario = useCallback(
    async (datosEdicion) => {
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
        mostrarAviso?.(
          datos.mensaje || "Usuario actualizado correctamente",
          "exito"
        );
      } catch (err) {
        console.error("Error al editar usuario:", err);
        setErrorEdicion(err.message || "No se pudo actualizar el usuario");
      } finally {
        setGuardandoEdicion(false);
      }
    },
    [usuarioEditando, cargarUsuarios, mostrarAviso]
  );

  // --- Contraseña ---
  const abrirModalPassword = useCallback((usuario) => {
    setUsuarioPassword(usuario);
    setErrorPassword("");
    setModalPassword(true);
  }, []);

  const cerrarModalPassword = useCallback(() => {
    if (guardandoPassword) return;
    setModalPassword(false);
    setUsuarioPassword(null);
    setErrorPassword("");
  }, [guardandoPassword]);

  const guardarNuevaPassword = useCallback(
    async (nuevaPassword) => {
      if (!usuarioPassword) return;
      setErrorPassword("");
      setGuardandoPassword(true);
      try {
        const datos = await apiRequest(
          `/usuarios/${usuarioPassword.id}/password`,
          {
            method: "PUT",
            body: JSON.stringify({ password: nuevaPassword }),
          }
        );
        setModalPassword(false);
        setUsuarioPassword(null);
        mostrarAviso?.(
          datos.mensaje || "Contraseña restablecida correctamente",
          "exito"
        );
      } catch (err) {
        console.error("Error al restablecer contraseña:", err);
        setErrorPassword(err.message || "No se pudo restablecer la contraseña");
      } finally {
        setGuardandoPassword(false);
      }
    },
    [usuarioPassword, mostrarAviso]
  );

  // --- Estado ---
  const abrirModalEstado = useCallback((usuario) => {
    setUsuarioEstado(usuario);
    setErrorEstado("");
    setModalEstado(true);
  }, []);

  const cerrarModalEstado = useCallback(() => {
    if (cambiandoEstado) return;
    setModalEstado(false);
    setUsuarioEstado(null);
    setErrorEstado("");
  }, [cambiandoEstado]);

  const cambiarEstadoUsuario = useCallback(async () => {
    if (!usuarioEstado) return;
    const nuevoEstado =
      usuarioEstado.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO";
    setCambiandoEstado(true);
    setErrorEstado("");
    try {
      const datos = await apiRequest(`/usuarios/${usuarioEstado.id}/estado`, {
        method: "PUT",
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      setModalEstado(false);
      setUsuarioEstado(null);
      await cargarUsuarios();
      mostrarAviso?.(
        datos.mensaje || "Estado actualizado correctamente",
        "exito"
      );
    } catch (err) {
      console.error("Error al cambiar estado:", err);
      setErrorEstado(err.message || "No se pudo cambiar el estado del usuario");
    } finally {
      setCambiandoEstado(false);
    }
  }, [usuarioEstado, cargarUsuarios, mostrarAviso]);

  // --- Historial ---
  const abrirHistorialGeneral = useCallback((usuario) => {
    setUsuarioParaHistorial(usuario);
    setModalHistorialAbierto(true);
  }, []);

  const cerrarHistorialGeneral = useCallback(() => {
    setModalHistorialAbierto(false);
    setUsuarioParaHistorial(null);
  }, []);

  // --- Accesos especiales ---
  const abrirModalAccesos = useCallback((usuario) => {
    setUsuarioAccesos(usuario);
    setModalAccesos(true);
  }, []);

  const cerrarModalAccesos = useCallback(() => {
    setModalAccesos(false);
    setUsuarioAccesos(null);
  }, []);

  return {
    modalCrear,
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
  };
}