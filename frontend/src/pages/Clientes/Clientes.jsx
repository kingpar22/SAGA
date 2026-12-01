/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import "./Clientes.css";
import { API_URL } from "../../servicios/api.js";

const FORM_INICIAL = {
    tipo_persona: "FISICA",
    nombres: "",
    apellido_paterno: "",
    apellido_materno: "",
    nombre_comercial: "",
    telefono: "",
    whatsapp: "",
    correo: "",
    calle: "",
    numero_exterior: "",
    numero_interior: "",
    colonia: "",
    codigo_postal: "",
    municipio: "",
    estado_geografico: "",
    pais: "México",
    referencias: "",
    observaciones: ""
};

const SERVICIO_FORM_INICIAL = {
    modo_registro: "NUEVO",
    tipo_servicio_codigo: "INTERNET",
    zona_id: "",
    plan_internet_id: "",
    paquete_tv_id: "",
    nombre_servicio: "",
    fecha_alta: new Date().toISOString().slice(0, 10),
    dia_corte: "",
    condiciones_especiales: false,
    dias_gracia: 0,
    precio_personalizado: "",
    suspension_automatica: true,
    reactivacion_automatica: true,
    observaciones: ""
};

const TECNICOS_FORM_INICIAL = {
    tecnologia: "INALAMBRICO",
    ip_asignada: "",
    mac_cliente: "",
    perfil_red: "",
    router_mikrotik_id: "",
    nodo_id: "",
    sector_id: "",
    puerto_nap_id: "",
    vlan_id: "",
    medio_conexion: "ETHERNET",
    modo_entrega: "UNICAST",
    puerto_cliente: "",
    servidor_xtream_id: ""
};

const CREDENCIALES_FORM_INICIAL = {
    router_mikrotik_id: "",
    username_pppoe: "",
    password: "",
    ip_remota: "",
    ip_local: "",
    caller_id: "",
    comentario_mikrotik: "",
    perfil_mikrotik: "",
    estado_deseado: "ACTIVA",
    servidor_xtream_id: "",
    identificador_externo: "",
    username: "",
    conexiones_maximas: 1,
    fecha_expiracion: "",
    estado: "ACTIVA"
};

function Clientes() {
    const [clientes, setClientes] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [permisoDenegado, setPermisoDenegado] = useState(false);
    const [error, setError] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [busqueda, setBusqueda] = useState("");
    const [mostrarFiltros, setMostrarFiltros] = useState(false);
    const [estado, setEstado] = useState("");
    const [plan, setPlan] = useState("");
    const [tipoPersona, setTipoPersona] = useState("");
    const [porPagina, setPorPagina] = useState(10);
    const [pagina, setPagina] = useState(1);

    // "form" | "ver" | "creado" | "servicio" | "estado" | "paquete" | "tecnicos" | "credenciales"
    const [modal, setModal] = useState(null);
    const [pestanaDetalle, setPestanaDetalle] = useState("datos"); // "datos" | "servicios"
    const [clienteActual, setClienteActual] = useState(null);
    const [form, setForm] = useState(FORM_INICIAL);
    const [guardando, setGuardando] = useState(false);
    const [errorModal, setErrorModal] = useState("");
    const [estadoPendiente, setEstadoPendiente] = useState(null);

    const [serviciosCliente, setServiciosCliente] = useState([]);
    const [cargandoServicios, setCargandoServicios] = useState(false);
    const [clavesVisiblesPorServicio, setClavesVisiblesPorServicio] = useState({});

    const [catalogosServicio, setCatalogosServicio] = useState({
        tipos: [],
        estados: [],
        zonas: [],
        planes: [],
        paquetes_tv: []
    });
    const [catalogosRed, setCatalogosRed] = useState({
        routers: [],
        nodos: [],
        sectores: [],
        naps: []
    });

    const [servicioForm, setServicioForm] = useState(SERVICIO_FORM_INICIAL);
    const [servicioPaqueteActual, setServicioPaqueteActual] = useState(null);
    const [paqueteForm, setPaqueteForm] = useState({
        plan_internet_id: "",
        paquete_tv_id: "",
        motivo: ""
    });

    const [servicioTecnicoActual, setServicioTecnicoActual] = useState(null);
    const [tecnicosForm, setTecnicosForm] = useState(TECNICOS_FORM_INICIAL);

    const [servicioCredencialActual, setServicioCredencialActual] = useState(null);
    const [credencialesForm, setCredencialesForm] = useState(CREDENCIALES_FORM_INICIAL);
    const [mostrarPasswordModal, setMostrarPasswordModal] = useState(false);

    const usuario = useMemo(() => {
        try {
            return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
        } catch {
            return {};
        }
    }, []);

    const permisos = useMemo(() => {
        const lista = usuario?.permisos || usuario?.permissions || [];
        return Array.isArray(lista)
            ? lista.map((p) => (typeof p === "string" ? p : p?.codigo)).filter(Boolean)
            : [];
    }, [usuario]);

    const puede = (codigo) =>
        permisos.includes(codigo) ||
        permisos.includes("roles.administrar") ||
        String(usuario?.rol || usuario?.role || "").toUpperCase() === "SUPERADMIN";

    const token = () => sessionStorage.getItem("saga_token");

    const cargarClientes = async () => {
        const jwt = token();
        if (!jwt) {
            setPermisoDenegado(true);
            setCargando(false);
            return;
        }

        try {
            setCargando(true);
            setError("");
            const respuesta = await fetch(`${API_URL}/clientes`, {
                headers: { Authorization: `Bearer ${jwt}` }
            });

            if (respuesta.status === 401 || respuesta.status === 403) {
                setPermisoDenegado(true);
                return;
            }

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudieron cargar los clientes");
            }

            const clientesUnicos = Array.from(
                new Map((datos.clientes || []).map((cliente) => [cliente.id, cliente])).values()
            );
            setClientes(clientesUnicos);
        } catch (err) {
            console.error("Error cargando clientes:", err);
            setError(err.message || "No fue posible cargar los clientes.");
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargarClientes();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!mensaje) return;
        const t = setTimeout(() => setMensaje(""), 3500);
        return () => clearTimeout(t);
    }, [mensaje]);

    const planesDisponibles = useMemo(() => {
        const setPlanes = new Set();
        for (const c of clientes) {
            if (!c.plan_nombre) continue;
            for (const parte of String(c.plan_nombre).split(",")) {
                const limpio = parte.trim();
                if (limpio) setPlanes.add(limpio);
            }
        }
        return [...setPlanes].sort((a, b) => a.localeCompare(b, "es"));
    }, [clientes]);

    const obtenerEstado = (cliente) => {
        if (cliente.estado_servicio) return cliente.estado_servicio;
        if (cliente.estado_cliente === "ACTIVO") return "Activo";
        if (cliente.estado_cliente === "INACTIVO") return "Inactivo";
        if (cliente.estado_cliente === "BAJA") return "Baja";
        return cliente.estado_cliente || "Sin estado";
    };

    const esActivo = (cliente) =>
        obtenerEstado(cliente).toUpperCase() === "ACTIVO";

    const clientesFiltrados = useMemo(() => {
        const termino = busqueda.trim().toLowerCase();
        return clientes.filter((cliente) => {
            const nombre = cliente.nombre || "";
            const folio = cliente.folio || "";
            const telefono = cliente.telefono || "";
            const correo = cliente.correo || "";
            const planNombre = cliente.plan_nombre || "";
            const estadoCliente = cliente.estado_cliente || "";
            const estadoServicio = cliente.estado_servicio || "";
            const tipo = cliente.tipo_persona || "";

            const listaPlanes = planNombre
                .split(",")
                .map((p) => p.trim())
                .filter(Boolean);

            return (
                (!termino ||
                    nombre.toLowerCase().includes(termino) ||
                    folio.toLowerCase().includes(termino) ||
                    telefono.toLowerCase().includes(termino) ||
                    correo.toLowerCase().includes(termino) ||
                    planNombre.toLowerCase().includes(termino)) &&
                (!estado ||
                    estadoCliente === estado ||
                    estadoServicio.toUpperCase().includes(estado)) &&
                (!plan || listaPlanes.includes(plan)) &&
                (!tipoPersona || tipo === tipoPersona)
            );
        });
    }, [clientes, busqueda, estado, plan, tipoPersona]);

    useEffect(() => setPagina(1), [busqueda, estado, plan, tipoPersona, porPagina]);

    const totalPaginas = Math.max(1, Math.ceil(clientesFiltrados.length / porPagina));
    const inicio = (pagina - 1) * porPagina;
    const clientesPagina = clientesFiltrados.slice(inicio, inicio + porPagina);

    const limpiarFiltros = () => {
        setBusqueda("");
        setEstado("");
        setPlan("");
        setTipoPersona("");
        setPagina(1);
    };

    const formatearFecha = (valor) => {
        if (!valor) return "—";
        const texto = String(valor).slice(0, 10);
        const partes = texto.split("-");
        if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
        const fecha = new Date(valor);
        return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleDateString("es-MX");
    };

    const formatearMoneda = (valor) => {
        const num = Number(valor);
        if (!Number.isFinite(num) || num <= 0) return null;
        return `$${num.toFixed(2)}`;
    };

    const copiarTexto = async (texto, etiqueta = "Dato") => {
        if (!texto) return;
        try {
            await navigator.clipboard.writeText(String(texto));
            setMensaje(`${etiqueta} copiado al portapapeles`);
        } catch {
            setError(`No se pudo copiar ${etiqueta.toLowerCase()}`);
        }
    };

    const toggleClaveTarjeta = (servicioId) => {
        setClavesVisiblesPorServicio((prev) => ({
            ...prev,
            [servicioId]: !prev[servicioId]
        }));
    };

    const obtenerDetalle = async (id) => {
        const respuesta = await fetch(`${API_URL}/clientes/${id}`, {
            headers: { Authorization: `Bearer ${token()}` }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudo obtener el cliente");
        }
        return datos.cliente;
    };

    const cargarServiciosCliente = async (clienteId) => {
        if (!puede("servicios.ver")) {
            setServiciosCliente([]);
            return;
        }
        try {
            setCargandoServicios(true);
            const respuesta = await fetch(`${API_URL}/clientes/${clienteId}/servicios`, {
                headers: { Authorization: `Bearer ${token()}` }
            });
            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudieron cargar los servicios");
            }
            setServiciosCliente(datos.servicios || []);
        } finally {
            setCargandoServicios(false);
        }
    };

    const cargarCatalogosServicio = async () => {
        const respuesta = await fetch(`${API_URL}/clientes/catalogos/servicios`, {
            headers: { Authorization: `Bearer ${token()}` }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudieron cargar los catálogos");
        }
        const normalizado = {
            tipos: datos.tipos || [],
            estados: datos.estados || [],
            zonas: datos.zonas || [],
            planes: datos.planes || [],
            paquetes_tv: datos.paquetes_tv || []
        };
        setCatalogosServicio(normalizado);
        return normalizado;
    };

    const cargarCatalogosRed = async () => {
        if (catalogosRed.routers.length || catalogosRed.nodos.length || catalogosRed.naps.length) {
            return catalogosRed;
        }
        const respuesta = await fetch(`${API_URL}/clientes/catalogos/red`, {
            headers: { Authorization: `Bearer ${token()}` }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudieron cargar los catálogos de red");
        }
        const normalizado = {
            routers: datos.routers || [],
            nodos: datos.nodos || [],
            sectores: datos.sectores || [],
            naps: datos.naps || []
        };
        setCatalogosRed(normalizado);
        return normalizado;
    };

    const abrirAgregarServicio = async (cliente = clienteActual) => {
        try {
            if (!cliente?.id) return;
            const catalogos = await cargarCatalogosServicio();
            setServicioForm({
                ...SERVICIO_FORM_INICIAL,
                fecha_alta: new Date().toISOString().slice(0, 10),
                zona_id: catalogos.zonas?.[0]?.id || "",
                plan_internet_id: catalogos.planes?.[0]?.id || "",
                paquete_tv_id: catalogos.paquetes_tv?.[0]?.id || ""
            });
            setClienteActual(cliente);
            setErrorModal("");
            setModal("servicio");
        } catch (err) {
            setError(err.message);
        }
    };

    const guardarServicio = async (e) => {
        e.preventDefault();

        const accion = e.nativeEvent?.submitter?.value || "finalizar";
        const esTv = servicioForm.tipo_servicio_codigo === "TELEVISION";

        if (esTv && !servicioForm.paquete_tv_id) {
            setErrorModal("No hay un paquete de televisión seleccionado. Primero registra un paquete de TV.");
            return;
        }
        if (!esTv && !servicioForm.plan_internet_id) {
            setErrorModal("Selecciona un plan de Internet.");
            return;
        }

        try {
            setGuardando(true);
            setErrorModal("");

            const endpoint = esTv ? "tv" : "internet";
            const payload = {
                ...servicioForm,
                dias_gracia: servicioForm.condiciones_especiales ? servicioForm.dias_gracia : 0,
                precio_personalizado: servicioForm.condiciones_especiales
                    ? servicioForm.precio_personalizado
                    : "",
                suspension_automatica: servicioForm.condiciones_especiales
                    ? servicioForm.suspension_automatica
                    : true,
                reactivacion_automatica: servicioForm.condiciones_especiales
                    ? servicioForm.reactivacion_automatica
                    : true
            };

            const respuesta = await fetch(
                `${API_URL}/clientes/${clienteActual.id}/servicios/${endpoint}`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token()}`
                    },
                    body: JSON.stringify(payload)
                }
            );

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudo crear el servicio");
            }

            setMensaje(datos.mensaje);
            await cargarServiciosCliente(clienteActual.id);
            await cargarClientes();

            if (accion === "otro") {
                await abrirAgregarServicio(clienteActual);
            } else {
                setPestanaDetalle("servicios");
                setModal("ver");
            }
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const abrirEditarPaqueteServicio = async (servicio) => {
        try {
            if (!clienteActual?.id || !servicio?.id) return;
            setErrorModal("");
            let catalogos = catalogosServicio;
            if (!catalogos.planes.length && !catalogos.paquetes_tv.length) {
                catalogos = await cargarCatalogosServicio();
            }

            setServicioPaqueteActual(servicio);
            setPaqueteForm({
                plan_internet_id: servicio.plan_internet_id || catalogos.planes?.[0]?.id || "",
                paquete_tv_id: servicio.paquete_tv_id || catalogos.paquetes_tv?.[0]?.id || "",
                motivo: ""
            });
            setModal("paquete");
        } catch (err) {
            setError(err.message);
        }
    };

    const guardarPaqueteServicio = async (e) => {
        e.preventDefault();
        if (!clienteActual?.id || !servicioPaqueteActual?.id) return;

        const esInternet = servicioPaqueteActual.tipo_codigo === "INTERNET";
        const esTv = servicioPaqueteActual.tipo_codigo === "TELEVISION";

        if (esInternet && !paqueteForm.plan_internet_id) {
            setErrorModal("Selecciona un plan de Internet.");
            return;
        }
        if (esTv && !paqueteForm.paquete_tv_id) {
            setErrorModal("Selecciona un paquete de televisión.");
            return;
        }

        try {
            setGuardando(true);
            setErrorModal("");

            const respuesta = await fetch(
                `${API_URL}/clientes/${clienteActual.id}/servicios/${servicioPaqueteActual.id}/paquete`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token()}`
                    },
                    body: JSON.stringify({
                        plan_internet_id: esInternet ? Number(paqueteForm.plan_internet_id) : undefined,
                        paquete_tv_id: esTv ? Number(paqueteForm.paquete_tv_id) : undefined,
                        motivo: paqueteForm.motivo
                    })
                }
            );

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudo actualizar el paquete del servicio");
            }

            setMensaje(datos.mensaje || "Paquete actualizado correctamente");
            await cargarServiciosCliente(clienteActual.id);
            await cargarClientes();
            setServicioPaqueteActual(null);
            setPestanaDetalle("servicios");
            setModal("ver");
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const abrirEditarTecnicos = async (servicio) => {
        try {
            if (!clienteActual?.id || !servicio?.id) return;
            setErrorModal("");
            await cargarCatalogosRed();
            setServicioTecnicoActual(servicio);
            setTecnicosForm({
                tecnologia: servicio.tecnologia || "INALAMBRICO",
                ip_asignada: servicio.ip_asignada || "",
                mac_cliente: servicio.mac_cliente || "",
                perfil_red: servicio.perfil_red || "",
                router_mikrotik_id:
                    (servicio.tipo_codigo === "INTERNET"
                        ? servicio.si_router_mikrotik_id
                        : servicio.stv_router_mikrotik_id) ?? "",
                nodo_id: servicio.nodo_id ?? "",
                sector_id: servicio.sector_id ?? "",
                puerto_nap_id: servicio.puerto_nap_id ?? "",
                vlan_id:
                    (servicio.tipo_codigo === "INTERNET"
                        ? servicio.si_vlan_id
                        : servicio.stv_vlan_id) ?? "",
                medio_conexion: servicio.medio_conexion || "ETHERNET",
                modo_entrega: servicio.modo_entrega || "UNICAST",
                puerto_cliente: servicio.puerto_cliente || "",
                servidor_xtream_id: servicio.stv_servidor_xtream_id ?? ""
            });
            setModal("tecnicos");
        } catch (err) {
            setError(err.message);
        }
    };

    const guardarDatosTecnicos = async (e) => {
        e.preventDefault();
        if (!clienteActual?.id || !servicioTecnicoActual?.id) return;

        try {
            setGuardando(true);
            setErrorModal("");

            const esInternet = servicioTecnicoActual.tipo_codigo === "INTERNET";
            const payload = esInternet
                ? {
                      tecnologia: tecnicosForm.tecnologia,
                      ip_asignada: tecnicosForm.ip_asignada,
                      mac_cliente: tecnicosForm.mac_cliente,
                      perfil_red: tecnicosForm.perfil_red,
                      router_mikrotik_id: tecnicosForm.router_mikrotik_id,
                      nodo_id: tecnicosForm.nodo_id,
                      sector_id: tecnicosForm.sector_id,
                      puerto_nap_id: tecnicosForm.puerto_nap_id,
                      vlan_id: tecnicosForm.vlan_id
                  }
                : {
                      medio_conexion: tecnicosForm.medio_conexion,
                      modo_entrega: tecnicosForm.modo_entrega,
                      puerto_cliente: tecnicosForm.puerto_cliente,
                      servidor_xtream_id: tecnicosForm.servidor_xtream_id,
                      router_mikrotik_id: tecnicosForm.router_mikrotik_id,
                      vlan_id: tecnicosForm.vlan_id
                  };

            const respuesta = await fetch(
                `${API_URL}/clientes/${clienteActual.id}/servicios/${servicioTecnicoActual.id}/tecnicos`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token()}`
                    },
                    body: JSON.stringify(payload)
                }
            );

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudieron guardar los datos técnicos");
            }

            setMensaje(datos.mensaje || "Datos técnicos actualizados");
            await cargarServiciosCliente(clienteActual.id);
            setServicioTecnicoActual(null);
            setPestanaDetalle("servicios");
            setModal("ver");
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const abrirEditarCredenciales = async (servicio) => {
        try {
            if (!clienteActual?.id || !servicio?.id) return;
            setErrorModal("");
            setMostrarPasswordModal(false);
            await cargarCatalogosRed();
            setServicioCredencialActual(servicio);

            const expStr = servicio.xtream?.fecha_expiracion
                ? String(servicio.xtream.fecha_expiracion).slice(0, 16)
                : "";

            setCredencialesForm({
                router_mikrotik_id:
                    servicio.pppoe?.router_mikrotik_id ?? servicio.si_router_mikrotik_id ?? "",
                username_pppoe: servicio.pppoe?.username_pppoe || "",
                password: servicio.pppoe?.password || "",
                ip_remota: servicio.pppoe?.ip_remota || servicio.ip_asignada || "",
                ip_local: servicio.pppoe?.ip_local || "",
                caller_id: servicio.pppoe?.caller_id || "",
                comentario_mikrotik: servicio.pppoe?.comentario_mikrotik || "",
                perfil_mikrotik: servicio.pppoe?.perfil_mikrotik || servicio.perfil_red || "",
                estado_deseado: servicio.pppoe?.estado_deseado || "ACTIVA",
                servidor_xtream_id:
                    servicio.xtream?.servidor_xtream_id ?? servicio.stv_servidor_xtream_id ?? "",
                identificador_externo: servicio.xtream?.identificador_externo || "",
                username: servicio.xtream?.username || "",
                conexiones_maximas: servicio.xtream?.conexiones_maximas ?? 1,
                fecha_expiracion: expStr,
                estado: servicio.xtream?.estado || "ACTIVA"
            });
            setModal("credenciales");
        } catch (err) {
            setError(err.message);
        }
    };

    const guardarCredenciales = async (e) => {
        e.preventDefault();
        if (!clienteActual?.id || !servicioCredencialActual?.id) return;

        const esInternet = servicioCredencialActual.tipo_codigo === "INTERNET";
        const esTv = servicioCredencialActual.tipo_codigo === "TELEVISION";

        if (esInternet && (!credencialesForm.router_mikrotik_id || !credencialesForm.username_pppoe.trim())) {
            setErrorModal("Selecciona el router MikroTik e indica el usuario PPPoE.");
            return;
        }
        if (esTv && (!credencialesForm.servidor_xtream_id || !credencialesForm.username.trim())) {
            setErrorModal("Indica el ID del servidor Xtream y el usuario.");
            return;
        }

        try {
            setGuardando(true);
            setErrorModal("");

            const payload = esInternet
                ? {
                      router_mikrotik_id: Number(credencialesForm.router_mikrotik_id),
                      username_pppoe: credencialesForm.username_pppoe,
                      password: credencialesForm.password,
                      ip_remota: credencialesForm.ip_remota,
                      ip_local: credencialesForm.ip_local,
                      caller_id: credencialesForm.caller_id,
                      comentario_mikrotik: credencialesForm.comentario_mikrotik,
                      perfil_mikrotik: credencialesForm.perfil_mikrotik,
                      estado_deseado: credencialesForm.estado_deseado
                  }
                : {
                      servidor_xtream_id: Number(credencialesForm.servidor_xtream_id),
                      identificador_externo: credencialesForm.identificador_externo,
                      username: credencialesForm.username,
                      password: credencialesForm.password,
                      conexiones_maximas: Number(credencialesForm.conexiones_maximas || 1),
                      fecha_expiracion: credencialesForm.fecha_expiracion || null,
                      estado: credencialesForm.estado
                  };

            const respuesta = await fetch(
                `${API_URL}/clientes/${clienteActual.id}/servicios/${servicioCredencialActual.id}/credenciales`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token()}`
                    },
                    body: JSON.stringify(payload)
                }
            );

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudieron guardar las credenciales");
            }

            setMensaje(datos.mensaje || "Credenciales guardadas correctamente");
            await cargarServiciosCliente(clienteActual.id);
            setServicioCredencialActual(null);
            setPestanaDetalle("servicios");
            setModal("ver");
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const abrirNuevo = () => {
        setForm(FORM_INICIAL);
        setClienteActual(null);
        setPestanaDetalle("datos");
        setErrorModal("");
        setModal("form");
    };

    const abrirVer = async (id, pestanaInicial = "datos") => {
        try {
            setError("");
            const cliente = await obtenerDetalle(id);
            setClienteActual(cliente);
            setPestanaDetalle(pestanaInicial);
            if (puede("servicios.ver")) {
                await cargarServiciosCliente(id);
            } else {
                setServiciosCliente([]);
            }
            setModal("ver");
        } catch (err) {
            setError(err.message);
        }
    };

    const abrirEditar = async (id) => {
        try {
            setError("");
            const cliente = await obtenerDetalle(id);
            setClienteActual(cliente);
            setForm({
                ...FORM_INICIAL,
                ...Object.fromEntries(
                    Object.keys(FORM_INICIAL).map((k) => [k, cliente[k] ?? FORM_INICIAL[k]])
                )
            });
            setErrorModal("");
            setModal("form");
        } catch (err) {
            setError(err.message);
        }
    };

    const cambiarCampo = (e) => {
        const { name, value } = e.target;
        setForm((actual) => ({ ...actual, [name]: value }));
    };

    const guardarCliente = async (e) => {
        e.preventDefault();
        if (!form.nombres.trim()) {
            setErrorModal("El nombre del cliente es obligatorio.");
            return;
        }
        if (!form.telefono.trim()) {
            setErrorModal("El número de teléfono es obligatorio.");
            return;
        }

        try {
            setGuardando(true);
            setErrorModal("");
            const editando = Boolean(clienteActual?.id);
            const respuesta = await fetch(
                editando
                    ? `${API_URL}/clientes/${clienteActual.id}`
                    : `${API_URL}/clientes`,
                {
                    method: editando ? "PUT" : "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token()}`
                    },
                    body: JSON.stringify(form)
                }
            );

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudo guardar el cliente");
            }

            await cargarClientes();
            if (editando) {
                setClienteActual(datos.cliente);
                setModal(null);
                setMensaje("Cliente actualizado correctamente");
            } else {
                setClienteActual(datos.cliente);
                setServiciosCliente([]);
                setMensaje(`Cliente ${datos.cliente?.folio || ""} creado correctamente`);
                setModal("creado");
            }
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const solicitarCambioEstado = (cliente, nuevoEstado) => {
        setEstadoPendiente({ cliente, nuevoEstado });
        setErrorModal("");
        setModal("estado");
    };

    const confirmarCambioEstado = async () => {
        if (!estadoPendiente) return;
        const { cliente, nuevoEstado } = estadoPendiente;

        try {
            setGuardando(true);
            setErrorModal("");

            const respuesta = await fetch(`${API_URL}/clientes/${cliente.id}/estado`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token()}`
                },
                body: JSON.stringify({ estado: nuevoEstado })
            });

            const datos = await respuesta.json();
            if (!respuesta.ok || !datos.ok) {
                throw new Error(datos.mensaje || "No se pudo cambiar el estado");
            }

            const extra = datos.automatizacion ? ` · ${datos.automatizacion}` : "";
            setMensaje(`${datos.mensaje}${extra}`);
            setModal(null);
            setEstadoPendiente(null);
            await cargarClientes();
            if (clienteActual?.id === cliente.id) {
                const actualizado = await obtenerDetalle(cliente.id);
                setClienteActual(actualizado);
                if (puede("servicios.ver")) {
                    await cargarServiciosCliente(cliente.id);
                }
            }
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const activos = clientes.filter(esActivo).length;
    const noActivos = clientes.length - activos;

    if (cargando && clientes.length === 0) {
        return (
            <div className="clientes-page">
                <div className="clientes-estado-pagina">
                    <i className="fas fa-spinner fa-spin"></i>
                    <p>Cargando clientes...</p>
                </div>
            </div>
        );
    }

    if (permisoDenegado) {
        return (
            <div className="clientes-page">
                <div className="clientes-estado-pagina">
                    <i className="fas fa-lock"></i>
                    <h2>Acceso denegado</h2>
                    <p>No tienes permiso para consultar el módulo de clientes.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="clientes-page">
            <div className="clientes-header">
                <div>
                    <h2>Gestión de clientes</h2>
                    <p>Consulta y administra clientes, planes, datos técnicos y credenciales de red.</p>
                </div>
                {puede("clientes.crear") && (
                    <button
                        className="btn-agregar-cliente saga-btn saga-btn-primary"
                        type="button"
                        onClick={abrirNuevo}
                    >
                        <i className="fas fa-plus"></i> Agregar cliente
                    </button>
                )}
            </div>

            {mensaje && (
                <div className="clientes-exito">
                    <i className="fas fa-check-circle"></i>
                    {mensaje}
                </div>
            )}
            {error && (
                <div className="clientes-error">
                    <i className="fas fa-triangle-exclamation"></i>
                    {error}
                </div>
            )}

            <section className="clientes-resumen">
                <div className="cliente-resumen-card">
                    <div className="resumen-icono"><i className="fas fa-users"></i></div>
                    <div><span>Total de clientes</span><strong>{clientes.length}</strong></div>
                </div>
                <div className="cliente-resumen-card">
                    <div className="resumen-icono activo-icono"><i className="fas fa-user-check"></i></div>
                    <div><span>Clientes activos</span><strong>{activos}</strong></div>
                </div>
                <div className="cliente-resumen-card">
                    <div className="resumen-icono suspendido-icono"><i className="fas fa-user-slash"></i></div>
                    <div><span>Inactivos / baja</span><strong>{noActivos}</strong></div>
                </div>
            </section>

            <section className="clientes-buscador-panel">
                <div className="clientes-buscador-titulo">
                    <div>
                        <h3><i className="fas fa-search"></i>Buscar clientes</h3>
                        <p>Localiza clientes y aplica filtros al listado.</p>
                    </div>
                    <button
                        type="button"
                        className={`btn-filtros saga-btn saga-btn-secondary ${mostrarFiltros ? "activo" : ""}`}
                        onClick={() => setMostrarFiltros(!mostrarFiltros)}
                    >
                        <i className="fas fa-sliders-h"></i> Filtros{" "}
                        <i className={`fas ${mostrarFiltros ? "fa-chevron-up" : "fa-chevron-down"}`}></i>
                    </button>
                </div>

                <div className="busqueda-principal">
                    <i className="fas fa-search"></i>
                    <input
                        type="text"
                        placeholder="Buscar por nombre, folio, teléfono, correo o plan..."
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                    {busqueda && (
                        <button
                            type="button"
                            className="limpiar-busqueda"
                            onClick={() => setBusqueda("")}
                            title="Limpiar búsqueda"
                        >
                            <i className="fas fa-times"></i>
                        </button>
                    )}
                </div>

                {mostrarFiltros && (
                    <div className="filtros-avanzados">
                        <div className="filtro-campo">
                            <label>Estado</label>
                            <select className="saga-select" value={estado} onChange={(e) => setEstado(e.target.value)}>
                                <option value="">Todos</option>
                                <option value="ACTIVO">Activo</option>
                                <option value="INACTIVO">Inactivo</option>
                                <option value="BAJA">Baja</option>
                            </select>
                        </div>
                        <div className="filtro-campo">
                            <label>Plan / paquete</label>
                            <select className="saga-select" value={plan} onChange={(e) => setPlan(e.target.value)}>
                                <option value="">Todos los planes</option>
                                {planesDisponibles.map((p) => (
                                    <option key={p} value={p}>{p}</option>
                                ))}
                            </select>
                        </div>
                        <div className="filtro-campo">
                            <label>Tipo de cliente</label>
                            <select
                                className="saga-select"
                                value={tipoPersona}
                                onChange={(e) => setTipoPersona(e.target.value)}
                            >
                                <option value="">Todos</option>
                                <option value="FISICA">Persona física</option>
                                <option value="MORAL">Persona moral</option>
                            </select>
                        </div>
                        <div className="filtros-acciones">
                            <button
                                type="button"
                                className="btn-limpiar-filtros saga-btn saga-btn-secondary"
                                onClick={limpiarFiltros}
                            >
                                <i className="fas fa-eraser"></i> Limpiar filtros
                            </button>
                        </div>
                    </div>
                )}
            </section>

            <section className="clientes-tabla-contenedor">
                <div className="clientes-tabla-header">
                    <div>
                        <h3>Listado de clientes</h3>
                        <p>{clientesFiltrados.length} clientes encontrados</p>
                    </div>
                    <div className="tabla-controles">
                        <label htmlFor="clientes-por-pagina">Mostrar</label>
                        <select
                            className="saga-select"
                            id="clientes-por-pagina"
                            value={porPagina}
                            onChange={(e) => setPorPagina(Number(e.target.value))}
                        >
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                        </select>
                        <span>registros</span>
                    </div>
                </div>

                <div className="tabla-scroll saga-table-container">
                    <table className="clientes-tabla saga-table">
                        <thead>
                            <tr>
                                <th>Folio</th>
                                <th>Cliente</th>
                                <th>Teléfono</th>
                                <th>Correo electrónico</th>
                                <th>Plan</th>
                                <th>Estado</th>
                                <th>Fecha de alta</th>
                                <th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {clientesPagina.length ? (
                                clientesPagina.map((cliente) => {
                                    const estadoTexto = obtenerEstado(cliente);
                                    return (
                                        <tr key={cliente.id}>
                                            <td><span className="cliente-folio">{cliente.folio || "—"}</span></td>
                                            <td>
                                                <div className="cliente-identidad">
                                                    <div className="cliente-avatar">
                                                        {(cliente.nombre || "?").charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="cliente-nombre-info">
                                                        <span>{cliente.nombre || "Sin nombre"}</span>
                                                        <small>
                                                            {cliente.tipo_persona === "MORAL"
                                                                ? "Persona moral"
                                                                : "Persona física"}
                                                        </small>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>{cliente.telefono || "—"}</td>
                                            <td>{cliente.correo || "—"}</td>
                                            <td>
                                                {cliente.plan_nombre ? (
                                                    <span className="cliente-plan">{cliente.plan_nombre}</span>
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                            <td>
                                                <span
                                                    className={`cliente-estado ${
                                                        esActivo(cliente) ? "estado-activo" : "estado-suspendido"
                                                    }`}
                                                >
                                                    {estadoTexto}
                                                </span>
                                            </td>
                                            <td>{formatearFecha(cliente.fecha_alta)}</td>
                                            <td className="cliente-acciones-celda">
                                                <div className="cliente-acciones">
                                                    <button
                                                        type="button"
                                                        className="accion-btn consultar-btn saga-btn-action saga-btn-view"
                                                        title="Consultar cliente"
                                                        onClick={() => abrirVer(cliente.id, "datos")}
                                                    >
                                                        <i className="fas fa-eye"></i>
                                                    </button>
                                                    {puede("servicios.ver") && (
                                                        <button
                                                            type="button"
                                                            className="accion-btn saga-btn-action"
                                                            title="Gestionar servicios, técnicos y credenciales"
                                                            onClick={() => abrirVer(cliente.id, "servicios")}
                                                        >
                                                            <i className="fas fa-network-wired"></i>
                                                        </button>
                                                    )}
                                                    {puede("clientes.editar") && (
                                                        <button
                                                            type="button"
                                                            className="accion-btn editar-btn saga-btn-action saga-btn-edit"
                                                            title="Actualizar datos del cliente"
                                                            onClick={() => abrirEditar(cliente.id)}
                                                        >
                                                            <i className="fas fa-pen"></i>
                                                        </button>
                                                    )}
                                                    {puede("clientes.estado") && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                className={`accion-btn saga-btn-action ${
                                                                    cliente.estado_cliente === "ACTIVO"
                                                                        ? "estado-directo-inactivar"
                                                                        : "estado-directo-activar"
                                                                }`}
                                                                title={
                                                                    cliente.estado_cliente === "ACTIVO"
                                                                        ? "Inactivar cliente"
                                                                        : "Activar cliente"
                                                                }
                                                                onClick={() =>
                                                                    solicitarCambioEstado(
                                                                        cliente,
                                                                        cliente.estado_cliente === "ACTIVO"
                                                                            ? "INACTIVO"
                                                                            : "ACTIVO"
                                                                    )
                                                                }
                                                            >
                                                                <i
                                                                    className={
                                                                        cliente.estado_cliente === "ACTIVO"
                                                                            ? "fas fa-user-clock"
                                                                            : "fas fa-user-check"
                                                                    }
                                                                ></i>
                                                            </button>
                                                            {cliente.estado_cliente !== "BAJA" && (
                                                                <button
                                                                    type="button"
                                                                    className="accion-btn saga-btn-action estado-directo-baja"
                                                                    title="Dar de baja"
                                                                    onClick={() => solicitarCambioEstado(cliente, "BAJA")}
                                                                >
                                                                    <i className="fas fa-user-slash"></i>
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="8" className="sin-clientes">
                                        <i className="fas fa-search"></i>
                                        <p>No se encontraron clientes.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="clientes-paginacion">
                    <p>
                        {clientesFiltrados.length === 0
                            ? "Mostrando 0 registros"
                            : `Mostrando ${inicio + 1} a ${Math.min(
                                  inicio + porPagina,
                                  clientesFiltrados.length
                              )} de ${clientesFiltrados.length} registros`}
                    </p>
                    <div className="paginacion-botones">
                        <button
                            type="button"
                            disabled={pagina === 1}
                            onClick={() => setPagina((p) => Math.max(1, p - 1))}
                        >
                            <i className="fas fa-chevron-left"></i>Anterior
                        </button>
                        <span>Página {pagina} de {totalPaginas}</span>
                        <button
                            type="button"
                            disabled={pagina >= totalPaginas}
                            onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                        >
                            Siguiente<i className="fas fa-chevron-right"></i>
                        </button>
                    </div>
                </div>
            </section>

            {/* MODAL CREAR / EDITAR CLIENTE */}
            {modal === "form" && (
                <div
                    className="saga-modal-overlay clientes-modal-overlay"
                    onMouseDown={(e) => e.target === e.currentTarget && !guardando && setModal(null)}
                >
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>{clienteActual ? "Editar cliente" : "Agregar cliente"}</h2>
                                {clienteActual && <p>{clienteActual.folio}</p>}
                            </div>
                            <button
                                type="button"
                                className="saga-btn-close"
                                onClick={() => !guardando && setModal(null)}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form className="clientes-modal-form" onSubmit={guardarCliente}>
                            <div className="saga-modal-body clientes-form">
                                {errorModal && (
                                    <div className="clientes-error">
                                        <i className="fas fa-circle-exclamation"></i>
                                        {errorModal}
                                    </div>
                                )}

                                {clienteActual && puede("servicios.ver") && (
                                    <div className="servicio-aviso">
                                        <i className="fas fa-circle-info"></i>
                                        <div>
                                            <strong>Planes, técnicos y credenciales</strong>
                                            <span>
                                                Para cambiar paquete, ver/editar datos de red o claves PPPoE/Xtream, abre{" "}
                                                <button
                                                    type="button"
                                                    className="saga-btn saga-btn-secondary"
                                                    onClick={() => {
                                                        setModal(null);
                                                        abrirVer(clienteActual.id, "servicios");
                                                    }}
                                                >
                                                    Administrar servicios
                                                </button>
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <h3 className="clientes-seccion-titulo">
                                    <span className="clientes-seccion-icono"><i className="fas fa-id-card"></i></span>
                                    <span>Identificación<small>Datos principales del cliente</small></span>
                                </h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group">
                                        <span>Tipo de cliente</span>
                                        <select className="saga-select" name="tipo_persona" value={form.tipo_persona} onChange={cambiarCampo} required>
                                            <option value="FISICA">Persona física</option>
                                            <option value="MORAL">Persona moral</option>
                                        </select>
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Nombre(s) *</span>
                                        <input className="saga-input" name="nombres" value={form.nombres} onChange={cambiarCampo} maxLength="150" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Apellido paterno</span>
                                        <input className="saga-input" name="apellido_paterno" value={form.apellido_paterno} onChange={cambiarCampo} maxLength="100" />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Apellido materno</span>
                                        <input className="saga-input" name="apellido_materno" value={form.apellido_materno} onChange={cambiarCampo} maxLength="100" />
                                    </label>
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Nombre comercial</span>
                                        <input className="saga-input" name="nombre_comercial" value={form.nombre_comercial} onChange={cambiarCampo} maxLength="180" />
                                    </label>
                                </div>

                                <h3 className="clientes-seccion-titulo">
                                    <span className="clientes-seccion-icono"><i className="fas fa-address-book"></i></span>
                                    <span>Contacto<small>Medios para comunicarse con el cliente</small></span>
                                </h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group">
                                        <span>Teléfono *</span>
                                        <input className="saga-input" name="telefono" type="tel" value={form.telefono} onChange={cambiarCampo} maxLength="190" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>WhatsApp</span>
                                        <input className="saga-input" name="whatsapp" value={form.whatsapp} onChange={cambiarCampo} maxLength="190" />
                                    </label>
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Correo electrónico</span>
                                        <input className="saga-input" type="email" name="correo" value={form.correo} onChange={cambiarCampo} maxLength="190" />
                                    </label>
                                </div>

                                <h3 className="clientes-seccion-titulo">
                                    <span className="clientes-seccion-icono"><i className="fas fa-location-dot"></i></span>
                                    <span>Domicilio<small>Ubicación y referencias del cliente</small></span>
                                </h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Calle *</span>
                                        <input className="saga-input" name="calle" value={form.calle} onChange={cambiarCampo} maxLength="180" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Núm. exterior *</span>
                                        <input className="saga-input" name="numero_exterior" value={form.numero_exterior} onChange={cambiarCampo} maxLength="30" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Núm. interior</span>
                                        <input className="saga-input" name="numero_interior" value={form.numero_interior} onChange={cambiarCampo} maxLength="30" />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Colonia *</span>
                                        <input className="saga-input" name="colonia" value={form.colonia} onChange={cambiarCampo} maxLength="150" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Código postal *</span>
                                        <input className="saga-input" name="codigo_postal" value={form.codigo_postal} onChange={cambiarCampo} maxLength="10" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Municipio *</span>
                                        <input className="saga-input" name="municipio" value={form.municipio} onChange={cambiarCampo} maxLength="150" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Estado *</span>
                                        <input className="saga-input" name="estado_geografico" value={form.estado_geografico} onChange={cambiarCampo} maxLength="120" required />
                                    </label>
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Referencias</span>
                                        <textarea className="saga-textarea" name="referencias" value={form.referencias} onChange={cambiarCampo} rows="2" />
                                    </label>
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Observaciones</span>
                                        <textarea className="saga-textarea" name="observaciones" value={form.observaciones} onChange={cambiarCampo} rows="2" />
                                    </label>
                                </div>
                            </div>
                            <div className="saga-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)} disabled={guardando}>
                                    Cancelar
                                </button>
                                <button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? (
                                        <><i className="fas fa-spinner fa-spin"></i>Guardando...</>
                                    ) : (
                                        <><i className="fas fa-save"></i>{clienteActual ? "Guardar cambios" : "Crear cliente"}</>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CLIENTE CREADO */}
            {modal === "creado" && clienteActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal clientes-modal clientes-modal-exito">
                        <div className="saga-modal-header">
                            <div>
                                <h2>Cliente creado</h2>
                                <p>{clienteActual.folio}</p>
                            </div>
                            <button type="button" className="saga-btn-close" onClick={() => setModal(null)}>
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <div className="saga-modal-body cliente-creado-body">
                            <div className="cliente-creado-icono"><i className="fas fa-check"></i></div>
                            <h3>{clienteActual.nombres} {clienteActual.apellido_paterno || ""}</h3>
                            <p>El cliente ya está registrado. Puedes cerrar o agregar ahora su servicio.</p>
                        </div>
                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)}>
                                Cerrar
                            </button>
                            {puede("servicios.crear") && (
                                <button type="button" className="saga-btn saga-btn-primary" onClick={() => abrirAgregarServicio(clienteActual)}>
                                    <i className="fas fa-plus"></i> Agregar servicio
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL CAMBIAR ESTADO */}
            {modal === "estado" && estadoPendiente && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className={`saga-modal clientes-estado-modal estado-${estadoPendiente.nuevoEstado.toLowerCase()}`}>
                        <div className="saga-modal-header">
                            <div>
                                <h2>
                                    {estadoPendiente.nuevoEstado === "ACTIVO"
                                        ? "Activar cliente"
                                        : estadoPendiente.nuevoEstado === "INACTIVO"
                                            ? "Inactivar cliente"
                                            : "Dar de baja al cliente"}
                                </h2>
                                <p>{estadoPendiente.cliente.folio}</p>
                            </div>
                            <button type="button" className="saga-btn-close" disabled={guardando} onClick={() => setModal(null)}>
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <div className="saga-modal-body clientes-estado-body">
                            <div className="clientes-estado-icono">
                                <i className={estadoPendiente.nuevoEstado === "ACTIVO" ? "fas fa-user-check" : estadoPendiente.nuevoEstado === "INACTIVO" ? "fas fa-user-clock" : "fas fa-user-slash"}></i>
                            </div>
                            <h3>{estadoPendiente.cliente.nombre || estadoPendiente.cliente.folio}</h3>
                            {estadoPendiente.nuevoEstado === "INACTIVO" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Automatización de servicios</strong>
                                    <p>El cliente pasará a <b>Inactivo</b> y todos sus servicios en <b>Activo</b> pasarán a <b>Suspendido</b>.</p>
                                </div>
                            )}
                            {estadoPendiente.nuevoEstado === "BAJA" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Proceso de baja automático</strong>
                                    <p>El cliente pasará a <b>Baja</b>. Sus servicios no dados de baja pasarán a <b>En proceso de baja</b>.</p>
                                </div>
                            )}
                            {estadoPendiente.nuevoEstado === "ACTIVO" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Reactivación del cliente</strong>
                                    <p>El cliente volverá a <b>Activo</b>. Sus servicios no se reactivarán automáticamente.</p>
                                </div>
                            )}
                            {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                        </div>
                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => setModal(null)}>Cancelar</button>
                            <button
                                type="button"
                                className={`saga-btn ${estadoPendiente.nuevoEstado === "ACTIVO" ? "saga-btn-success" : "saga-btn-danger"}`}
                                disabled={guardando}
                                onClick={confirmarCambioEstado}
                            >
                                {guardando ? <><i className="fas fa-spinner fa-spin"></i>Procesando...</> : "Confirmar"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL AGREGAR SERVICIO */}
            {modal === "servicio" && clienteActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal saga-modal-lg clientes-modal servicio-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>Agregar servicio</h2>
                                <p>{clienteActual.folio} · {clienteActual.nombres}</p>
                            </div>
                            <button
                                type="button"
                                className="saga-btn-close"
                                onClick={() => {
                                    if (!guardando) {
                                        setPestanaDetalle("servicios");
                                        setModal("ver");
                                    }
                                }}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form className="servicio-modal-form" onSubmit={guardarServicio}>
                            <div className="saga-modal-body clientes-form servicio-modal-body">
                                {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                                <div className="servicio-aviso">
                                    <i className="fas fa-circle-info"></i>
                                    <div>
                                        <strong>{servicioForm.modo_registro === "EXISTENTE" ? "Servicio actual de producción" : "Alta comercial"}</strong>
                                        <span>
                                            {servicioForm.modo_registro === "EXISTENTE"
                                                ? "Se guardará En migración. Después podrás registrar sus datos técnicos y credenciales PPPoE/Xtream sin entrar a MikroTik o Xtream."
                                                : "El servicio quedará Pendiente de instalación. Podrás completar sus datos técnicos y credenciales aquí mismo."}
                                        </span>
                                    </div>
                                </div>

                                <div className="clientes-form-grid">
                                    <div className="saga-form-group clientes-span-2 servicio-modo">
                                        <span>¿Qué vas a registrar? *</span>
                                        <div className="servicio-modo-opciones">
                                            <button
                                                type="button"
                                                className={`servicio-modo-btn ${servicioForm.modo_registro === "NUEVO" ? "activo" : ""}`}
                                                onClick={() => setServicioForm({ ...servicioForm, modo_registro: "NUEVO" })}
                                            >
                                                <i className="fas fa-screwdriver-wrench"></i>
                                                <span><strong>Servicio nuevo</strong><small>Requiere instalación</small></span>
                                            </button>
                                            <button
                                                type="button"
                                                className={`servicio-modo-btn ${servicioForm.modo_registro === "EXISTENTE" ? "activo" : ""}`}
                                                onClick={() => setServicioForm({ ...servicioForm, modo_registro: "EXISTENTE" })}
                                            >
                                                <i className="fas fa-tower-broadcast"></i>
                                                <span><strong>Servicio existente</strong><small>Ya opera en producción</small></span>
                                            </button>
                                        </div>
                                    </div>

                                    <label className="saga-form-group">
                                        <span>Tipo de servicio *</span>
                                        <select
                                            className="saga-select"
                                            value={servicioForm.tipo_servicio_codigo}
                                            onChange={(e) => setServicioForm({ ...servicioForm, tipo_servicio_codigo: e.target.value })}
                                            required
                                        >
                                            {catalogosServicio.tipos.map((x) => (
                                                <option key={x.id} value={x.codigo}>{x.nombre}</option>
                                            ))}
                                        </select>
                                    </label>

                                    <label className="saga-form-group">
                                        <span>Zona *</span>
                                        <select
                                            className="saga-select"
                                            value={servicioForm.zona_id}
                                            onChange={(e) => setServicioForm({ ...servicioForm, zona_id: e.target.value })}
                                            required
                                        >
                                            {catalogosServicio.zonas.map((x) => (
                                                <option key={x.id} value={x.id}>{x.nombre}</option>
                                            ))}
                                        </select>
                                    </label>

                                    {servicioForm.tipo_servicio_codigo === "INTERNET" ? (
                                        <label className="saga-form-group clientes-span-2">
                                            <span>Plan de Internet *</span>
                                            <select
                                                className="saga-select"
                                                value={servicioForm.plan_internet_id}
                                                onChange={(e) => setServicioForm({ ...servicioForm, plan_internet_id: e.target.value })}
                                                required
                                            >
                                                {catalogosServicio.planes.length === 0 && <option value="">No hay planes disponibles</option>}
                                                {catalogosServicio.planes.map((x) => (
                                                    <option key={x.id} value={x.id}>
                                                        {x.nombre} · {x.velocidad_bajada_mbps}/{x.velocidad_subida_mbps} Mbps · ${Number(x.precio).toFixed(2)}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    ) : (
                                        <label className="saga-form-group clientes-span-2">
                                            <span>Paquete de televisión *</span>
                                            <select
                                                className="saga-select"
                                                value={servicioForm.paquete_tv_id}
                                                onChange={(e) => setServicioForm({ ...servicioForm, paquete_tv_id: e.target.value })}
                                                required
                                                disabled={catalogosServicio.paquetes_tv.length === 0}
                                            >
                                                {catalogosServicio.paquetes_tv.length === 0 && <option value="">No hay paquetes de TV registrados</option>}
                                                {catalogosServicio.paquetes_tv.map((x) => (
                                                    <option key={x.id} value={x.id}>{x.nombre} · ${Number(x.precio).toFixed(2)}</option>
                                                ))}
                                            </select>
                                        </label>
                                    )}

                                    <label className="saga-form-group">
                                        <span>Fecha de alta *</span>
                                        <input className="saga-input" type="date" value={servicioForm.fecha_alta} onChange={(e) => setServicioForm({ ...servicioForm, fecha_alta: e.target.value })} required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Día de corte *</span>
                                        <input className="saga-input" type="number" min="1" max="31" value={servicioForm.dia_corte} onChange={(e) => setServicioForm({ ...servicioForm, dia_corte: e.target.value })} placeholder="Ej. 10" required />
                                    </label>
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Nombre del servicio</span>
                                        <input className="saga-input" value={servicioForm.nombre_servicio} onChange={(e) => setServicioForm({ ...servicioForm, nombre_servicio: e.target.value })} />
                                    </label>

                                    <div className="clientes-span-2 servicio-condiciones-toggle">
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={servicioForm.condiciones_especiales}
                                                onChange={(e) => setServicioForm({ ...servicioForm, condiciones_especiales: e.target.checked })}
                                            />
                                            <span><strong>Condiciones especiales</strong><small>Acuerdo distinto al estándar</small></span>
                                        </label>
                                    </div>

                                    {servicioForm.condiciones_especiales && (
                                        <>
                                            <label className="saga-form-group">
                                                <span>Precio personalizado</span>
                                                <input className="saga-input" type="number" min="0" step="0.01" value={servicioForm.precio_personalizado} onChange={(e) => setServicioForm({ ...servicioForm, precio_personalizado: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Días de gracia</span>
                                                <input className="saga-input" type="number" min="0" value={servicioForm.dias_gracia} onChange={(e) => setServicioForm({ ...servicioForm, dias_gracia: e.target.value })} />
                                            </label>
                                            <div className="servicio-switches clientes-span-2">
                                                <label>
                                                    <input type="checkbox" checked={servicioForm.suspension_automatica} onChange={(e) => setServicioForm({ ...servicioForm, suspension_automatica: e.target.checked })} />
                                                    Suspensión automática
                                                </label>
                                                <label>
                                                    <input type="checkbox" checked={servicioForm.reactivacion_automatica} onChange={(e) => setServicioForm({ ...servicioForm, reactivacion_automatica: e.target.checked })} />
                                                    Reactivación automática
                                                </label>
                                            </div>
                                        </>
                                    )}

                                    <label className="saga-form-group clientes-span-2">
                                        <span>Observaciones</span>
                                        <textarea className="saga-textarea" rows="2" value={servicioForm.observaciones} onChange={(e) => setServicioForm({ ...servicioForm, observaciones: e.target.value })} />
                                    </label>
                                </div>
                            </div>
                            <div className="saga-modal-footer servicio-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary" onClick={() => { setPestanaDetalle("servicios"); setModal("ver"); }} disabled={guardando}>
                                    Finalizar sin agregar
                                </button>
                                <button type="submit" name="accion" value="otro" className="saga-btn saga-btn-secondary servicio-btn-otro" disabled={guardando}>
                                    <i className="fas fa-plus"></i> Guardar y agregar otro
                                </button>
                                <button type="submit" name="accion" value="finalizar" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</> : <><i className="fas fa-check"></i>Guardar y finalizar</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CAMBIAR PAQUETE */}
            {modal === "paquete" && clienteActual && servicioPaqueteActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal clientes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>Cambiar paquete del servicio</h2>
                                <p>{servicioPaqueteActual.folio} · {clienteActual.nombres}</p>
                            </div>
                            <button
                                type="button"
                                className="saga-btn-close"
                                disabled={guardando}
                                onClick={() => { setServicioPaqueteActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form onSubmit={guardarPaqueteServicio}>
                            <div className="saga-modal-body clientes-form">
                                {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                                <div className="clientes-form-grid">
                                    <div className="saga-form-group clientes-span-2">
                                        <span>Actual</span>
                                        <strong>
                                            {servicioPaqueteActual.tipo_codigo === "INTERNET"
                                                ? servicioPaqueteActual.plan_nombre || "Sin plan"
                                                : servicioPaqueteActual.paquete_tv_nombre || "Sin paquete"}
                                        </strong>
                                    </div>
                                    {servicioPaqueteActual.tipo_codigo === "INTERNET" ? (
                                        <label className="saga-form-group clientes-span-2">
                                            <span>Nuevo plan de Internet *</span>
                                            <select className="saga-select" value={paqueteForm.plan_internet_id} onChange={(e) => setPaqueteForm({ ...paqueteForm, plan_internet_id: e.target.value })} required>
                                                <option value="">Selecciona un plan</option>
                                                {catalogosServicio.planes.map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.nombre} · {p.velocidad_bajada_mbps}/{p.velocidad_subida_mbps} Mbps · ${Number(p.precio).toFixed(2)}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    ) : (
                                        <label className="saga-form-group clientes-span-2">
                                            <span>Nuevo paquete de televisión *</span>
                                            <select className="saga-select" value={paqueteForm.paquete_tv_id} onChange={(e) => setPaqueteForm({ ...paqueteForm, paquete_tv_id: e.target.value })} required>
                                                <option value="">Selecciona un paquete</option>
                                                {catalogosServicio.paquetes_tv.map((ptv) => (
                                                    <option key={ptv.id} value={ptv.id}>{ptv.nombre} · ${Number(ptv.precio).toFixed(2)}</option>
                                                ))}
                                            </select>
                                        </label>
                                    )}
                                    <label className="saga-form-group clientes-span-2">
                                        <span>Motivo del cambio</span>
                                        <textarea className="saga-textarea" rows="2" value={paqueteForm.motivo} onChange={(e) => setPaqueteForm({ ...paqueteForm, motivo: e.target.value })} />
                                    </label>
                                </div>
                            </div>
                            <div className="saga-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => { setServicioPaqueteActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}>Cancelar</button>
                                <button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</> : <><i className="fas fa-save"></i>Guardar paquete</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL DATOS TÉCNICOS (servicios_internet / servicios_tv) */}
            {modal === "tecnicos" && clienteActual && servicioTecnicoActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>Datos técnicos del servicio</h2>
                                <p>{servicioTecnicoActual.folio} · {servicioTecnicoActual.tipo_nombre}</p>
                            </div>
                            <button
                                type="button"
                                className="saga-btn-close"
                                disabled={guardando}
                                onClick={() => { setServicioTecnicoActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form onSubmit={guardarDatosTecnicos}>
                            <div className="saga-modal-body clientes-form">
                                {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                                <div className="clientes-form-grid">
                                    {servicioTecnicoActual.tipo_codigo === "INTERNET" ? (
                                        <>
                                            <label className="saga-form-group">
                                                <span>Tecnología</span>
                                                <select className="saga-select" value={tecnicosForm.tecnologia} onChange={(e) => setTecnicosForm({ ...tecnicosForm, tecnologia: e.target.value })}>
                                                    <option value="INALAMBRICO">INALAMBRICO</option>
                                                    <option value="FIBRA">FIBRA</option>
                                                    <option value="ETHERNET">ETHERNET</option>
                                                    <option value="OTRA">OTRA</option>
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>IP asignada</span>
                                                <input className="saga-input" value={tecnicosForm.ip_asignada} onChange={(e) => setTecnicosForm({ ...tecnicosForm, ip_asignada: e.target.value })} placeholder="Ej. 10.10.20.15" />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>MAC cliente</span>
                                                <input className="saga-input" value={tecnicosForm.mac_cliente} onChange={(e) => setTecnicosForm({ ...tecnicosForm, mac_cliente: e.target.value })} placeholder="Ej. AA:BB:CC:DD:EE:FF" />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Perfil de red</span>
                                                <input className="saga-input" value={tecnicosForm.perfil_red} onChange={(e) => setTecnicosForm({ ...tecnicosForm, perfil_red: e.target.value })} placeholder="Ej. plan-300m" />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Router MikroTik</span>
                                                <select className="saga-select" value={tecnicosForm.router_mikrotik_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, router_mikrotik_id: e.target.value })}>
                                                    <option value="">Sin asignar</option>
                                                    {catalogosRed.routers.map((r) => (
                                                        <option key={r.id} value={r.id}>{r.codigo} · {r.nombre} ({r.estado})</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Nodo</span>
                                                <select className="saga-select" value={tecnicosForm.nodo_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, nodo_id: e.target.value })}>
                                                    <option value="">Sin asignar</option>
                                                    {catalogosRed.nodos.map((n) => (
                                                        <option key={n.id} value={n.id}>{n.codigo} · {n.nombre}</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Sector</span>
                                                <select className="saga-select" value={tecnicosForm.sector_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, sector_id: e.target.value })}>
                                                    <option value="">Sin asignar</option>
                                                    {catalogosRed.sectores.map((s) => (
                                                        <option key={s.id} value={s.id}>{s.codigo} · {s.nombre}</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>NAP</span>
                                                <select className="saga-select" value={tecnicosForm.puerto_nap_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, puerto_nap_id: e.target.value })}>
                                                    <option value="">Sin asignar</option>
                                                    {catalogosRed.naps.map((p) => (
                                                        <option key={p.id} value={p.id}>{p.codigo} · {p.nombre || "NAP"}</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group clientes-span-2">
                                                <span>ID VLAN</span>
                                                <input className="saga-input" type="number" min="1" value={tecnicosForm.vlan_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, vlan_id: e.target.value })} placeholder="Opcional" />
                                            </label>
                                        </>
                                    ) : (
                                        <>
                                            <label className="saga-form-group">
                                                <span>Medio de conexión</span>
                                                <select className="saga-select" value={tecnicosForm.medio_conexion} onChange={(e) => setTecnicosForm({ ...tecnicosForm, medio_conexion: e.target.value })}>
                                                    <option value="ETHERNET">ETHERNET</option>
                                                    <option value="FIBRA">FIBRA</option>
                                                    <option value="INALAMBRICO">INALAMBRICO</option>
                                                    <option value="COAXIAL">COAXIAL</option>
                                                    <option value="OTRO">OTRO</option>
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Modo de entrega</span>
                                                <select className="saga-select" value={tecnicosForm.modo_entrega} onChange={(e) => setTecnicosForm({ ...tecnicosForm, modo_entrega: e.target.value })}>
                                                    <option value="UNICAST">UNICAST</option>
                                                    <option value="MULTICAST">MULTICAST</option>
                                                    <option value="MIXTO">MIXTO</option>
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Puerto cliente</span>
                                                <input className="saga-input" value={tecnicosForm.puerto_cliente} onChange={(e) => setTecnicosForm({ ...tecnicosForm, puerto_cliente: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>ID Servidor Xtream</span>
                                                <input className="saga-input" type="number" min="1" value={tecnicosForm.servidor_xtream_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, servidor_xtream_id: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Router MikroTik</span>
                                                <select className="saga-select" value={tecnicosForm.router_mikrotik_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, router_mikrotik_id: e.target.value })}>
                                                    <option value="">Sin asignar</option>
                                                    {catalogosRed.routers.map((r) => (
                                                        <option key={r.id} value={r.id}>{r.codigo} · {r.nombre}</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>ID VLAN</span>
                                                <input className="saga-input" type="number" min="1" value={tecnicosForm.vlan_id} onChange={(e) => setTecnicosForm({ ...tecnicosForm, vlan_id: e.target.value })} />
                                            </label>
                                        </>
                                    )}
                                </div>
                            </div>
                            <div className="saga-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => { setServicioTecnicoActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}>Cancelar</button>
                                <button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</> : <><i className="fas fa-save"></i>Guardar datos técnicos</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CREDENCIALES (cuentas_pppoe / cuentas_xtream) */}
            {modal === "credenciales" && clienteActual && servicioCredencialActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>
                                    {servicioCredencialActual.tipo_codigo === "INTERNET"
                                        ? "Cuenta PPPoE (MikroTik)"
                                        : "Cuenta Xtream (Televisión)"}
                                </h2>
                                <p>{servicioCredencialActual.folio} · {clienteActual.nombres}</p>
                            </div>
                            <button
                                type="button"
                                className="saga-btn-close"
                                disabled={guardando}
                                onClick={() => { setServicioCredencialActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form onSubmit={guardarCredenciales}>
                            <div className="saga-modal-body clientes-form">
                                {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                                <div className="clientes-form-grid">
                                    {servicioCredencialActual.tipo_codigo === "INTERNET" ? (
                                        <>
                                            <label className="saga-form-group">
                                                <span>Router MikroTik *</span>
                                                <select className="saga-select" value={credencialesForm.router_mikrotik_id} onChange={(e) => setCredencialesForm({ ...credencialesForm, router_mikrotik_id: e.target.value })} required>
                                                    <option value="">Selecciona un router</option>
                                                    {catalogosRed.routers.map((r) => (
                                                        <option key={r.id} value={r.id}>{r.codigo} · {r.nombre} ({r.host})</option>
                                                    ))}
                                                </select>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Usuario PPPoE *</span>
                                                <input className="saga-input" value={credencialesForm.username_pppoe} onChange={(e) => setCredencialesForm({ ...credencialesForm, username_pppoe: e.target.value })} required />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Contraseña PPPoE</span>
                                                <div className="cliente-clave-input">
                                                    <input
                                                        className="saga-input"
                                                        type={mostrarPasswordModal ? "text" : "password"}
                                                        value={credencialesForm.password}
                                                        onChange={(e) => setCredencialesForm({ ...credencialesForm, password: e.target.value })}
                                                        placeholder="Dejar vacía para conservar la actual"
                                                    />
                                                    <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setMostrarPasswordModal((v) => !v)}>
                                                        <i className={`fas ${mostrarPasswordModal ? "fa-eye-slash" : "fa-eye"}`}></i>
                                                    </button>
                                                </div>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Perfil MikroTik</span>
                                                <input className="saga-input" value={credencialesForm.perfil_mikrotik} onChange={(e) => setCredencialesForm({ ...credencialesForm, perfil_mikrotik: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>IP remota</span>
                                                <input className="saga-input" value={credencialesForm.ip_remota} onChange={(e) => setCredencialesForm({ ...credencialesForm, ip_remota: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>IP local</span>
                                                <input className="saga-input" value={credencialesForm.ip_local} onChange={(e) => setCredencialesForm({ ...credencialesForm, ip_local: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Caller ID / MAC</span>
                                                <input className="saga-input" value={credencialesForm.caller_id} onChange={(e) => setCredencialesForm({ ...credencialesForm, caller_id: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Estado deseado</span>
                                                <select className="saga-select" value={credencialesForm.estado_deseado} onChange={(e) => setCredencialesForm({ ...credencialesForm, estado_deseado: e.target.value })}>
                                                    <option value="ACTIVA">ACTIVA</option>
                                                    <option value="SUSPENDIDA">SUSPENDIDA</option>
                                                    <option value="DESHABILITADA">DESHABILITADA</option>
                                                </select>
                                            </label>
                                            <label className="saga-form-group clientes-span-2">
                                                <span>Comentario MikroTik</span>
                                                <textarea className="saga-textarea" rows="2" value={credencialesForm.comentario_mikrotik} onChange={(e) => setCredencialesForm({ ...credencialesForm, comentario_mikrotik: e.target.value })} />
                                            </label>
                                        </>
                                    ) : (
                                        <>
                                            <label className="saga-form-group">
                                                <span>ID Servidor Xtream *</span>
                                                <input className="saga-input" type="number" min="1" value={credencialesForm.servidor_xtream_id} onChange={(e) => setCredencialesForm({ ...credencialesForm, servidor_xtream_id: e.target.value })} required />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Usuario Xtream *</span>
                                                <input className="saga-input" value={credencialesForm.username} onChange={(e) => setCredencialesForm({ ...credencialesForm, username: e.target.value })} required />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Contraseña Xtream</span>
                                                <div className="cliente-clave-input">
                                                    <input
                                                        className="saga-input"
                                                        type={mostrarPasswordModal ? "text" : "password"}
                                                        value={credencialesForm.password}
                                                        onChange={(e) => setCredencialesForm({ ...credencialesForm, password: e.target.value })}
                                                        placeholder="Dejar vacía para conservar la actual"
                                                    />
                                                    <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setMostrarPasswordModal((v) => !v)}>
                                                        <i className={`fas ${mostrarPasswordModal ? "fa-eye-slash" : "fa-eye"}`}></i>
                                                    </button>
                                                </div>
                                            </label>
                                            <label className="saga-form-group">
                                                <span>ID externo</span>
                                                <input className="saga-input" value={credencialesForm.identificador_externo} onChange={(e) => setCredencialesForm({ ...credencialesForm, identificador_externo: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Conexiones máximas</span>
                                                <input className="saga-input" type="number" min="1" value={credencialesForm.conexiones_maximas} onChange={(e) => setCredencialesForm({ ...credencialesForm, conexiones_maximas: e.target.value })} />
                                            </label>
                                            <label className="saga-form-group">
                                                <span>Estado</span>
                                                <select className="saga-select" value={credencialesForm.estado} onChange={(e) => setCredencialesForm({ ...credencialesForm, estado: e.target.value })}>
                                                    <option value="ACTIVA">ACTIVA</option>
                                                    <option value="SUSPENDIDA">SUSPENDIDA</option>
                                                    <option value="EXPIRADA">EXPIRADA</option>
                                                    <option value="DESHABILITADA">DESHABILITADA</option>
                                                    <option value="DESCONOCIDA">DESCONOCIDA</option>
                                                </select>
                                            </label>
                                            <label className="saga-form-group clientes-span-2">
                                                <span>Fecha de expiración</span>
                                                <input className="saga-input" type="datetime-local" value={credencialesForm.fecha_expiracion} onChange={(e) => setCredencialesForm({ ...credencialesForm, fecha_expiracion: e.target.value })} />
                                            </label>
                                        </>
                                    )}
                                </div>
                            </div>
                            <div className="saga-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => { setServicioCredencialActual(null); setPestanaDetalle("servicios"); setModal("ver"); }}>Cancelar</button>
                                <button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</> : <><i className="fas fa-save"></i>Guardar credenciales</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CONSULTA CON PESTAÑAS: DATOS GENERALES Y SERVICIOS */}
            {modal === "ver" && clienteActual && (
                <div
                    className="saga-modal-overlay clientes-modal-overlay"
                    onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}
                >
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>
                                    {clienteActual.nombres} {clienteActual.apellido_paterno || ""}{" "}
                                    {clienteActual.apellido_materno || ""}
                                </h2>
                                <p>{clienteActual.folio}</p>
                            </div>
                            <button type="button" className="saga-btn-close" onClick={() => setModal(null)}>
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <div className="saga-modal-body">
                            <div className="cliente-pestanas" role="tablist">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={pestanaDetalle === "datos"}
                                    className={`cliente-pestana-btn ${pestanaDetalle === "datos" ? "activa" : ""}`}
                                    onClick={() => setPestanaDetalle("datos")}
                                >
                                    <i className="fas fa-id-card"></i> Datos del cliente
                                </button>

                                {puede("servicios.ver") && (
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={pestanaDetalle === "servicios"}
                                        className={`cliente-pestana-btn ${pestanaDetalle === "servicios" ? "activa" : ""}`}
                                        onClick={async () => {
                                            setPestanaDetalle("servicios");
                                            if (!serviciosCliente.length) {
                                                await cargarServiciosCliente(clienteActual.id);
                                            }
                                        }}
                                    >
                                        <i className="fas fa-network-wired"></i> Servicios ({serviciosCliente.length})
                                    </button>
                                )}
                            </div>

                            {pestanaDetalle === "datos" && (
                                <div className="cliente-detalle-grid">
                                    <div>
                                        <span>Tipo</span>
                                        <strong>{clienteActual.tipo_persona === "MORAL" ? "Persona moral" : "Persona física"}</strong>
                                    </div>
                                    <div>
                                        <span>Estado</span>
                                        <strong>{clienteActual.estado}</strong>
                                    </div>
                                    <div>
                                        <span>Fecha de alta</span>
                                        <strong>{formatearFecha(clienteActual.fecha_alta)}</strong>
                                    </div>
                                    <div>
                                        <span>Teléfono</span>
                                        <strong>{clienteActual.telefono || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>WhatsApp</span>
                                        <strong>{clienteActual.whatsapp || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Correo</span>
                                        <strong>{clienteActual.correo || "—"}</strong>
                                    </div>
                                    <div className="clientes-span-2">
                                        <span>Domicilio</span>
                                        <strong>
                                            {[
                                                clienteActual.calle,
                                                clienteActual.numero_exterior && `#${clienteActual.numero_exterior}`,
                                                clienteActual.numero_interior && `Int. ${clienteActual.numero_interior}`,
                                                clienteActual.colonia,
                                                clienteActual.codigo_postal && `CP ${clienteActual.codigo_postal}`,
                                                clienteActual.municipio,
                                                clienteActual.estado_geografico
                                            ]
                                                .filter(Boolean)
                                                .join(", ") || "—"}
                                        </strong>
                                    </div>
                                    <div className="clientes-span-2">
                                        <span>Referencias</span>
                                        <strong>{clienteActual.referencias || "—"}</strong>
                                    </div>
                                    <div className="clientes-span-2">
                                        <span>Observaciones</span>
                                        <strong>{clienteActual.observaciones || "—"}</strong>
                                    </div>
                                </div>
                            )}

                            {pestanaDetalle === "servicios" && puede("servicios.ver") && (
                                <section className="cliente-servicios-seccion">
                                    <div className="cliente-servicios-header">
                                        <div>
                                            <h3>Servicios contratados</h3>
                                            <p>{serviciosCliente.length} servicio(s) · Consulta y edita plan, red y credenciales sin entrar a MikroTik/Xtream</p>
                                        </div>
                                        {puede("servicios.crear") && (
                                            <button type="button" className="saga-btn saga-btn-primary" onClick={() => abrirAgregarServicio(clienteActual)}>
                                                <i className="fas fa-plus"></i> Agregar servicio
                                            </button>
                                        )}
                                    </div>

                                    {cargandoServicios ? (
                                        <div className="cliente-servicios-vacio">
                                            <i className="fas fa-spinner fa-spin"></i>
                                            <p>Cargando servicios...</p>
                                        </div>
                                    ) : (
                                        <div className="cliente-servicios-lista">
                                            {serviciosCliente.length ? (
                                                serviciosCliente.map((s) => {
                                                    const paqueteEtiqueta =
                                                        s.tipo_codigo === "INTERNET"
                                                            ? s.plan_nombre || "Sin plan"
                                                            : s.paquete_tv_nombre || "Sin paquete";
                                                    const precioEfectivo =
                                                        formatearMoneda(s.precio_personalizado) ||
                                                        formatearMoneda(
                                                            s.tipo_codigo === "INTERNET"
                                                                ? s.plan_precio
                                                                : s.paquete_tv_precio
                                                        );
                                                    const claveVisible = Boolean(clavesVisiblesPorServicio[s.id]);

                                                    return (
                                                        <article className="cliente-servicio-card" key={s.id}>
                                                            <div className="cliente-servicio-icono">
                                                                <i className={s.tipo_codigo === "INTERNET" ? "fas fa-wifi" : "fas fa-tv"}></i>
                                                            </div>
                                                            <div className="cliente-servicio-info">
                                                                <div className="cliente-servicio-titulo">
                                                                    <strong>{s.nombre_servicio || s.tipo_nombre}</strong>
                                                                    <span className={`servicio-estado servicio-${String(s.estado_codigo || "").toLowerCase()}`}>
                                                                        {s.estado_nombre}
                                                                    </span>
                                                                </div>
                                                                <span>
                                                                    {s.folio} · {s.zona_nombre}
                                                                    {s.dia_corte ? ` · Corte día ${s.dia_corte}` : ""}
                                                                </span>
                                                                <small>
                                                                    {paqueteEtiqueta}
                                                                    {precioEfectivo ? ` · ${precioEfectivo}/mes` : ""}
                                                                    {s.router_nombre ? ` · Router: ${s.router_nombre} (${s.router_estado || "—"})` : ""}
                                                                    {s.nodo_nombre ? ` · Nodo: ${s.nodo_nombre}` : ""}
                                                                    {s.nap_codigo ? ` · NAP: ${s.nap_codigo}` : ""}
                                                                </small>

                                                                {s.tipo_codigo === "INTERNET" ? (
                                                                    <div className="cliente-servicio-credenciales">
                                                                        <span>
                                                                            PPPoE: <strong>{s.pppoe?.username_pppoe || "Sin configurar"}</strong>
                                                                            {s.pppoe?.password ? (
                                                                                <>
                                                                                    {" · "}Clave:{" "}
                                                                                    <code>{claveVisible ? s.pppoe.password : "••••••••"}</code>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="saga-btn saga-btn-secondary"
                                                                                        onClick={() => toggleClaveTarjeta(s.id)}
                                                                                        title={claveVisible ? "Ocultar clave" : "Mostrar clave"}
                                                                                    >
                                                                                        <i className={`fas ${claveVisible ? "fa-eye-slash" : "fa-eye"}`}></i>
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="saga-btn saga-btn-secondary"
                                                                                        onClick={() => copiarTexto(s.pppoe.password, "Contraseña PPPoE")}
                                                                                        title="Copiar contraseña"
                                                                                    >
                                                                                        <i className="fas fa-copy"></i>
                                                                                    </button>
                                                                                </>
                                                                            ) : null}
                                                                        </span>
                                                                        <small>
                                                                            IP: {s.pppoe?.ip_remota || s.ip_asignada || "—"} · MAC: {s.mac_cliente || "—"} · Sync: {s.pppoe?.estado_sincronizacion || "PENDIENTE"} · Real: {s.pppoe?.estado_real || "DESCONOCIDA"}
                                                                        </small>
                                                                    </div>
                                                                ) : (
                                                                    <div className="cliente-servicio-credenciales">
                                                                        <span>
                                                                            Xtream: <strong>{s.xtream?.username || "Sin configurar"}</strong>
                                                                            {s.xtream?.password ? (
                                                                                <>
                                                                                    {" · "}Clave:{" "}
                                                                                    <code>{claveVisible ? s.xtream.password : "••••••••"}</code>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="saga-btn saga-btn-secondary"
                                                                                        onClick={() => toggleClaveTarjeta(s.id)}
                                                                                        title={claveVisible ? "Ocultar clave" : "Mostrar clave"}
                                                                                    >
                                                                                        <i className={`fas ${claveVisible ? "fa-eye-slash" : "fa-eye"}`}></i>
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="saga-btn saga-btn-secondary"
                                                                                        onClick={() => copiarTexto(s.xtream.password, "Contraseña Xtream")}
                                                                                        title="Copiar contraseña"
                                                                                    >
                                                                                        <i className="fas fa-copy"></i>
                                                                                    </button>
                                                                                </>
                                                                            ) : null}
                                                                        </span>
                                                                        <small>
                                                                            Medio: {s.medio_conexion || "—"} · Puerto: {s.puerto_cliente || "—"} · Estado: {s.xtream?.estado || "DESCONOCIDA"}
                                                                        </small>
                                                                    </div>
                                                                )}

                                                                {s.ultimo_log_mensaje && (
                                                                    <small className="cliente-servicio-log">
                                                                        [{s.ultimo_log_sistema} · {s.ultimo_log_resultado}] {s.ultimo_log_mensaje}
                                                                    </small>
                                                                )}
                                                            </div>

                                                            {puede("servicios.editar") && (
                                                                <div className="cliente-servicio-acciones">
                                                                    <button
                                                                        type="button"
                                                                        className="saga-btn saga-btn-secondary"
                                                                        onClick={() => abrirEditarCredenciales(s)}
                                                                    >
                                                                        <i className="fas fa-key"></i> Credenciales
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="saga-btn saga-btn-secondary"
                                                                        onClick={() => abrirEditarTecnicos(s)}
                                                                    >
                                                                        <i className="fas fa-sliders"></i> Datos técnicos
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="saga-btn saga-btn-secondary"
                                                                        onClick={() => abrirEditarPaqueteServicio(s)}
                                                                    >
                                                                        <i className="fas fa-exchange-alt"></i> Cambiar paquete
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </article>
                                                    );
                                                })
                                            ) : (
                                                <div className="cliente-servicios-vacio">
                                                    <i className="fas fa-layer-group"></i>
                                                    <p>Este cliente todavía no tiene servicios.</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>
                            )}
                        </div>

                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)}>
                                Cerrar
                            </button>
                            {puede("servicios.crear") && (
                                <button type="button" className="saga-btn saga-btn-secondary" onClick={() => abrirAgregarServicio(clienteActual)}>
                                    <i className="fas fa-plus"></i> Agregar servicio
                                </button>
                            )}
                            {puede("clientes.editar") && (
                                <button
                                    type="button"
                                    className="saga-btn saga-btn-primary"
                                    onClick={() => {
                                        setModal(null);
                                        abrirEditar(clienteActual.id);
                                    }}
                                >
                                    <i className="fas fa-pen"></i> Editar cliente
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Clientes;