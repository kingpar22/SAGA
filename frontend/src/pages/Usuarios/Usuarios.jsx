/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/purity */
import { useEffect, useMemo, useState } from "react";
import "./Usuarios.css";
import HistorialUsuario from "./HistorialUsuario.jsx";
import { API_URL } from "../../servicios/api.js";
function Usuarios() {
    // ==========================================
    // SESIÓN Y PERMISOS DEL USUARIO ACTUAL
    // ==========================================
    const obtenerUsuarioSesion = () => {
        try {
            const datos = sessionStorage.getItem("saga_usuario");
            if (!datos) {
                return null;
            }
            return JSON.parse(datos);
        } catch (error) {
            console.error(
                "Error leyendo usuario de sesión:",
                error
            );
            return null;
        }
    };
    const usuarioSesion = obtenerUsuarioSesion();
    const permisosSesion = Array.isArray(
        usuarioSesion?.permisos
    )
        ? usuarioSesion.permisos
        : [];
    const tienePermiso = (codigo) =>
        permisosSesion.includes(codigo);
    const puedeVerHistorial = tienePermiso("usuarios.ver") && tienePermiso("auditoria.ver");
    const puedeVerAccesosEspeciales =
        tienePermiso("accesos_especiales.ver");
    const puedeOtorgarAccesosEspeciales =
        tienePermiso("accesos_especiales.otorgar");
    const puedeRevocarAccesosEspeciales =
        tienePermiso("accesos_especiales.revocar");
    // ==========================================
    // ESTADOS - NUEVO USUARIO
    // ==========================================
    const [modalAbierto, setModalAbierto] =
        useState(false);
    const [roles, setRoles] =
        useState([]);
    const [guardando, setGuardando] =
        useState(false);
    const [errorFormulario, setErrorFormulario] =
        useState("");
    const [mostrarPassword, setMostrarPassword] =
        useState(false);
    const [nuevoUsuario, setNuevoUsuario] =
        useState({
            nombre_mostrar: "",
            username: "",
            email: "",
            rol_id: "",
            password: "",
            estado: "ACTIVO"
        });
    // ==========================================
    // ESTADOS - VER USUARIO
    // ==========================================
    const [modalVer, setModalVer] =
        useState(false);
    const [usuarioVer, setUsuarioVer] =
        useState(null);
    // ==========================================
    // ESTADOS - EDITAR USUARIO
    // ==========================================
    const [modalEditar, setModalEditar] =
        useState(false);
    const [usuarioEditando, setUsuarioEditando] =
        useState(null);
    const [guardandoEdicion, setGuardandoEdicion] =
        useState(false);
    const [errorEdicion, setErrorEdicion] =
        useState("");
    const [usuarioEdicion, setUsuarioEdicion] =
        useState({
            nombre_mostrar: "",
            username: "",
            email: "",
            rol_id: "",
            estado: "ACTIVO"
        });
    // ==========================================
    // ESTADOS - RESTABLECER CONTRASEÑA
    // ==========================================
    const [modalPassword, setModalPassword] =
        useState(false);
    const [usuarioPassword, setUsuarioPassword] =
        useState(null);
    const [guardandoPassword, setGuardandoPassword] =
        useState(false);
    const [errorPassword, setErrorPassword] =
        useState("");
    const [
        mostrarNuevaPassword,
        setMostrarNuevaPassword
    ] = useState(false);
    const [
        mostrarConfirmarPassword,
        setMostrarConfirmarPassword
    ] = useState(false);
    const [formPassword, setFormPassword] =
        useState({
            password: "",
            confirmarPassword: ""
        });
    // ==========================================
    // ESTADOS - ACTIVAR / DESACTIVAR
    // ==========================================
    const [usuarioEstado, setUsuarioEstado] =
        useState(null);
    const [modalEstado, setModalEstado] =
        useState(false);
    const [cambiandoEstado, setCambiandoEstado] =
        useState(false);
    const [errorEstado, setErrorEstado] =
        useState("");
    // ==========================================
    // ESTADOS - AVISOS
    // ==========================================
    const [aviso, setAviso] =
        useState({
            visible: false,
            tipo: "exito",
            mensaje: ""
        });
    // ==========================================
    // ESTADOS - LISTA DE USUARIOS
    // ==========================================
    const [usuarios, setUsuarios] =
        useState([]);
    const [cargando, setCargando] =
        useState(true);
    const [error, setError] =
        useState("");
    const [busqueda, setBusqueda] =
        useState("");
    const [
        registrosPorPagina,
        setRegistrosPorPagina
    ] = useState(10);
    const [paginaActual, setPaginaActual] =
        useState(1);

        // ==========================================
// HISTORIAL GENERAL DE USUARIOS
// ==========================================

const [usuarioParaHistorial, setUsuarioParaHistorial] =
    useState(null);

const [modalHistorialAbierto, setModalHistorialAbierto] =
    useState(false);

// Abrir historial
const abrirHistorialGeneral = (usuario) => {
    setUsuarioParaHistorial(usuario);
    setModalHistorialAbierto(true);
};

// Cerrar historial
const cerrarHistorialGeneral = () => {
    setModalHistorialAbierto(false);
    setUsuarioParaHistorial(null);
};

    // ==========================================
    // ESTADOS - ACCESOS ESPECIALES
    // ==========================================
    const [
        modalAccesos,
        setModalAccesos
    ] = useState(false);
    const [
        usuarioAccesos,
        setUsuarioAccesos
    ] = useState(null);
    const [
        accesosEspeciales,
        setAccesosEspeciales
    ] = useState([]);
    const [
        catalogoPermisos,
        setCatalogoPermisos
    ] = useState([]);
    const [
        cargandoAccesos,
        setCargandoAccesos
    ] = useState(false);
    const [
        cargandoCatalogo,
        setCargandoCatalogo
    ] = useState(false);
    const [
        guardandoAcceso,
        setGuardandoAcceso
    ] = useState(false);
    const [
        errorAccesos,
        setErrorAccesos
    ] = useState("");
    const [
        mostrarFormularioAcceso,
        setMostrarFormularioAcceso
    ] = useState(false);
    const [
        formularioAcceso,
        setFormularioAcceso
    ] = useState({
        permiso_id: "",
        tipo: "TEMPORAL",
        fecha_inicio: "",
        fecha_fin: "",
        motivo: ""
    });
    // Actualización del historial mientras la ventana de accesos esté abierta.
    // El servidor decide el estado real; el temporizador evita recargas manuales.
    useEffect(() => {
        if (!modalAccesos || !usuarioAccesos?.id) return;
        const usuarioId = usuarioAccesos.id;
        let activo = true;
        const sincronizar = async () => {
            try {
                const respuesta = await fetch(
                    `${API_URL}/usuarios/${usuarioId}/permisos-especiales`,
                    { headers: { Authorization: `Bearer ${sessionStorage.getItem("saga_token")}` } }
                );
                if (!respuesta.ok) return;
                const datos = await respuesta.json();
                if (activo) setAccesosEspeciales(datos.permisos || []);
            } catch (error) {
                // Una desconexión transitoria no debe borrar el historial visible.
                console.debug("Sincronización de accesos pendiente:", error);
            }
        };
        const intervalo = window.setInterval(sincronizar, 5000);
        const alVolver = () => { if (document.visibilityState === "visible") sincronizar(); };
        document.addEventListener("visibilitychange", alVolver);
        return () => {
            activo = false;
            window.clearInterval(intervalo);
            document.removeEventListener("visibilitychange", alVolver);
        };
    }, [modalAccesos, usuarioAccesos?.id]);

    const [duracionAcceso, setDuracionAcceso] = useState("15");
    const [unidadAcceso, setUnidadAcceso] = useState("minutos");
    const [fechaExacta, setFechaExacta] = useState(false);
    const [periodoExacto, setPeriodoExacto] = useState("PM");
    const [relojAccesos, setRelojAccesos] = useState(Date.now());
    useEffect(() => {
        if (!modalAccesos) return;
        const intervalo = window.setInterval(() => setRelojAccesos(Date.now()), 1000);
        return () => window.clearInterval(intervalo);
    }, [modalAccesos]);
    const fechaLocalInput = (fecha) => {
        const p = (n) => String(n).padStart(2, "0");
        return `${fecha.getFullYear()}-${p(fecha.getMonth()+1)}-${p(fecha.getDate())}T${p(fecha.getHours())}:${p(fecha.getMinutes())}`;
    };
    const minutosDuracion = Number(duracionAcceso) *
        ({ minutos: 1, horas: 60, dias: 1440 }[unidadAcceso] || 1);
    const duracionValida = Number.isFinite(minutosDuracion) && Number.isInteger(Number(duracionAcceso)) &&
        Number(duracionAcceso) > 0 && Number(duracionAcceso) <= 365;
    const obtenerEstadoAcceso = (acceso) => {
        if (acceso.estado_acceso === "REVOCADO") return "REVOCADO";
        if (acceso.tipo_acceso === "TEMPORAL" && acceso.fecha_fin &&
            new Date(acceso.fecha_fin).getTime() <= relojAccesos) return "EXPIRADO";
        return acceso.estado_acceso;
    };
    // ==========================================
    // ESTADOS - REVOCAR ACCESO ESPECIAL
    // ==========================================
    const [
        accesoRevocar,
        setAccesoRevocar
    ] = useState(null);
    const [
        modalRevocarAcceso,
        setModalRevocarAcceso
    ] = useState(false);
    const [
        motivoRevocacion,
        setMotivoRevocacion
    ] = useState("");
    const [
        errorRevocacion,
        setErrorRevocacion
    ] = useState("");
    const [
        revocandoAcceso,
        setRevocandoAcceso
    ] = useState(false);
    // ==========================================
    // MOSTRAR AVISO
    // ==========================================
    const mostrarAviso = (
        mensaje,
        tipo = "exito"
    ) => {
        setAviso({
            visible: true,
            tipo,
            mensaje
        });
        setTimeout(() => {
            setAviso({
                visible: false,
                tipo: "exito",
                mensaje: ""
            });
        }, 3000);
    };
    // ==========================================
    // OBTENER TOKEN
    // ==========================================
    const obtenerToken = () =>
        sessionStorage.getItem("saga_token");
    // ==========================================
    // CARGAR USUARIOS
    // ==========================================
    const cargarUsuarios = async () => {
        try {
            setCargando(true);
            setError("");
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios`,
                {
                    method: "GET",
                    headers: {
                        Authorization:
                            `Bearer ${token}`
                    }
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudieron obtener los usuarios"
                );
            }
            setUsuarios(
                datos.usuarios || []
            );
        } catch (error) {
            console.error(
                "Error cargando usuarios:",
                error
            );
            setError(error.message);
        } finally {
            setCargando(false);
        }
    };
    useEffect(() => {
        cargarUsuarios();
    }, []);
    // ==========================================
    // NUEVO USUARIO
    // ==========================================
    const abrirModalNuevoUsuario = async () => {
        setErrorFormulario("");
        setModalAbierto(true);
        try {
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios/roles`,
                {
                    headers: {
                        Authorization:
                            `Bearer ${token}`
                    }
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudieron obtener los roles"
                );
            }
            setRoles(
                datos.roles || []
            );
        } catch (error) {
            console.error(
                "Error cargando roles:",
                error
            );
            setErrorFormulario(
                error.message
            );
        }
    };
    const cerrarModalNuevoUsuario = () => {
        if (guardando) return;
        setModalAbierto(false);
        setErrorFormulario("");
        setMostrarPassword(false);
        setNuevoUsuario({
            nombre_mostrar: "",
            username: "",
            email: "",
            rol_id: "",
            password: "",
            estado: "ACTIVO"
        });
    };
    const manejarCambioNuevoUsuario = (e) => {
        const {
            name,
            value
        } = e.target;
        setNuevoUsuario(
            (actual) => ({
                ...actual,
                [name]: value
            })
        );
    };
    const crearNuevoUsuario = async (e) => {
        e.preventDefault();
        setErrorFormulario("");
        setGuardando(true);
        try {
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization:
                            `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        ...nuevoUsuario,
                        rol_id: Number(
                            nuevoUsuario.rol_id
                        )
                    })
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudo crear el usuario"
                );
            }
            setModalAbierto(false);
            setNuevoUsuario({
                nombre_mostrar: "",
                username: "",
                email: "",
                rol_id: "",
                password: "",
                estado: "ACTIVO"
            });
            setMostrarPassword(false);
            await cargarUsuarios();
            mostrarAviso(
                datos.mensaje ||
                "Usuario creado correctamente"
            );
        } catch (error) {
            console.error(
                "ERROR AL CREAR USUARIO:",
                error
            );
            setErrorFormulario(
                error.message
            );
        } finally {
            setGuardando(false);
        }
    };
    // ==========================================
    // VER USUARIO
    // ==========================================
    const abrirModalVer = (usuario) => {
        setUsuarioVer(usuario);
        setModalVer(true);
    };
    const cerrarModalVer = () => {
        setModalVer(false);
        setUsuarioVer(null);
    };
    // ==========================================
    // EDITAR USUARIO
    // ==========================================
    const abrirModalEditar = async (usuario) => {
        setUsuarioEditando(usuario);
        setErrorEdicion("");
        setUsuarioEdicion({
            nombre_mostrar:
                usuario.nombre_mostrar || "",
            username:
                usuario.username || "",
            email:
                usuario.email || "",
            rol_id:
                usuario.rol_id
                    ? String(usuario.rol_id)
                    : "",
            estado:
                usuario.estado || "ACTIVO"
        });
        setModalEditar(true);
        try {
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios/roles`,
                {
                    headers: {
                        Authorization:
                            `Bearer ${token}`
                    }
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudieron obtener los roles"
                );
            }
            setRoles(
                datos.roles || []
            );
        } catch (error) {
            console.error(
                "Error cargando roles:",
                error
            );
            setErrorEdicion(
                error.message
            );
        }
    };
    const cerrarModalEditar = () => {
        if (guardandoEdicion) return;
        setModalEditar(false);
        setUsuarioEditando(null);
        setErrorEdicion("");
        setUsuarioEdicion({
            nombre_mostrar: "",
            username: "",
            email: "",
            rol_id: "",
            estado: "ACTIVO"
        });
    };
    const manejarCambioEdicion = (e) => {
        const {
            name,
            value
        } = e.target;
        setUsuarioEdicion(
            (actual) => ({
                ...actual,
                [name]: value
            })
        );
    };
    const guardarEdicionUsuario = async (e) => {
        e.preventDefault();
        if (!usuarioEditando) {
            return;
        }
        setErrorEdicion("");
        setGuardandoEdicion(true);
        try {
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios/${usuarioEditando.id}`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization:
                            `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        ...usuarioEdicion,
                        rol_id: Number(
                            usuarioEdicion.rol_id
                        )
                    })
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudo actualizar el usuario"
                );
            }
            setModalEditar(false);
            setUsuarioEditando(null);
            setUsuarioEdicion({
                nombre_mostrar: "",
                username: "",
                email: "",
                rol_id: "",
                estado: "ACTIVO"
            });
            await cargarUsuarios();
            mostrarAviso(
                datos.mensaje ||
                "Usuario actualizado correctamente"
            );
        } catch (error) {
            console.error(
                "Error al editar usuario:",
                error
            );
            setErrorEdicion(
                error.message
            );
        } finally {
            setGuardandoEdicion(false);
        }
    };
    // ==========================================
    // RESTABLECER CONTRASEÑA
    // ==========================================
    const abrirModalPassword = (usuario) => {
        setUsuarioPassword(usuario);
        setFormPassword({
            password: "",
            confirmarPassword: ""
        });
        setErrorPassword("");
        setMostrarNuevaPassword(false);
        setMostrarConfirmarPassword(false);
        setModalPassword(true);
    };
    const cerrarModalPassword = () => {
        if (guardandoPassword) return;
        setModalPassword(false);
        setUsuarioPassword(null);
        setErrorPassword("");
        setFormPassword({
            password: "",
            confirmarPassword: ""
        });
        setMostrarNuevaPassword(false);
        setMostrarConfirmarPassword(false);
    };
    const manejarCambioPassword = (e) => {
        const {
            name,
            value
        } = e.target;
        setFormPassword(
            (actual) => ({
                ...actual,
                [name]: value
            })
        );
    };
    const guardarNuevaPassword = async (e) => {
        e.preventDefault();
        if (!usuarioPassword) {
            return;
        }
        setErrorPassword("");
        if (
            formPassword.password.length < 8
        ) {
            setErrorPassword(
                "La contraseña debe tener al menos 8 caracteres"
            );
            return;
        }
        if (
            formPassword.password !==
            formPassword.confirmarPassword
        ) {
            setErrorPassword(
                "Las contraseñas no coinciden"
            );
            return;
        }
        try {
            setGuardandoPassword(true);
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios/${usuarioPassword.id}/password`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization:
                            `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        password:
                            formPassword.password
                    })
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudo restablecer la contraseña"
                );
            }
            setModalPassword(false);
            setUsuarioPassword(null);
            setFormPassword({
                password: "",
                confirmarPassword: ""
            });
            setMostrarNuevaPassword(false);
            setMostrarConfirmarPassword(false);
            mostrarAviso(
                datos.mensaje ||
                "Contraseña restablecida correctamente"
            );
        } catch (error) {
            console.error(
                "Error al restablecer contraseña:",
                error
            );
            setErrorPassword(
                error.message
            );
        } finally {
            setGuardandoPassword(false);
        }
    };
    // ==========================================
    // ACTIVAR / DESACTIVAR USUARIO
    // ==========================================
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
        if (!usuarioEstado) {
            return;
        }
        const nuevoEstado =
            usuarioEstado.estado === "ACTIVO"
                ? "INACTIVO"
                : "ACTIVO";
        try {
            setCambiandoEstado(true);
            setErrorEstado("");
            const token = obtenerToken();
            const respuesta = await fetch(
                `${API_URL}/usuarios/${usuarioEstado.id}/estado`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization:
                            `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        estado: nuevoEstado
                    })
                }
            );
            const datos = await respuesta.json();
            if (!respuesta.ok) {
                throw new Error(
                    datos.mensaje ||
                    "No se pudo cambiar el estado del usuario"
                );
            }
            setModalEstado(false);
            setUsuarioEstado(null);
            await cargarUsuarios();
            mostrarAviso(
                datos.mensaje ||
                "Estado actualizado correctamente"
            );
        } catch (error) {
            console.error(
                "Error al cambiar estado:",
                error
            );
            setErrorEstado(
                error.message
            );
        } finally {
            setCambiandoEstado(false);
        }
    };
    // ==========================================
    // FORMATEAR FECHA
    // ==========================================
    const formatearFecha = (fecha) => {
        if (!fecha) {
            return "—";
        }
        const fechaObjeto =
            new Date(fecha);
        if (
            Number.isNaN(
                fechaObjeto.getTime()
            )
        ) {
            return fecha;
        }
        return fechaObjeto.toLocaleString(
            "es-MX",
            {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            }
        );
    };
    // ==========================================
    // DETECTAR SUPERADMIN
    // ==========================================
    const esSuperadmin = (usuario) => {
        if (!usuario) {
            return false;
        }
        if (
            usuario.rol_codigo === "SUPERADMIN"
        ) {
            return true;
        }
        if (
            typeof usuario.roles === "string"
        ) {
            return usuario.roles
                .toUpperCase()
                .includes("SUPERADMIN");
        }
        if (
            Array.isArray(usuario.roles)
        ) {
            return usuario.roles.some(
                (rol) => {
                    if (
                        typeof rol === "string"
                    ) {
                        return (
                            rol.toUpperCase() ===
                            "SUPERADMIN"
                        );
                    }
                    return (
                        rol?.codigo ===
                        "SUPERADMIN"
                    );
                }
            );
        }
        return false;
    };
    // ==========================================
    // CARGAR HISTORIAL DE ACCESOS
    // ==========================================
    const cargarAccesosEspeciales =
        async (usuarioId) => {
            try {
                setCargandoAccesos(true);
                setErrorAccesos("");
                const token =
                    obtenerToken();
                const respuesta =
                    await fetch(
                        `${API_URL}/usuarios/${usuarioId}/permisos-especiales`,
                        {
                            method: "GET",
                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No se pudieron obtener los accesos especiales"
                    );
                }
                setAccesosEspeciales(
                    datos.permisos || []
                );
            } catch (error) {
                console.error(
                    "Error cargando accesos especiales:",
                    error
                );
                setErrorAccesos(
                    error.message
                );
            } finally {
                setCargandoAccesos(false);
            }
        };
    // ==========================================
    // CARGAR CATÁLOGO
    // ==========================================
    const cargarCatalogoPermisos =
        async () => {
            if (
                !puedeOtorgarAccesosEspeciales
            ) {
                return;
            }
            try {
                setCargandoCatalogo(true);
                const token =
                    obtenerToken();
                const respuesta =
                    await fetch(
                        `${API_URL}/usuarios/permisos-especiales/catalogo`,
                        {
                            method: "GET",
                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No se pudo obtener el catálogo de permisos"
                    );
                }
                setCatalogoPermisos(
                    datos.permisos || []
                );
            } catch (error) {
                console.error(
                    "Error cargando catálogo:",
                    error
                );
                setErrorAccesos(
                    error.message
                );
            } finally {
                setCargandoCatalogo(false);
            }
        };
    // ==========================================
    // ABRIR ACCESOS ESPECIALES
    // ==========================================
    const abrirModalAccesos =
        async (usuario) => {
            if (
                !puedeVerAccesosEspeciales
            ) {
                return;
            }
            setUsuarioAccesos(usuario);
            setAccesosEspeciales([]);
            setCatalogoPermisos([]);
            setErrorAccesos("");
            setMostrarFormularioAcceso(false);
            setFechaExacta(false);
            setPeriodoExacto("PM");
            setDuracionAcceso("15");
            setUnidadAcceso("minutos");
            setFormularioAcceso({
                permiso_id: "",
                tipo: "TEMPORAL",
                fecha_inicio: "",
                fecha_fin: "",
                motivo: ""
            });
            setModalAccesos(true);
            await cargarAccesosEspeciales(
                usuario.id
            );
            if (
                puedeOtorgarAccesosEspeciales &&
                !esSuperadmin(usuario)
            ) {
                await cargarCatalogoPermisos();
            }
        };
    // ==========================================
    // CERRAR ACCESOS ESPECIALES
    // ==========================================
    const cerrarModalAccesos = () => {
        if (
            guardandoAcceso ||
            revocandoAcceso
        ) {
            return;
        }
        setModalAccesos(false);
        setUsuarioAccesos(null);
        setAccesosEspeciales([]);
        setCatalogoPermisos([]);
        setErrorAccesos("");
        setMostrarFormularioAcceso(false);
        setFechaExacta(false);
        setPeriodoExacto("PM");
        setFormularioAcceso({
            permiso_id: "",
            tipo: "TEMPORAL",
            fecha_inicio: "",
            fecha_fin: "",
            motivo: ""
        });
    };
    // ==========================================
    // CAMBIAR FORMULARIO DE ACCESO
    // ==========================================
    const manejarCambioAcceso = (e) => {
        const {
            name,
            value
        } = e.target;
        setFormularioAcceso(
            (actual) => {
                if (
                    name === "tipo" &&
                    value === "PERMANENTE"
                ) {
                    return {
                        ...actual,
                        tipo: value,
                        fecha_fin: ""
                    };
                }
                return {
                    ...actual,
                    [name]: value
                };
            }
        );
    };
    // ==========================================
    // OTORGAR ACCESO ESPECIAL
    // ==========================================
    const otorgarAccesoEspecial =
        async (e) => {
            e.preventDefault();
            if (
                !usuarioAccesos ||
                !puedeOtorgarAccesosEspeciales
            ) {
                return;
            }
            if (
                esSuperadmin(usuarioAccesos)
            ) {
                setErrorAccesos(
                    "No se administran permisos especiales del Superadministrador"
                );
                return;
            }
            if (
                !formularioAcceso.permiso_id
            ) {
                setErrorAccesos(
                    "Selecciona un permiso"
                );
                return;
            }
            if (
                formularioAcceso.motivo
                    .trim()
                    .length < 3
            ) {
                setErrorAccesos(
                    "Debes indicar el motivo del acceso especial"
                );
                return;
            }
            if (
                formularioAcceso.tipo ===
                    "TEMPORAL" &&
                (fechaExacta ? (!formularioAcceso.fecha_fin || !Number.isFinite(new Date(formularioAcceso.fecha_fin).getTime()) || new Date(formularioAcceso.fecha_fin).getTime() <= Date.now()) : !duracionValida)
            ) {
                setErrorAccesos(
                    "Selecciona una duración válida o una fecha de finalización"
                );
                return;
            }
            try {
                setGuardandoAcceso(true);
                setErrorAccesos("");
                const token =
                    obtenerToken();
                const cuerpo = {
                    permiso_id:
                        Number(
                            formularioAcceso
                                .permiso_id
                        ),
                    tipo:
                        formularioAcceso.tipo,
                    motivo:
                        formularioAcceso.motivo
                            .trim()
                };
                if (
                    formularioAcceso.fecha_inicio
                ) {
                    cuerpo.fecha_inicio =
                        formularioAcceso
                            .fecha_inicio;
                }
                if (
                    formularioAcceso.tipo ===
                    "TEMPORAL"
                ) {
                    const inicio = formularioAcceso.fecha_inicio
                        ? new Date(formularioAcceso.fecha_inicio) : new Date();
                    cuerpo.fecha_fin = fechaExacta
                        ? formularioAcceso.fecha_fin
                        : fechaLocalInput(new Date(inicio.getTime() + minutosDuracion * 60000));
                }
                const respuesta =
                    await fetch(
                        `${API_URL}/usuarios/${usuarioAccesos.id}/permisos-especiales`,
                        {
                            method: "POST",
                            headers: {
                                "Content-Type":
                                    "application/json",
                                Authorization:
                                    `Bearer ${token}`
                            },
                            body:
                                JSON.stringify(
                                    cuerpo
                                )
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No se pudo otorgar el acceso especial"
                    );
                }
                setFormularioAcceso({
                    permiso_id: "",
                    tipo: "TEMPORAL",
                    fecha_inicio: "",
                    fecha_fin: "",
                    motivo: ""
                });
                setMostrarFormularioAcceso(
                    false
                );
                setFechaExacta(false);
                setPeriodoExacto("PM");
                await cargarAccesosEspeciales(
                    usuarioAccesos.id
                );
                mostrarAviso(
                    datos.mensaje ||
                    "Acceso especial otorgado correctamente"
                );
            } catch (error) {
                console.error(
                    "Error otorgando acceso especial:",
                    error
                );
                setErrorAccesos(
                    error.message
                );
            } finally {
                setGuardandoAcceso(false);
            }
        };
    // ==========================================
    // ABRIR REVOCACIÓN
    // ==========================================
    const abrirModalRevocarAcceso =
        (acceso) => {
            if (
                !puedeRevocarAccesosEspeciales
            ) {
                return;
            }
            setAccesoRevocar(acceso);
            setMotivoRevocacion("");
            setErrorRevocacion("");
            setModalRevocarAcceso(true);
        };
    // ==========================================
    // CERRAR REVOCACIÓN
    // ==========================================
    const cerrarModalRevocarAcceso =
        () => {
            if (revocandoAcceso) {
                return;
            }
            setModalRevocarAcceso(false);
            setAccesoRevocar(null);
            setMotivoRevocacion("");
            setErrorRevocacion("");
        };
    // ==========================================
    // REVOCAR ACCESO
    // ==========================================
    const confirmarRevocacionAcceso =
        async () => {
            if (
                !usuarioAccesos ||
                !accesoRevocar
            ) {
                return;
            }
            if (
                motivoRevocacion
                    .trim()
                    .length < 3
            ) {
                setErrorRevocacion(
                    "Debes indicar el motivo de la revocación"
                );
                return;
            }
            try {
                setRevocandoAcceso(true);
                setErrorRevocacion("");
                const token =
                    obtenerToken();
                const respuesta =
                    await fetch(
                        `${API_URL}/usuarios/${usuarioAccesos.id}/permisos-especiales/${accesoRevocar.id}/revocar`,
                        {
                            method: "PATCH",
                            headers: {
                                "Content-Type":
                                    "application/json",
                                Authorization:
                                    `Bearer ${token}`
                            },
                            body:
                                JSON.stringify({
                                    motivo_revocacion:
                                        motivoRevocacion
                                            .trim()
                                })
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No se pudo revocar el acceso especial"
                    );
                }
                setModalRevocarAcceso(
                    false
                );
                setAccesoRevocar(null);
                setMotivoRevocacion("");
                await cargarAccesosEspeciales(
                    usuarioAccesos.id
                );
                mostrarAviso(
                    datos.mensaje ||
                    "Acceso especial revocado correctamente"
                );
            } catch (error) {
                console.error(
                    "Error revocando acceso especial:",
                    error
                );
                setErrorRevocacion(
                    error.message
                );
            } finally {
                setRevocandoAcceso(false);
            }
        };
    // ==========================================
    // PERMISOS DISPONIBLES PARA EL SELECT
    // ==========================================
    const permisosDisponibles =
        useMemo(() => {
            const permisosNoDisponibles =
                new Set(
                    accesosEspeciales
                        .filter(
                            (acceso) =>
                                acceso.estado_acceso ===
                                    "ACTIVO" ||
                                acceso.estado_acceso ===
                                    "PROGRAMADO"
                        )
                        .map(
                            (acceso) =>
                                Number(
                                    acceso.permiso_id
                                )
                        )
                );
            return catalogoPermisos.filter(
                (permiso) =>
                    !permisosNoDisponibles.has(
                        Number(permiso.id)
                    )
            );
        }, [
            catalogoPermisos,
            accesosEspeciales
        ]);
    // ==========================================
    // FILTRAR USUARIOS
    // ==========================================
    const usuariosFiltrados =
        useMemo(() => {
            const texto =
                busqueda
                    .trim()
                    .toLowerCase();
            if (!texto) {
                return usuarios;
            }
            return usuarios.filter(
                (usuario) => {
                    const contenido = [
                        usuario.nombre_mostrar,
                        usuario.username,
                        usuario.email,
                        usuario.roles,
                        usuario.estado
                    ]
                        .filter(Boolean)
                        .join(" ")
                        .toLowerCase();
                    return contenido.includes(
                        texto
                    );
                }
            );
        }, [
            usuarios,
            busqueda
        ]);
    // ==========================================
    // PAGINACIÓN
    // ==========================================
    const totalPaginas =
        Math.max(
            1,
            Math.ceil(
                usuariosFiltrados.length /
                registrosPorPagina
            )
        );
    useEffect(() => {
        if (
            paginaActual >
            totalPaginas
        ) {
            setPaginaActual(
                totalPaginas
            );
        }
    }, [
        paginaActual,
        totalPaginas
    ]);
    const indiceInicial =
        (paginaActual - 1) *
        registrosPorPagina;
    const usuariosPaginados =
        usuariosFiltrados.slice(
            indiceInicial,
            indiceInicial +
                registrosPorPagina
        );
    const cambiarBusqueda = (e) => {
        setBusqueda(
            e.target.value
        );
        setPaginaActual(1);
    };
    const cambiarRegistrosPorPagina =
        (e) => {
            setRegistrosPorPagina(
                Number(
                    e.target.value
                )
            );
            setPaginaActual(1);
        };
    // ==========================================
    // CLASE DEL ESTADO DE ACCESO
    // ==========================================
    const claseEstadoAcceso =
        (estado) => {
            switch (estado) {
                case "ACTIVO":
                    return "activo";
                case "PROGRAMADO":
                    return "programado";
                case "EXPIRADO":
                    return "expirado";
                case "REVOCADO":
                    return "revocado";
                default:
                    return "";
            }
        };
            // ==========================================
    // INTERFAZ
    // ==========================================
    return (
        <section className="usuarios-page">
            {/* ======================================
                AVISO
            ====================================== */}
            {aviso.visible && (
                <div
                    className={`usuario-aviso ${aviso.tipo}`}
                >
                    {aviso.mensaje}
                </div>
            )}
            {/* ======================================
                ENCABEZADO
            ====================================== */}
            <div className="usuarios-header">
                <div>
                    <h1>
                        Administración de usuarios
                    </h1>
                    <p>
                        Gestiona las cuentas de acceso,
                        roles y permisos del sistema.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn-nuevo-usuario saga-btn saga-btn-primary"
                    onClick={abrirModalNuevoUsuario}
                >
                    + Nuevo usuario
                </button>
            </div>
            {/* ======================================
                CONTENEDOR PRINCIPAL
            ====================================== */}
            <div className="usuarios-card">
                {/* ==================================
                    CONTROLES
                ================================== */}
                <div className="usuarios-controles">
                    <div className="usuarios-buscador saga-search">
                        <span>
                            🔍
                        </span>
                        <input
                            type="text"
                            placeholder="Buscar usuario..."
                            value={busqueda}
                            onChange={cambiarBusqueda}
                        />
                    </div>
                    <div className="usuarios-registros">
                        <label>
                            Mostrar
                        </label>
                        <select
                            value={registrosPorPagina}
                            onChange={
                                cambiarRegistrosPorPagina
                            }
                        >
                            <option value={5}>
                                5
                            </option>
                            <option value={10}>
                                10
                            </option>
                            <option value={25}>
                                25
                            </option>
                            <option value={50}>
                                50
                            </option>
                        </select>
                        <span>
                            registros
                        </span>
                    </div>
                </div>
                {/* ==================================
                    ERROR GENERAL
                ================================== */}
                {error && (
                    <div className="usuarios-error">
                        {error}
                    </div>
                )}
                {/* ==================================
                    TABLA
                ================================== */}
                <div className="usuarios-tabla-wrapper saga-table-container">
                    <table className="usuarios-tabla saga-table">
                        <thead>
                            <tr>
                                <th>
                                    Nombre
                                </th>
                                <th>
                                    Usuario
                                </th>
                                <th>
                                    Correo
                                </th>
                                <th>
                                    Rol
                                </th>
                                <th>
                                    Estado
                                </th>
                                <th>
                                    Último acceso
                                </th>
                                <th>
                                    Acciones
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {cargando ? (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="usuarios-tabla-mensaje"
                                    >
                                        Cargando usuarios...
                                    </td>
                                </tr>
                            ) : usuariosPaginados.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan="7"
                                        className="usuarios-tabla-mensaje"
                                    >
                                        No se encontraron usuarios.
                                    </td>
                                </tr>
                            ) : (
                                usuariosPaginados.map(
                                    (usuario) => (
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
                                                    <span>
                                                        {
                                                            usuario.nombre_mostrar ||
                                                            "Sin nombre"
                                                        }
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <strong>
                                                    {usuario.username}
                                                </strong>
                                            </td>
                                            <td>
                                                {usuario.email || "—"}
                                            </td>
                                            <td>
                                                <span className="usuario-rol">
                                                    {
                                                        usuario.roles ||
                                                        usuario.rol_nombre ||
                                                        "Sin rol"
                                                    }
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
                                            <td>
                                                {formatearFecha(
                                                    usuario.ultimo_login_at
                                                )}
                                            </td>
                                            <td>
                                                <div className="usuarios-acciones">
                                                    {/* VER */}
                                                    <button
                                                        type="button"
                                                        className="btn-accion btn-ver saga-btn-action saga-btn-view"
                                                        title="Ver usuario"
                                                        onClick={() =>
                                                            abrirModalVer(
                                                                usuario
                                                            )
                                                        }
                                                    >
                                                        👁
                                                    </button>
                                                    {/* EDITAR */}
                                                    <button
                                                        type="button"
                                                        className="btn-accion btn-editar saga-btn-action saga-btn-edit"
                                                        title="Editar usuario"
                                                        onClick={() =>
                                                            abrirModalEditar(
                                                                usuario
                                                            )
                                                        }
                                                    >
                                                        ✏️
                                                    </button>
                                                    {/* CONTRASEÑA */}
                                                    <button
                                                        type="button"
                                                        className="btn-accion btn-password saga-btn-action saga-btn-password"
                                                        title="Restablecer contraseña"
                                                        onClick={() =>
                                                            abrirModalPassword(
                                                                usuario
                                                            )
                                                        }
                                                    >
                                                        🔑
                                                    </button>
                                                    {/* ESTADO */}
                                                    <button
                                                        type="button"
                                                        className="btn-accion btn-estado saga-btn-action saga-btn-state"
                                                        title={
                                                            usuario.estado ===
                                                            "ACTIVO"
                                                                ? "Desactivar usuario"
                                                                : "Activar usuario"
                                                        }
                                                        onClick={() =>
                                                            abrirModalEstado(
                                                                usuario
                                                            )
                                                        }
                                                    >
                                                        {usuario.estado ===
                                                        "ACTIVO"
                                                            ? "◉"
                                                            : "✓"}
                                                    </button>
                                                    {/* HISTORIAL GENERAL */}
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
                                                     {/* ACCESOS ESPECIALES */}
                                                    {puedeVerAccesosEspeciales &&
                                                        !esSuperadmin(usuario) && (
                                                            <button
                                                                type="button"
                                                                className="btn-accion btn-accesos saga-btn-action saga-btn-access"
                                                                title="Accesos especiales"
                                                                onClick={() =>
                                                                    abrirModalAccesos(
                                                                        usuario
                                                                    )
                                                                }
                                                            >
                                                                🛡️
                                                            </button>
                                                        )}
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                )
                            )}
                        </tbody>
                    </table>
                </div>
                {/* ==================================
                    PAGINACIÓN
                ================================== */}
                <div className="usuarios-paginacion">
                    <div className="usuarios-paginacion-info">
                        Mostrando{" "}
                        {usuariosFiltrados.length === 0
                            ? 0
                            : indiceInicial + 1}
                        {" "}a{" "}
                        {Math.min(
                            indiceInicial +
                                registrosPorPagina,
                            usuariosFiltrados.length
                        )}
                        {" "}de{" "}
                        {usuariosFiltrados.length}
                        {" "}usuarios
                    </div>
                    <div className="usuarios-paginacion-botones">
                        <button
                            type="button"
                            disabled={
                                paginaActual <= 1
                            }
                            onClick={() =>
                                setPaginaActual(
                                    (actual) =>
                                        Math.max(
                                            1,
                                            actual - 1
                                        )
                                )
                            }
                        >
                            ‹
                        </button>
                        <span>
                            Página {paginaActual} de{" "}
                            {totalPaginas}
                        </span>
                        <button
                            type="button"
                            disabled={
                                paginaActual >=
                                totalPaginas
                            }
                            onClick={() =>
                                setPaginaActual(
                                    (actual) =>
                                        Math.min(
                                            totalPaginas,
                                            actual + 1
                                        )
                                )
                            }
                        >
                            ›
                        </button>
                    </div>
                </div>
            </div>
            {/* ==========================================
                MODAL NUEVO USUARIO
            ========================================== */}
            {modalAbierto && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalNuevoUsuario();
                        }
                    }}
                >
                    <div
                        className="usuario-modal"
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="usuario-modal-header">
                            <div>
                                <h2>
                                    Nuevo usuario
                                </h2>
                                <p>
                                    Crea una nueva cuenta
                                    de acceso al sistema.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="usuario-modal-cerrar saga-btn-close"
                                onClick={
                                    cerrarModalNuevoUsuario
                                }
                                disabled={guardando}
                            >
                                ×
                            </button>
                        </div>
                        <form
                            className="usuario-form"
                            onSubmit={crearNuevoUsuario}
                            noValidate
                        >
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="nombre_mostrar">
                                    Nombre para mostrar
                                </label>
                                <input
                                    id="nombre_mostrar"
                                    name="nombre_mostrar"
                                    type="text"
                                    value={
                                        nuevoUsuario.nombre_mostrar
                                    }
                                    onChange={
                                        manejarCambioNuevoUsuario
                                    }
                                    disabled={guardando}
                                    required
                                />
                            </div>
                            <div className="usuario-form-row saga-form-row">
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="username">
                                        Usuario
                                    </label>
                                    <input
                                        id="username"
                                        name="username"
                                        type="text"
                                        value={
                                            nuevoUsuario.username
                                        }
                                        onChange={
                                            manejarCambioNuevoUsuario
                                        }
                                        disabled={guardando}
                                        autoComplete="off"
                                        required
                                    />
                                </div>
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="email">
                                        Correo
                                    </label>
                                    <input
                                        id="email"
                                        name="email"
                                        type="email"
                                        value={
                                            nuevoUsuario.email
                                        }
                                        onChange={
                                            manejarCambioNuevoUsuario
                                        }
                                        disabled={guardando}
                                    />
                                </div>
                            </div>
                            <div className="usuario-form-row saga-form-row">
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="rol_id">
                                        Rol
                                    </label>
                                    <select
                                        id="rol_id"
                                        name="rol_id"
                                        value={
                                            nuevoUsuario.rol_id
                                        }
                                        onChange={
                                            manejarCambioNuevoUsuario
                                        }
                                        disabled={guardando}
                                        required
                                    >
                                        <option value="">
                                            Selecciona un rol
                                        </option>
                                        {roles.map(
                                            (rol) => (
                                                <option
                                                    key={rol.id}
                                                    value={rol.id}
                                                >
                                                    {rol.nombre}
                                                </option>
                                            )
                                        )}
                                    </select>
                                </div>
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="estado">
                                        Estado
                                    </label>
                                    <select
                                        id="estado"
                                        name="estado"
                                        value={
                                            nuevoUsuario.estado
                                        }
                                        onChange={
                                            manejarCambioNuevoUsuario
                                        }
                                        disabled={guardando}
                                    >
                                        <option value="ACTIVO">
                                            Activo
                                        </option>
                                        <option value="INACTIVO">
                                            Inactivo
                                        </option>
                                        <option value="BLOQUEADO">
                                            Bloqueado
                                        </option>
                                    </select>
                                </div>
                            </div>
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="password">
                                    Contraseña
                                </label>
                                <div className="usuario-password">
                                    <input
                                        id="password"
                                        name="password"
                                        type={
                                            mostrarPassword
                                                ? "text"
                                                : "password"
                                        }
                                        value={
                                            nuevoUsuario.password
                                        }
                                        onChange={
                                            manejarCambioNuevoUsuario
                                        }
                                        disabled={guardando}
                                        minLength={8}
                                        autoComplete="new-password"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setMostrarPassword(
                                                !mostrarPassword
                                            )
                                        }
                                        disabled={guardando}
                                    >
                                        {mostrarPassword
                                            ? "Ocultar"
                                            : "Mostrar"}
                                    </button>
                                </div>
                            </div>
                            {errorFormulario && (
                                <div className="usuario-form-error saga-form-error">
                                    {errorFormulario}
                                </div>
                            )}
                            <div className="usuario-modal-actions">
                                <button
                                    type="button"
                                    className="btn-cancelar saga-btn saga-btn-secondary"
                                    onClick={
                                        cerrarModalNuevoUsuario
                                    }
                                    disabled={guardando}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn-crear saga-btn saga-btn-primary"
                                    disabled={
                                        guardando ||
                                        !nuevoUsuario.nombre_mostrar.trim() ||
                                        !nuevoUsuario.username.trim() ||
                                        !nuevoUsuario.rol_id ||
                                        nuevoUsuario.password.length < 8
                                    }
                                >
                                    {guardando
                                        ? "Guardando..."
                                        : "Crear usuario"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* ==========================================
                MODAL VER USUARIO
            ========================================== */}
            {modalVer && usuarioVer && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalVer();
                        }
                    }}
                >
                    <div className="usuario-modal usuario-modal-ver">
                        <div className="usuario-modal-header">
                            <div>
                                <h2>
                                    Información del usuario
                                </h2>
                                <p>
                                    Datos generales de la
                                    cuenta seleccionada.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="usuario-modal-cerrar saga-btn-close"
                                onClick={cerrarModalVer}
                            >
                                ×
                            </button>
                        </div>
                        <div className="usuario-ver-contenido">
                            <div className="usuario-ver-avatar">
                                {(
                                    usuarioVer.nombre_mostrar ||
                                    usuarioVer.username ||
                                    "U"
                                )
                                    .charAt(0)
                                    .toUpperCase()}
                            </div>
                            <h3>
                                {usuarioVer.nombre_mostrar}
                            </h3>
                            <span className="usuario-ver-username">
                                @{usuarioVer.username}
                            </span>
                            <div className="usuario-ver-grid">
                                <div>
                                    <span>
                                        Correo
                                    </span>
                                    <strong>
                                        {usuarioVer.email || "—"}
                                    </strong>
                                </div>
                                <div>
                                    <span>
                                        Rol
                                    </span>
                                    <strong>
                                        {
                                            usuarioVer.roles ||
                                            usuarioVer.rol_nombre ||
                                            "Sin rol"
                                        }
                                    </strong>
                                </div>
                                <div>
                                    <span>
                                        Estado
                                    </span>
                                    <strong>
                                        {usuarioVer.estado}
                                    </strong>
                                </div>
                                <div>
                                    <span>
                                        Último acceso
                                    </span>
                                    <strong>
                                        {formatearFecha(
                                            usuarioVer.ultimo_login_at
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <span>
                                        Creado
                                    </span>
                                    <strong>
                                        {formatearFecha(
                                            usuarioVer.created_at
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <span>
                                        Acceso a todas las zonas
                                    </span>
                                    <strong>
                                        {usuarioVer.acceso_todas_zonas
                                            ? "Sí"
                                            : "No"}
                                    </strong>
                                </div>
                            </div>
                        </div>
                        <div className="usuario-modal-actions">
                            <button
                                type="button"
                                className="btn-cancelar saga-btn saga-btn-secondary"
                                onClick={cerrarModalVer}
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* ==========================================
                MODAL EDITAR USUARIO
            ========================================== */}
            {modalEditar && usuarioEditando && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalEditar();
                        }
                    }}
                >
                    <div className="usuario-modal">
                        <div className="usuario-modal-header">
                            <div>
                                <h2>
                                    Editar usuario
                                </h2>
                                <p>
                                    Modifica la información
                                    de la cuenta.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="usuario-modal-cerrar saga-btn-close"
                                onClick={cerrarModalEditar}
                                disabled={guardandoEdicion}
                            >
                                ×
                            </button>
                        </div>
                        <form
                            className="usuario-form"
                            onSubmit={
                                guardarEdicionUsuario
                            }
                            noValidate
                        >
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="editar_nombre_mostrar">
                                    Nombre para mostrar
                                </label>
                                <input
                                    id="editar_nombre_mostrar"
                                    name="nombre_mostrar"
                                    type="text"
                                    value={
                                        usuarioEdicion.nombre_mostrar
                                    }
                                    onChange={
                                        manejarCambioEdicion
                                    }
                                    disabled={
                                        guardandoEdicion
                                    }
                                    required
                                />
                            </div>
                            <div className="usuario-form-row saga-form-row">
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="editar_username">
                                        Usuario
                                    </label>
                                    <input
                                        id="editar_username"
                                        name="username"
                                        type="text"
                                        value={
                                            usuarioEdicion.username
                                        }
                                        onChange={
                                            manejarCambioEdicion
                                        }
                                        disabled={
                                            guardandoEdicion
                                        }
                                        required
                                    />
                                </div>
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="editar_email">
                                        Correo
                                    </label>
                                    <input
                                        id="editar_email"
                                        name="email"
                                        type="email"
                                        value={
                                            usuarioEdicion.email
                                        }
                                        onChange={
                                            manejarCambioEdicion
                                        }
                                        disabled={
                                            guardandoEdicion
                                        }
                                    />
                                </div>
                            </div>
                            <div className="usuario-form-row saga-form-row">
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="editar_rol_id">
                                        Rol
                                    </label>
                                    <select
                                        id="editar_rol_id"
                                        name="rol_id"
                                        value={
                                            usuarioEdicion.rol_id
                                        }
                                        onChange={
                                            manejarCambioEdicion
                                        }
                                        disabled={
                                            guardandoEdicion
                                        }
                                        required
                                    >
                                        <option value="">
                                            Selecciona un rol
                                        </option>
                                        {roles.map(
                                            (rol) => (
                                                <option
                                                    key={rol.id}
                                                    value={rol.id}
                                                >
                                                    {rol.nombre}
                                                </option>
                                            )
                                        )}
                                    </select>
                                </div>
                                <div className="usuario-form-group saga-form-group">
                                    <label htmlFor="editar_estado">
                                        Estado
                                    </label>
                                    <select
                                        id="editar_estado"
                                        name="estado"
                                        value={
                                            usuarioEdicion.estado
                                        }
                                        onChange={
                                            manejarCambioEdicion
                                        }
                                        disabled={
                                            guardandoEdicion
                                        }
                                    >
                                        <option value="ACTIVO">
                                            Activo
                                        </option>
                                        <option value="INACTIVO">
                                            Inactivo
                                        </option>
                                        <option value="BLOQUEADO">
                                            Bloqueado
                                        </option>
                                    </select>
                                </div>
                            </div>
                            {errorEdicion && (
                                <div className="usuario-form-error saga-form-error">
                                    {errorEdicion}
                                </div>
                            )}
                            <div className="usuario-modal-actions">
                                <button
                                    type="button"
                                    className="btn-cancelar saga-btn saga-btn-secondary"
                                    onClick={cerrarModalEditar}
                                    disabled={
                                        guardandoEdicion
                                    }
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn-crear saga-btn saga-btn-primary"
                                    disabled={
                                        guardandoEdicion ||
                                        !usuarioEdicion.nombre_mostrar.trim() ||
                                        !usuarioEdicion.username.trim() ||
                                        !usuarioEdicion.rol_id
                                    }
                                >
                                    {guardandoEdicion
                                        ? "Guardando..."
                                        : "Guardar cambios"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* ==========================================
                MODAL RESTABLECER CONTRASEÑA
            ========================================== */}
            {modalPassword && usuarioPassword && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalPassword();
                        }
                    }}
                >
                    <div className="usuario-modal">
                        <div className="usuario-modal-header">
                            <div>
                                <h2>
                                    Restablecer contraseña
                                </h2>
                                <p>
                                    Nueva contraseña para{" "}
                                    <strong>
                                        {usuarioPassword.username}
                                    </strong>.
                                </p>
                            </div>
                            <button
                                type="button"
                                className="usuario-modal-cerrar saga-btn-close"
                                onClick={
                                    cerrarModalPassword
                                }
                                disabled={
                                    guardandoPassword
                                }
                            >
                                ×
                            </button>
                        </div>
                        <form
                            className="usuario-form"
                            onSubmit={
                                guardarNuevaPassword
                            }
                            noValidate
                        >
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="nueva_password">
                                    Nueva contraseña
                                </label>
                                <div className="usuario-password">
                                    <input
                                        id="nueva_password"
                                        name="password"
                                        type={
                                            mostrarNuevaPassword
                                                ? "text"
                                                : "password"
                                        }
                                        value={
                                            formPassword.password
                                        }
                                        onChange={
                                            manejarCambioPassword
                                        }
                                        disabled={
                                            guardandoPassword
                                        }
                                        minLength={8}
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setMostrarNuevaPassword(
                                                !mostrarNuevaPassword
                                            )
                                        }
                                    >
                                        {mostrarNuevaPassword
                                            ? "Ocultar"
                                            : "Mostrar"}
                                    </button>
                                </div>
                            </div>
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="confirmar_password">
                                    Confirmar contraseña
                                </label>
                                <div className="usuario-password">
                                    <input
                                        id="confirmar_password"
                                        name="confirmarPassword"
                                        type={
                                            mostrarConfirmarPassword
                                                ? "text"
                                                : "password"
                                        }
                                        value={
                                            formPassword.confirmarPassword
                                        }
                                        onChange={
                                            manejarCambioPassword
                                        }
                                        disabled={
                                            guardandoPassword
                                        }
                                        minLength={8}
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setMostrarConfirmarPassword(
                                                !mostrarConfirmarPassword
                                            )
                                        }
                                    >
                                        {mostrarConfirmarPassword
                                            ? "Ocultar"
                                            : "Mostrar"}
                                    </button>
                                </div>
                            </div>
                            {errorPassword && (
                                <div className="usuario-form-error saga-form-error">
                                    {errorPassword}
                                </div>
                            )}
                            <div className="usuario-modal-actions">
                                <button
                                    type="button"
                                    className="btn-cancelar saga-btn saga-btn-secondary"
                                    onClick={
                                        cerrarModalPassword
                                    }
                                    disabled={
                                        guardandoPassword
                                    }
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="btn-crear saga-btn saga-btn-primary"
                                    disabled={
                                        guardandoPassword ||
                                        formPassword.password.length < 8 ||
                                        formPassword.confirmarPassword.length < 8
                                    }
                                >
                                    {guardandoPassword
                                        ? "Restableciendo..."
                                        : "Restablecer contraseña"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* ==========================================
                MODAL ACTIVAR / DESACTIVAR
            ========================================== */}
            {modalEstado && usuarioEstado && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalEstado();
                        }
                    }}
                >
                    <div className="modal-estado">
                        <div
                            className={
                                usuarioEstado.estado === "ACTIVO"
                                    ? "modal-estado-icono desactivar"
                                    : "modal-estado-icono activar"
                            }
                        >
                            {usuarioEstado.estado === "ACTIVO"
                                ? "!"
                                : "✓"}
                        </div>
                        <h2>
                            {usuarioEstado.estado === "ACTIVO"
                                ? "Desactivar usuario"
                                : "Activar usuario"}
                        </h2>
                        <p>
                            ¿Estás seguro de que deseas{" "}
                            {usuarioEstado.estado === "ACTIVO"
                                ? "desactivar"
                                : "activar"}{" "}
                            al usuario{" "}
                            <strong>
                                {usuarioEstado.username}
                            </strong>
                            ?
                        </p>
                        {usuarioEstado.estado === "ACTIVO" ? (
                            <div className="modal-estado-advertencia">
                                El usuario no podrá iniciar
                                sesión mientras permanezca
                                inactivo.
                            </div>
                        ) : (
                            <div className="modal-estado-informacion">
                                El usuario podrá volver a
                                iniciar sesión en el sistema.
                            </div>
                        )}
                        {errorEstado && (
                            <div className="modal-estado-error">
                                {errorEstado}
                            </div>
                        )}
                        <div className="modal-estado-acciones">
                            <button
                                type="button"
                                className="btn-cancelar-estado saga-btn saga-btn-secondary"
                                onClick={
                                    cerrarModalEstado
                                }
                                disabled={
                                    cambiandoEstado
                                }
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className={
                                    usuarioEstado.estado === "ACTIVO"
                                        ? "btn-desactivar"
                                        : "btn-activar"
                                }
                                onClick={
                                    cambiarEstadoUsuario
                                }
                                disabled={
                                    cambiandoEstado
                                }
                            >
                                {cambiandoEstado
                                    ? "Procesando..."
                                    : usuarioEstado.estado === "ACTIVO"
                                        ? "Desactivar cuenta"
                                        : "Activar cuenta"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

{/* ==========================================
    MODAL HISTORIAL GENERAL
========================================== */}

{modalHistorialAbierto && usuarioParaHistorial && (
    <HistorialUsuario
        usuario={usuarioParaHistorial}
        onCerrar={cerrarHistorialGeneral}
    />
)}

            {/* ==========================================
                MODAL ACCESOS ESPECIALES
            ========================================== */}
            {modalAccesos && usuarioAccesos && (
                <div
                    className="usuario-modal-overlay saga-modal-overlay"
                    onMouseDown={(e) => {
                        if (
                            e.target ===
                            e.currentTarget
                        ) {
                            cerrarModalAccesos();
                        }
                    }}
                >
                    <div className="modal-accesos-especiales">
                        {/* ==============================
                            HEADER
                        ============================== */}
                        <div className="usuario-modal-header">
                            <div>
                                <h2>
                                    🛡️ Accesos especiales
                                </h2>
                                <p>
                                    Usuario:{" "}
                                    <strong>
                                        {usuarioAccesos.username}
                                    </strong>
                                </p>
                            </div>
                            <button
                                type="button"
                                className="usuario-modal-cerrar saga-btn-close"
                                onClick={
                                    cerrarModalAccesos
                                }
                                disabled={
                                    guardandoAcceso ||
                                    revocandoAcceso
                                }
                            >
                                ×
                            </button>
                        </div>
                        {/* ==============================
                            INFORMACIÓN DEL USUARIO
                        ============================== */}
                        <div className="accesos-usuario-info">
                            <div>
                                <span>
                                    Nombre
                                </span>
                                <strong>
                                    {
                                        usuarioAccesos.nombre_mostrar
                                    }
                                </strong>
                            </div>
                            <div>
                                <span>
                                    Rol
                                </span>
                                <strong>
                                    {
                                        usuarioAccesos.roles ||
                                        usuarioAccesos.rol_nombre ||
                                        "Sin rol"
                                    }
                                </strong>
                            </div>
                            <div>
                                <span>
                                    Estado
                                </span>
                                <strong>
                                    {
                                        usuarioAccesos.estado
                                    }
                                </strong>
                            </div>
                        </div>
                        {/* ==============================
                            SUPERADMIN
                        ============================== */}
                        {esSuperadmin(usuarioAccesos) && (
                            <div className="accesos-protegido">
                                Los permisos especiales del
                                Superadministrador no pueden
                                administrarse.
                            </div>
                        )}
                        {/* ==============================
                            BOTÓN OTORGAR
                        ============================== */}
                        {!esSuperadmin(usuarioAccesos) &&
                            puedeOtorgarAccesosEspeciales && (
                                <div className="accesos-toolbar">
                                    <button
                                        type="button"
                                        className="btn-nuevo-acceso saga-btn saga-btn-purple"
                                        onClick={() => {
                                            setErrorAccesos("");
                                            if (!mostrarFormularioAcceso) {
                                                setFechaExacta(false);
                                                setPeriodoExacto("PM");
                                                setDuracionAcceso("15");
                                                setUnidadAcceso("minutos");
                                                setFormularioAcceso({ permiso_id: "", tipo: "TEMPORAL", fecha_inicio: "", fecha_fin: "", motivo: "" });
                                            }
                                            setMostrarFormularioAcceso(actual => !actual);
                                        }}
                                        disabled={
                                            guardandoAcceso
                                        }
                                    >
                                        {mostrarFormularioAcceso
                                            ? "Cancelar nuevo acceso"
                                            : "+ Otorgar acceso"}
                                    </button>
                                </div>
                            )}
                        {/* ==============================
                            FORMULARIO OTORGAR
                        ============================== */}
                        {mostrarFormularioAcceso &&
                            puedeOtorgarAccesosEspeciales &&
                            !esSuperadmin(usuarioAccesos) && (
                                <form
                                    className="acceso-formulario"
                                    onSubmit={
                                        otorgarAccesoEspecial
                                    }
                                >
                                    <h3>
                                        Nuevo acceso especial
                                    </h3>
                                    <div className="usuario-form-group saga-form-group">
                                        <label htmlFor="permiso_especial">
                                            Permiso
                                        </label>
                                        <select
                                            id="permiso_especial"
                                            name="permiso_id"
                                            value={
                                                formularioAcceso.permiso_id
                                            }
                                            onChange={
                                                manejarCambioAcceso
                                            }
                                            disabled={
                                                guardandoAcceso ||
                                                cargandoCatalogo
                                            }
                                            required
                                        >
                                            <option value="">
                                                {cargandoCatalogo
                                                    ? "Cargando permisos..."
                                                    : "Selecciona un permiso"}
                                            </option>
                                            {permisosDisponibles.map(
                                                (permiso) => (
                                                    <option
                                                        key={
                                                            permiso.id
                                                        }
                                                        value={
                                                            permiso.id
                                                        }
                                                    >
                                                        {permiso.modulo}
                                                        {" — "}
                                                        {permiso.descripcion}
                                                        {" ("}
                                                        {permiso.codigo}
                                                        {")"}
                                                    </option>
                                                )
                                            )}
                                        </select>
                                    </div>
                                     <div className="usuario-form-group saga-form-group">
                                         <label htmlFor="tipo_acceso">Tipo de acceso</label>
                                         <select id="tipo_acceso" name="tipo"
                                             value={formularioAcceso.tipo}
                                             onChange={manejarCambioAcceso} disabled={guardandoAcceso}>
                                             <option value="TEMPORAL">Temporal</option>
                                             <option value="PERMANENTE">Permanente</option>
                                         </select>
                                     </div>
                                     {formularioAcceso.tipo === "TEMPORAL" && (
                                         <div className="usuario-form-group saga-form-group">
                                             <label>¿Durante cuánto tiempo tendrá acceso?</label>
                                             <div className="saga-duracion-grupo">
                                                 <div className="saga-duracion-opciones">
                                                     {[
                                                         { valor: "2", unidad: "minutos", texto: "2 min" },
                                                         { valor: "15", unidad: "minutos", texto: "15 min" },
                                                         { valor: "30", unidad: "minutos", texto: "30 min" },
                                                         { valor: "1", unidad: "horas", texto: "1 hora" }
                                                     ].map(opcion => (
                                                         <button key={opcion.texto} type="button"
                                                             className={`saga-duracion-chip ${!fechaExacta && duracionAcceso === opcion.valor && unidadAcceso === opcion.unidad ? "seleccionado" : ""}`}
                                                             aria-pressed={!fechaExacta && duracionAcceso === opcion.valor && unidadAcceso === opcion.unidad}
                                                             disabled={guardandoAcceso}
                                                             onClick={() => { setFechaExacta(false); setDuracionAcceso(opcion.valor); setUnidadAcceso(opcion.unidad); }}>
                                                             {opcion.texto}
                                                         </button>
                                                     ))}
                                                 </div>
                                                 <div className="saga-duracion-personalizada">
                                                     <input type="number" min="1" max="365" step="1"
                                                         aria-label="Cantidad de duración" value={duracionAcceso}
                                                         disabled={guardandoAcceso || fechaExacta}
                                                         onChange={e => setDuracionAcceso(e.target.value)} />
                                                     <select aria-label="Unidad de duración" value={unidadAcceso}
                                                         disabled={guardandoAcceso || fechaExacta}
                                                         onChange={e => setUnidadAcceso(e.target.value)}>
                                                         <option value="minutos">Minutos</option>
                                                         <option value="horas">Horas</option>
                                                         <option value="dias">Días</option>
                                                     </select>
                                                 </div>
                                                 <p className="saga-duracion-resumen">
                                                     {fechaExacta ? "Se usará la fecha exacta indicada abajo." :
                                                         duracionValida ? `Se activará ahora y vencerá en ${duracionAcceso} ${unidadAcceso}.` :
                                                         "Indica una duración válida (1 a 365)."}
                                                 </p>
                                                 <button type="button" className="saga-duracion-avanzada"
                                                     onClick={() => setFechaExacta(actual => !actual)}>
                                                     {fechaExacta ? "Ocultar fecha exacta" : "Elegir fecha exacta (opcional)"}
                                                 </button>
                                                 {fechaExacta && (
                                                     <div className="usuario-form-group saga-form-group">
                                                         <label htmlFor="fecha_fin_acceso">Fecha y hora de finalización</label>
                                                        <div className="saga-fecha-exacta-grid">
                                                            <div className="saga-fecha-campo">
                                                                <label htmlFor="fecha_fin_dia">Día</label>
                                                                <input id="fecha_fin_dia" type="date"
                                                                    value={(formularioAcceso.fecha_fin || "").slice(0, 10)}
                                                                    onChange={e => setFormularioAcceso(actual => ({ ...actual, fecha_fin: `${e.target.value}T${(actual.fecha_fin || "").slice(11, 16) || "12:00"}` }))}
                                                                    disabled={guardandoAcceso} required />
                                                            </div>
                                                            <div className="saga-fecha-campo">
                                                                <label htmlFor="fecha_fin_hora">Hora</label>
                                                                <select id="fecha_fin_hora"
                                                                    value={String((Number((formularioAcceso.fecha_fin || "").slice(11, 13) || "12") % 12) || 12)}
                                                                    onChange={e => setFormularioAcceso(actual => {
                                                                        const hora24 = (Number(e.target.value) % 12) + (periodoExacto === "PM" ? 12 : 0);
                                                                        return { ...actual, fecha_fin: `${(actual.fecha_fin || "").slice(0, 10)}T${String(hora24).padStart(2, "0")}:${(actual.fecha_fin || "").slice(14, 16) || "00"}` };
                                                                    })}
                                                                    disabled={guardandoAcceso}>
                                                                    {Array.from({ length: 12 }, (_, i) => i + 1).map(h => <option key={h} value={h}>{h}</option>)}
                                                                </select>
                                                            </div>
                                                            <div className="saga-fecha-campo">
                                                                <label htmlFor="fecha_fin_minuto">Minutos</label>
                                                                <select id="fecha_fin_minuto" value={(formularioAcceso.fecha_fin || "").slice(14, 16) || "00"}
                                                                    onChange={e => setFormularioAcceso(actual => ({ ...actual, fecha_fin: `${(actual.fecha_fin || "").slice(0, 10)}T${(actual.fecha_fin || "").slice(11, 13) || "12"}:${e.target.value}` }))}
                                                                    disabled={guardandoAcceso}>
                                                                    {Array.from({ length: 60 }, (_, m) => String(m).padStart(2, "0")).map(m => <option key={m} value={m}>{m}</option>)}
                                                                </select>
                                                            </div>
                                                            <div className="saga-fecha-campo">
                                                                <label htmlFor="fecha_fin_periodo">Periodo</label>
                                                                <select id="fecha_fin_periodo" value={periodoExacto}
                                                                    onChange={e => {
                                                                        const nuevoPeriodo = e.target.value;
                                                                        setPeriodoExacto(nuevoPeriodo);
                                                                        setFormularioAcceso(actual => {
                                                                            const hora12 = Number((actual.fecha_fin || "").slice(11, 13) || "12") % 12;
                                                                            const hora24 = hora12 + (nuevoPeriodo === "PM" ? 12 : 0);
                                                                            return { ...actual, fecha_fin: `${(actual.fecha_fin || "").slice(0, 10)}T${String(hora24).padStart(2, "0")}:${(actual.fecha_fin || "").slice(14, 16) || "00"}` };
                                                                        });
                                                                    }} disabled={guardandoAcceso}>
                                                                    <option value="AM">a. m.</option>
                                                                    <option value="PM">p. m.</option>
                                                                </select>
                                                            </div>
                                                        </div>
                                                        <small>Horario de 12 horas. Selecciona a. m. o p. m.</small>
                                                     </div>
                                                 )}
                                             </div>
                                         </div>
                                     )}
                                     <div className="usuario-form-group saga-form-group">
                                        <label htmlFor="motivo_acceso">
                                            Motivo
                                        </label>
                                        <textarea
                                            id="motivo_acceso"
                                            name="motivo"
                                            rows="3"
                                            maxLength="255"
                                            placeholder="Indica por qué se otorga este acceso..."
                                            value={
                                                formularioAcceso.motivo
                                            }
                                            onChange={
                                                manejarCambioAcceso
                                            }
                                            disabled={
                                                guardandoAcceso
                                            }
                                            required
                                        />
                                        <small>
                                            {
                                                formularioAcceso.motivo.length
                                            }
                                            /255
                                        </small>
                                    </div>
                                    <div className="acceso-formulario-acciones">
                                        <button
                                            type="button"
                                            className="btn-cancelar saga-btn saga-btn-secondary"
                                            onClick={() => {
                                                setMostrarFormularioAcceso(
                                                    false
                                                );
                                                setErrorAccesos("");
                                                setFormularioAcceso({
                                                    permiso_id: "",
                                                    tipo: "TEMPORAL",
                                                    fecha_inicio: "",
                                                    fecha_fin: "",
                                                    motivo: ""
                                                });
                                            }}
                                            disabled={
                                                guardandoAcceso
                                            }
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            type="submit"
                                            className="btn-crear saga-btn saga-btn-primary"
                                            disabled={
                                                guardandoAcceso ||
                                                !formularioAcceso.permiso_id ||
                                                formularioAcceso.motivo.trim().length < 3 ||
                                                (
                                                    formularioAcceso.tipo === "TEMPORAL" &&
                                                    (
                                                        fechaExacta
                                                            ? (!formularioAcceso.fecha_fin ||
                                                               !Number.isFinite(new Date(formularioAcceso.fecha_fin).getTime()) ||
                                                               new Date(formularioAcceso.fecha_fin).getTime() <= relojAccesos)
                                                            : !duracionValida
                                                    )
                                                )
                                            }
                                        >
                                            {guardandoAcceso
                                                ? "Otorgando..."
                                                : "Otorgar acceso"}
                                        </button>
                                    </div>
                                </form>
                            )}
                        {/* ==============================
                            ERROR
                        ============================== */}
                        {errorAccesos && (
                            <div className="usuario-form-error saga-form-error">
                                {errorAccesos}
                            </div>
                        )}
                        {/* ==============================
                            HISTORIAL
                        ============================== */}
                        <div className="accesos-historial-header">
                            <div>
                                <h3>
                                    Historial de accesos
                                </h3>
                                <p>
                                    Se conservan los permisos
                                    activos, expirados y revocados.
                                </p>
                            </div>
                            <span className="accesos-total">
                                {
                                    accesosEspeciales.length
                                }
                            </span>
                        </div>
                        {cargandoAccesos ? (
                            <div className="accesos-vacio">
                                Cargando accesos...
                            </div>
                        ) : accesosEspeciales.length === 0 ? (
                            <div className="accesos-vacio">
                                <div className="accesos-vacio-icono">
                                    🛡️
                                </div>
                                <strong>
                                    Sin accesos especiales
                                </strong>
                                <p>
                                    Este usuario todavía no
                                    tiene historial de permisos
                                    especiales.
                                </p>
                            </div>
                        ) : (
                            <div className="accesos-lista">
                                {accesosEspeciales.map(
                                    (acceso) => (
                                        <article
                                            key={acceso.id}
                                            className="acceso-item"
                                        >
                                            <div className="acceso-item-header">
                                                <div>
                                                    <span className="acceso-modulo">
                                                        {
                                                            acceso.modulo
                                                        }
                                                    </span>
                                                    <h4>
                                                        {
                                                            acceso.descripcion ||
                                                            acceso.codigo
                                                        }
                                                    </h4>
                                                    <code>
                                                        {
                                                            acceso.codigo
                                                        }
                                                    </code>
                                                </div>
                                                <div className="acceso-etiquetas">
                                                    <span
                                                        className={`acceso-estado ${claseEstadoAcceso(
                                                            obtenerEstadoAcceso(acceso)
                                                        )}`}
                                                    >
                                                        {
                                                            obtenerEstadoAcceso(acceso)
                                                        }
                                                    </span>
                                                    <span className="acceso-tipo">
                                                        {
                                                            acceso.tipo_acceso
                                                        }
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="acceso-detalles">
                                                <div>
                                                    <span>
                                                        Inicio
                                                    </span>
                                                    <strong>
                                                        {formatearFecha(
                                                            acceso.fecha_inicio
                                                        )}
                                                    </strong>
                                                </div>
                                                <div>
                                                    <span>
                                                        Finalización
                                                    </span>
                                                    <strong>
                                                        {acceso.fecha_fin
                                                            ? formatearFecha(
                                                                acceso.fecha_fin
                                                            )
                                                            : "Sin vencimiento"}
                                                    </strong>
                                                </div>
                                                <div>
                                                    <span>
                                                        Otorgado por
                                                    </span>
                                                    <strong>
                                                        {
                                                            acceso.otorgado_por_nombre ||
                                                            acceso.otorgado_por_username ||
                                                            "—"
                                                        }
                                                    </strong>
                                                </div>
                                            </div>
                                            {acceso.motivo && (
                                                <div className="acceso-motivo">
                                                    <span>
                                                        Motivo:
                                                    </span>
                                                    <p>
                                                        {
                                                            acceso.motivo
                                                        }
                                                    </p>
                                                </div>
                                            )}
                                            {obtenerEstadoAcceso(acceso) ===
                                                "REVOCADO" && (
                                                <div className="acceso-revocacion">
                                                    <strong>
                                                        Revocado
                                                    </strong>
                                                    <span>
                                                        {formatearFecha(
                                                            acceso.revocado_at
                                                        )}
                                                    </span>
                                                    {(
                                                        acceso.revocado_por_nombre ||
                                                        acceso.revocado_por_username
                                                    ) && (
                                                        <span>
                                                            Por:{" "}
                                                            {
                                                                acceso.revocado_por_nombre ||
                                                                acceso.revocado_por_username
                                                            }
                                                        </span>
                                                    )}
                                                    {acceso.motivo_revocacion && (
                                                        <p>
                                                            {
                                                                acceso.motivo_revocacion
                                                            }
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                            {puedeRevocarAccesosEspeciales &&
                                                (
                                                    obtenerEstadoAcceso(acceso) ===
                                                        "ACTIVO" ||
                                                    obtenerEstadoAcceso(acceso) ===
                                                        "PROGRAMADO"
                                                ) && (
                                                    <div className="acceso-item-acciones">
                                                        <button
                                                            type="button"
                                                            className="btn-revocar-acceso saga-btn saga-btn-revoke"
                                                            onClick={() =>
                                                                abrirModalRevocarAcceso(
                                                                    acceso
                                                                )
                                                            }
                                                        >
                                                            Revocar acceso
                                                        </button>
                                                    </div>
                                                )}
                                        </article>
                                    )
                                )}
                            </div>
                        )}
                        <div className="usuario-modal-actions">
                            <button
                                type="button"
                                className="btn-cancelar saga-btn saga-btn-secondary"
                                onClick={
                                    cerrarModalAccesos
                                }
                                disabled={
                                    guardandoAcceso ||
                                    revocandoAcceso
                                }
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* ==========================================
                MODAL CONFIRMAR REVOCACIÓN
            ========================================== */}
            {modalRevocarAcceso &&
                accesoRevocar &&
                usuarioAccesos && (
                    <div
                        className="usuario-modal-overlay saga-modal-overlay modal-revocacion-overlay"
                        onMouseDown={(e) => {
                            if (
                                e.target ===
                                e.currentTarget
                            ) {
                                cerrarModalRevocarAcceso();
                            }
                        }}
                    >
                        <div className="modal-revocar-acceso">
                            <div className="modal-revocar-icono">
                                !
                            </div>
                            <h2>
                                Revocar acceso especial
                            </h2>
                            <p>
                                Se revocará el permiso{" "}
                                <strong>
                                    {
                                        accesoRevocar.descripcion ||
                                        accesoRevocar.codigo
                                    }
                                </strong>
                                {" "}del usuario{" "}
                                <strong>
                                    {
                                        usuarioAccesos.username
                                    }
                                </strong>
                                .
                            </p>
                            <div className="modal-revocar-codigo">
                                {accesoRevocar.codigo}
                            </div>
                            <div className="usuario-form-group saga-form-group">
                                <label htmlFor="motivo_revocacion">
                                    Motivo de la revocación
                                </label>
                                <textarea
                                    id="motivo_revocacion"
                                    rows="3"
                                    maxLength="255"
                                    placeholder="Indica por qué se revoca este acceso..."
                                    value={
                                        motivoRevocacion
                                    }
                                    onChange={(e) =>
                                        setMotivoRevocacion(
                                            e.target.value
                                        )
                                    }
                                    disabled={
                                        revocandoAcceso
                                    }
                                />
                                <small>
                                    {
                                        motivoRevocacion.length
                                    }
                                    /255
                                </small>
                            </div>
                            {errorRevocacion && (
                                <div className="usuario-form-error saga-form-error">
                                    {errorRevocacion}
                                </div>
                            )}
                            <div className="modal-revocar-acciones">
                                <button
                                    type="button"
                                    className="btn-cancelar saga-btn saga-btn-secondary"
                                    onClick={
                                        cerrarModalRevocarAcceso
                                    }
                                    disabled={
                                        revocandoAcceso
                                    }
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    className="btn-confirmar-revocacion saga-btn saga-btn-danger"
                                    onClick={
                                        confirmarRevocacionAcceso
                                    }
                                    disabled={
                                        revocandoAcceso ||
                                        motivoRevocacion.trim().length < 3
                                    }
                                >
                                    {revocandoAcceso
                                        ? "Revocando..."
                                        : "Revocar acceso"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
        </section>
    );
}
export default Usuarios;