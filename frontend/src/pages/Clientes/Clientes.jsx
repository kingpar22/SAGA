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

    const [modal, setModal] = useState(null);
    const [clienteActual, setClienteActual] = useState(null);
    const [form, setForm] = useState(FORM_INICIAL);
    const [guardando, setGuardando] = useState(false);
    const [errorModal, setErrorModal] = useState("");
    const [estadoPendiente, setEstadoPendiente] = useState(null);
    const [serviciosCliente, setServiciosCliente] = useState([]);
    const [catalogosServicio, setCatalogosServicio] = useState({
        tipos: [], estados: [], zonas: [], planes: [], paquetes_tv: []
    });
    const [servicioForm, setServicioForm] = useState({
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
    });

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
            ? lista.map((p) => typeof p === "string" ? p : p?.codigo).filter(Boolean)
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
        const t = setTimeout(() => setMensaje(""), 3000);
        return () => clearTimeout(t);
    }, [mensaje]);

    const planesDisponibles = useMemo(() => [
        ...new Set(clientes.map((c) => c.plan_nombre).filter(Boolean))
    ].sort(), [clientes]);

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

            return (
                (!termino ||
                    nombre.toLowerCase().includes(termino) ||
                    folio.toLowerCase().includes(termino) ||
                    telefono.toLowerCase().includes(termino) ||
                    correo.toLowerCase().includes(termino) ||
                    planNombre.toLowerCase().includes(termino)) &&
                (!estado ||
                    estadoCliente === estado ||
                    estadoServicio.toUpperCase() === estado) &&
                (!plan || planNombre === plan) &&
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
        const respuesta = await fetch(`${API_URL}/clientes/${clienteId}/servicios`, {
            headers: { Authorization: `Bearer ${token()}` }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudieron cargar los servicios");
        }
        setServiciosCliente(datos.servicios || []);
    };

    const cargarCatalogosServicio = async () => {
        const respuesta = await fetch(`${API_URL}/clientes/catalogos/servicios`, {
            headers: { Authorization: `Bearer ${token()}` }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || "No se pudieron cargar los catálogos");
        }
        setCatalogosServicio(datos);
        return datos;
    };

    const abrirAgregarServicio = async (cliente = clienteActual) => {
        try {
            if (!cliente?.id) return;
            const catalogos = await cargarCatalogosServicio();
            setServicioForm({
                tipo_servicio_codigo: "INTERNET",
                zona_id: catalogos.zonas?.[0]?.id || "",
                plan_internet_id: catalogos.planes?.[0]?.id || "",
                paquete_tv_id: catalogos.paquetes_tv?.[0]?.id || "",
                nombre_servicio: "",
                fecha_alta: new Date().toISOString().slice(0, 10),
                dia_corte: "",
                condiciones_especiales: false,
                dias_gracia: 0,
                precio_personalizado: "",
                suspension_automatica: true,
                reactivacion_automatica: true,
                observaciones: ""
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
                setModal("ver");
            }
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const abrirNuevo = () => {
        setForm(FORM_INICIAL);
        setClienteActual(null);
        setErrorModal("");
        setModal("form");
    };

    const abrirVer = async (id) => {
        try {
            setError("");
            const cliente = await obtenerDetalle(id);
            setClienteActual(cliente);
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
                setModal(null);
                setClienteActual(null);
                setMensaje("Cliente actualizado correctamente");
            } else {
                setClienteActual(datos.cliente);
                setServiciosCliente([]);
                setMensaje(`Cliente ${datos.cliente?.folio || ""} creado correctamente`);

                if (puede("servicios.crear")) {
                    await abrirAgregarServicio(datos.cliente);
                } else {
                    setModal("ver");
                }
            }
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const solicitarCambioEstado = (cliente, nuevoEstado) => {
        setEstadoPendiente({ cliente, nuevoEstado });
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
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const activos = clientes.filter(esActivo).length;
    const noActivos = clientes.length - activos;

    if (cargando && clientes.length === 0) {
        return <div className="clientes-page"><div className="clientes-estado-pagina"><i className="fas fa-spinner fa-spin"></i><p>Cargando clientes...</p></div></div>;
    }

    if (permisoDenegado) {
        return <div className="clientes-page"><div className="clientes-estado-pagina"><i className="fas fa-lock"></i><h2>Acceso denegado</h2><p>No tienes permiso para consultar el módulo de clientes.</p></div></div>;
    }

    return (
        <div className="clientes-page">
            <div className="clientes-header">
                <div>
                    <h2>Gestión de clientes</h2>
                    <p>Consulta y administra la información de los clientes de ZaguNet.</p>
                </div>
                {puede("clientes.crear") && (
                    <button className="btn-agregar-cliente saga-btn saga-btn-primary" type="button" onClick={abrirNuevo}>
                        <i className="fas fa-plus"></i> Agregar cliente
                    </button>
                )}
            </div>

            {mensaje && <div className="clientes-exito"><i className="fas fa-check-circle"></i>{mensaje}</div>}
            {error && <div className="clientes-error"><i className="fas fa-triangle-exclamation"></i>{error}</div>}

            <section className="clientes-resumen">
                <div className="cliente-resumen-card"><div className="resumen-icono"><i className="fas fa-users"></i></div><div><span>Total de clientes</span><strong>{clientes.length}</strong></div></div>
                <div className="cliente-resumen-card"><div className="resumen-icono activo-icono"><i className="fas fa-user-check"></i></div><div><span>Clientes activos</span><strong>{activos}</strong></div></div>
                <div className="cliente-resumen-card"><div className="resumen-icono suspendido-icono"><i className="fas fa-user-slash"></i></div><div><span>Inactivos / baja</span><strong>{noActivos}</strong></div></div>
            </section>

            <section className="clientes-buscador-panel">
                <div className="clientes-buscador-titulo">
                    <div><h3><i className="fas fa-search"></i>Buscar clientes</h3><p>Localiza clientes y aplica filtros al listado.</p></div>
                    <button type="button" className={`btn-filtros saga-btn saga-btn-secondary ${mostrarFiltros ? "activo" : ""}`} onClick={() => setMostrarFiltros(!mostrarFiltros)}>
                        <i className="fas fa-sliders-h"></i> Filtros <i className={`fas ${mostrarFiltros ? "fa-chevron-up" : "fa-chevron-down"}`}></i>
                    </button>
                </div>

                <div className="busqueda-principal">
                    <i className="fas fa-search"></i>
                    <input type="text" placeholder="Buscar por nombre, folio, teléfono, correo o plan..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                    {busqueda && <button type="button" className="limpiar-busqueda" onClick={() => setBusqueda("")} title="Limpiar búsqueda"><i className="fas fa-times"></i></button>}
                </div>

                {mostrarFiltros && (
                    <div className="filtros-avanzados">
                        <div className="filtro-campo"><label>Estado</label><select className="saga-select" value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos</option><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo</option><option value="BAJA">Baja</option></select></div>
                        <div className="filtro-campo"><label>Plan de internet</label><select className="saga-select" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="">Todos los planes</option>{planesDisponibles.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
                        <div className="filtro-campo"><label>Tipo de cliente</label><select className="saga-select" value={tipoPersona} onChange={(e) => setTipoPersona(e.target.value)}><option value="">Todos</option><option value="FISICA">Persona física</option><option value="MORAL">Persona moral</option></select></div>
                        <div className="filtros-acciones"><button type="button" className="btn-limpiar-filtros saga-btn saga-btn-secondary" onClick={limpiarFiltros}><i className="fas fa-eraser"></i> Limpiar filtros</button></div>
                    </div>
                )}
            </section>

            <section className="clientes-tabla-contenedor">
                <div className="clientes-tabla-header">
                    <div><h3>Listado de clientes</h3><p>{clientesFiltrados.length} clientes encontrados</p></div>
                    <div className="tabla-controles"><label htmlFor="clientes-por-pagina">Mostrar</label><select className="saga-select" id="clientes-por-pagina" value={porPagina} onChange={(e) => setPorPagina(Number(e.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select><span>registros</span></div>
                </div>

                <div className="tabla-scroll saga-table-container">
                    <table className="clientes-tabla saga-table">
                        <thead><tr><th>Folio</th><th>Cliente</th><th>Teléfono</th><th>Correo electrónico</th><th>Plan</th><th>Estado</th><th>Fecha de alta</th><th>Acciones</th></tr></thead>
                        <tbody>
                            {clientesPagina.length ? clientesPagina.map((cliente) => {
                                const estadoTexto = obtenerEstado(cliente);
                                return (
                                    <tr key={cliente.id}>
                                        <td><span className="cliente-folio">{cliente.folio || "—"}</span></td>
                                        <td><div className="cliente-identidad"><div className="cliente-avatar">{(cliente.nombre || "?").charAt(0).toUpperCase()}</div><div className="cliente-nombre-info"><span>{cliente.nombre || "Sin nombre"}</span><small>{cliente.tipo_persona === "MORAL" ? "Persona moral" : "Persona física"}</small></div></div></td>
                                        <td>{cliente.telefono || "—"}</td>
                                        <td>{cliente.correo || "—"}</td>
                                        <td>{cliente.plan_nombre ? <span className="cliente-plan">{cliente.plan_nombre}</span> : "—"}</td>
                                        <td><span className={`cliente-estado ${esActivo(cliente) ? "estado-activo" : "estado-suspendido"}`}>{estadoTexto}</span></td>
                                        <td>{formatearFecha(cliente.fecha_alta)}</td>
                                        <td className="cliente-acciones-celda">
                                            <div className="cliente-acciones">
                                                <button type="button" className="accion-btn consultar-btn saga-btn-action saga-btn-view" title="Consultar cliente" onClick={() => abrirVer(cliente.id)}><i className="fas fa-eye"></i></button>
                                                {puede("clientes.editar") && <button type="button" className="accion-btn editar-btn saga-btn-action saga-btn-edit" title="Actualizar cliente" onClick={() => abrirEditar(cliente.id)}><i className="fas fa-pen"></i></button>}
                                                {puede("clientes.estado") && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className={`accion-btn saga-btn-action ${cliente.estado_cliente === "ACTIVO" ? "estado-directo-inactivar" : "estado-directo-activar"}`}
                                                            title={cliente.estado_cliente === "ACTIVO" ? "Inactivar cliente" : "Activar cliente"}
                                                            onClick={() => solicitarCambioEstado(cliente, cliente.estado_cliente === "ACTIVO" ? "INACTIVO" : "ACTIVO")}
                                                        >
                                                            <i className={cliente.estado_cliente === "ACTIVO" ? "fas fa-user-clock" : "fas fa-user-check"}></i>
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
                            }) : <tr><td colSpan="8" className="sin-clientes"><i className="fas fa-search"></i><p>No se encontraron clientes.</p></td></tr>}
                        </tbody>
                    </table>
                </div>

                <div className="clientes-paginacion">
                    <p>{clientesFiltrados.length === 0 ? "Mostrando 0 registros" : `Mostrando ${inicio + 1} a ${Math.min(inicio + porPagina, clientesFiltrados.length)} de ${clientesFiltrados.length} registros`}</p>
                    <div className="paginacion-botones">
                        <button type="button" disabled={pagina === 1} onClick={() => setPagina((p) => Math.max(1, p - 1))}><i className="fas fa-chevron-left"></i>Anterior</button>
                        <span>Página {pagina} de {totalPaginas}</span>
                        <button type="button" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}>Siguiente<i className="fas fa-chevron-right"></i></button>
                    </div>
                </div>
            </section>

            {modal === "form" && (
                <div className="saga-modal-overlay clientes-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !guardando && setModal(null)}>
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header"><div><h2>{clienteActual ? "Editar cliente" : "Agregar cliente"}</h2>{clienteActual && <p>{clienteActual.folio}</p>}</div><button type="button" className="saga-btn-close" onClick={() => !guardando && setModal(null)}><i className="fas fa-times"></i></button></div>
                        <form className="clientes-modal-form" onSubmit={guardarCliente}>
                            <div className="saga-modal-body clientes-form">
                                {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                                <h3 className="clientes-seccion-titulo"><span className="clientes-seccion-icono"><i className="fas fa-id-card"></i></span><span>Identificación<small>Datos principales del cliente</small></span></h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group"><span>Tipo de cliente</span><select className="saga-select" name="tipo_persona" value={form.tipo_persona} onChange={cambiarCampo} required><option value="FISICA">Persona física</option><option value="MORAL">Persona moral</option></select></label>
                                    <label className="saga-form-group"><span>Nombre(s) *</span><input className="saga-input" name="nombres" value={form.nombres} onChange={cambiarCampo} maxLength="150" required /></label>
                                    <label className="saga-form-group"><span>Apellido paterno</span><input className="saga-input" name="apellido_paterno" value={form.apellido_paterno} onChange={cambiarCampo} maxLength="100" /></label>
                                    <label className="saga-form-group"><span>Apellido materno</span><input className="saga-input" name="apellido_materno" value={form.apellido_materno} onChange={cambiarCampo} maxLength="100" /></label>
                                    <label className="saga-form-group clientes-span-2"><span>Nombre comercial</span><input className="saga-input" name="nombre_comercial" value={form.nombre_comercial} onChange={cambiarCampo} maxLength="180" /></label>
                                </div>
                                <h3 className="clientes-seccion-titulo"><span className="clientes-seccion-icono"><i className="fas fa-address-book"></i></span><span>Contacto<small>Medios para comunicarse con el cliente</small></span></h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group"><span>Teléfono *</span><input className="saga-input" name="telefono" type="tel" value={form.telefono} onChange={cambiarCampo} maxLength="190" required /></label>
                                    <label className="saga-form-group"><span>WhatsApp</span><input className="saga-input" name="whatsapp" value={form.whatsapp} onChange={cambiarCampo} maxLength="190" /></label>
                                    <label className="saga-form-group clientes-span-2"><span>Correo electrónico</span><input className="saga-input" type="email" name="correo" value={form.correo} onChange={cambiarCampo} maxLength="190" /></label>
                                </div>
                                <h3 className="clientes-seccion-titulo"><span className="clientes-seccion-icono"><i className="fas fa-location-dot"></i></span><span>Domicilio<small>Ubicación y referencias del cliente</small></span></h3>
                                <div className="clientes-form-grid">
                                    <label className="saga-form-group clientes-span-2"><span>Calle *</span><input className="saga-input" name="calle" value={form.calle} onChange={cambiarCampo} maxLength="180"
                                            required/></label>
                                    <label className="saga-form-group"><span>Núm. exterior</span><input className="saga-input" name="numero_exterior" value={form.numero_exterior} onChange={cambiarCampo} maxLength="30"
                                            required/></label>
                                    <label className="saga-form-group"><span>Núm. interior</span><input className="saga-input" name="numero_interior" value={form.numero_interior} onChange={cambiarCampo} maxLength="30" /></label>
                                    <label className="saga-form-group"><span>Colonia *</span><input className="saga-input" name="colonia" value={form.colonia} onChange={cambiarCampo} maxLength="150"
                                            required/></label>
                                    <label className="saga-form-group"><span>Código postal *</span><input className="saga-input" name="codigo_postal" value={form.codigo_postal} onChange={cambiarCampo} maxLength="10"
                                            required/></label>
                                    <label className="saga-form-group"><span>Municipio *</span><input className="saga-input" name="municipio" value={form.municipio} onChange={cambiarCampo} maxLength="150"
                                            required/></label>
                                    <label className="saga-form-group"><span>Estado *</span><input className="saga-input" name="estado_geografico" value={form.estado_geografico} onChange={cambiarCampo} maxLength="120"
                                            required/></label>
                                    <label className="saga-form-group clientes-span-2"><span>Referencias</span><textarea className="saga-textarea" name="referencias" value={form.referencias} onChange={cambiarCampo} rows="2" /></label>
                                    <label className="saga-form-group clientes-span-2"><span>Observaciones</span><textarea className="saga-textarea" name="observaciones" value={form.observaciones} onChange={cambiarCampo} rows="2" /></label>
                                </div>
                            </div>
                            <div className="saga-modal-footer"><button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)} disabled={guardando}>Cancelar</button><button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>{guardando ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</> : <><i className="fas fa-save"></i>{clienteActual ? "Guardar cambios" : "Crear cliente"}</>}</button></div>
                        </form>
                    </div>
                </div>
            )}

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
                                <i className={
                                    estadoPendiente.nuevoEstado === "ACTIVO"
                                        ? "fas fa-user-check"
                                        : estadoPendiente.nuevoEstado === "INACTIVO"
                                            ? "fas fa-user-clock"
                                            : "fas fa-user-slash"
                                }></i>
                            </div>

                            <h3>{estadoPendiente.cliente.nombre || estadoPendiente.cliente.folio}</h3>

                            {estadoPendiente.nuevoEstado === "INACTIVO" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Automatización de servicios</strong>
                                    <p>El cliente pasará a <b>Inactivo</b> y todos sus servicios que estén actualmente en <b>Activo</b> pasarán automáticamente a <b>Suspendido</b>.</p>
                                    <span>Los servicios con otro estado no serán modificados.</span>
                                </div>
                            )}

                            {estadoPendiente.nuevoEstado === "BAJA" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Proceso de baja automático</strong>
                                    <p>El cliente pasará a <b>Baja</b>. Sus servicios que todavía no estén de baja pasarán automáticamente a <b>En proceso de baja</b>.</p>
                                    <span>No se elimina información. Se conserva el historial para completar posteriormente la baja técnica y administrativa.</span>
                                </div>
                            )}

                            {estadoPendiente.nuevoEstado === "ACTIVO" && (
                                <div className="clientes-estado-aviso">
                                    <strong>Reactivación del cliente</strong>
                                    <p>El cliente volverá a estado <b>Activo</b>.</p>
                                    <span>Sus servicios no se reactivarán automáticamente para evitar habilitar servicios suspendidos por otras causas.</span>
                                </div>
                            )}

                            {errorModal && <div className="clientes-error"><i className="fas fa-circle-exclamation"></i>{errorModal}</div>}
                        </div>

                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => setModal(null)}>Cancelar</button>
                            <button
                                type="button"
                                className={`saga-btn ${
                                    estadoPendiente.nuevoEstado === "ACTIVO"
                                        ? "saga-btn-success"
                                        : "saga-btn-danger"
                                }`}
                                disabled={guardando}
                                onClick={confirmarCambioEstado}
                            >
                                {guardando
                                    ? <><i className="fas fa-spinner fa-spin"></i>Procesando...</>
                                    : <><i className={estadoPendiente.nuevoEstado === "ACTIVO" ? "fas fa-check" : "fas fa-triangle-exclamation"}></i>
                                        {estadoPendiente.nuevoEstado === "ACTIVO"
                                            ? "Activar cliente"
                                            : estadoPendiente.nuevoEstado === "INACTIVO"
                                                ? "Inactivar cliente"
                                                : "Iniciar baja"}
                                      </>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {modal === "creado" && clienteActual && (
                <div className="saga-modal-overlay clientes-modal-overlay">
                    <div className="saga-modal clientes-modal clientes-modal-exito">
                        <div className="saga-modal-header">
                            <div><h2>Cliente creado</h2><p>{clienteActual.folio}</p></div>
                            <button type="button" className="saga-btn-close" onClick={() => setModal(null)}><i className="fas fa-times"></i></button>
                        </div>
                        <div className="saga-modal-body cliente-creado-body">
                            <div className="cliente-creado-icono"><i className="fas fa-check"></i></div>
                            <h3>{clienteActual.nombres} {clienteActual.apellido_paterno || ""}</h3>
                            <p>El cliente ya está registrado. Puedes cerrar o continuar con su primer servicio de Internet.</p>
                        </div>
                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)}>Cerrar</button>
                            {puede("servicios.crear") && <button type="button" className="saga-btn saga-btn-primary" onClick={() => abrirAgregarServicio(clienteActual)}><i className="fas fa-wifi"></i>Agregar servicio</button>}
                        </div>
                    </div>
                </div>
            )}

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
                                onClick={() => !guardando && setModal("ver")}
                            >
                                <i className="fas fa-times"></i>
                            </button>
                        </div>

                        <form className="servicio-modal-form" onSubmit={guardarServicio}>
                            <div className="saga-modal-body clientes-form servicio-modal-body">
                                {errorModal && (
                                    <div className="clientes-error">
                                        <i className="fas fa-circle-exclamation"></i>
                                        {errorModal}
                                    </div>
                                )}

                                <div className="servicio-aviso">
                                    <i className="fas fa-circle-info"></i>
                                    <div>
                                        <strong>
                                            {servicioForm.modo_registro === "EXISTENTE"
                                                ? "Servicio actual de producción"
                                                : "Alta comercial"}
                                        </strong>
                                        <span>
                                            {servicioForm.modo_registro === "EXISTENTE"
                                                ? "Se guardará En migración. Después se verificará y vinculará con sus datos técnicos actuales antes de marcarlo como Activo."
                                                : "El servicio quedará Pendiente de instalación. Los datos de MikroTik, PPPoE, VLAN, nodo, NAP o Xtream se completarán después por el técnico."}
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
                                                onClick={() => setServicioForm({...servicioForm, modo_registro:"NUEVO"})}
                                            >
                                                <i className="fas fa-screwdriver-wrench"></i>
                                                <span>
                                                    <strong>Servicio nuevo</strong>
                                                    <small>Requiere instalación del técnico</small>
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                className={`servicio-modo-btn ${servicioForm.modo_registro === "EXISTENTE" ? "activo" : ""}`}
                                                onClick={() => setServicioForm({...servicioForm, modo_registro:"EXISTENTE"})}
                                            >
                                                <i className="fas fa-tower-broadcast"></i>
                                                <span>
                                                    <strong>Servicio existente</strong>
                                                    <small>Ya está funcionando en producción</small>
                                                </span>
                                            </button>
                                        </div>
                                    </div>

                                    <label className="saga-form-group">
                                        <span>Tipo de servicio *</span>
                                        <select
                                            className="saga-select"
                                            value={servicioForm.tipo_servicio_codigo}
                                            onChange={(e) => setServicioForm({
                                                ...servicioForm,
                                                tipo_servicio_codigo: e.target.value
                                            })}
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
                                            onChange={(e) => setServicioForm({...servicioForm, zona_id:e.target.value})}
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
                                                onChange={(e) => setServicioForm({...servicioForm, plan_internet_id:e.target.value})}
                                                required
                                            >
                                                {catalogosServicio.planes.length === 0 && (
                                                    <option value="">No hay planes de Internet disponibles</option>
                                                )}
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
                                                onChange={(e) => setServicioForm({...servicioForm, paquete_tv_id:e.target.value})}
                                                required
                                                disabled={catalogosServicio.paquetes_tv.length === 0}
                                            >
                                                {catalogosServicio.paquetes_tv.length === 0 && (
                                                    <option value="">No hay paquetes de televisión registrados</option>
                                                )}
                                                {catalogosServicio.paquetes_tv.map((x) => (
                                                    <option key={x.id} value={x.id}>
                                                        {x.nombre} · ${Number(x.precio).toFixed(2)}
                                                    </option>
                                                ))}
                                            </select>
                                            {catalogosServicio.paquetes_tv.length === 0 && (
                                                <small className="servicio-catalogo-vacio">
                                                    Primero registra un paquete de TV para poder crear este servicio.
                                                </small>
                                            )}
                                        </label>
                                    )}

                                    <label className="saga-form-group">
                                        <span>Fecha de alta *</span>
                                        <input
                                            className="saga-input"
                                            type="date"
                                            value={servicioForm.fecha_alta}
                                            onChange={(e) => setServicioForm({...servicioForm, fecha_alta:e.target.value})}
                                            required
                                        />
                                    </label>

                                    <label className="saga-form-group">
                                        <span>Día de corte *</span>
                                        <input
                                            className="saga-input"
                                            type="number"
                                            min="1"
                                            max="31"
                                            value={servicioForm.dia_corte}
                                            onChange={(e) => setServicioForm({...servicioForm, dia_corte:e.target.value})}
                                            placeholder="Ej. 10"

                                            required/>
                                    </label>

                                    <label className="saga-form-group clientes-span-2">
                                        <span>Nombre del servicio</span>
                                        <input
                                            className="saga-input"
                                            value={servicioForm.nombre_servicio}
                                            onChange={(e) => setServicioForm({...servicioForm, nombre_servicio:e.target.value})}
                                            placeholder={servicioForm.tipo_servicio_codigo === "INTERNET"
                                                ? "Ej. Internet casa principal"
                                                : "Ej. TV sala principal"}
                                        />
                                    </label>

                                    <div className="clientes-span-2 servicio-condiciones-toggle">
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={servicioForm.condiciones_especiales}
                                                onChange={(e) => setServicioForm({
                                                    ...servicioForm,
                                                    condiciones_especiales:e.target.checked
                                                })}
                                            />
                                            <span>
                                                <strong>Condiciones especiales</strong>
                                                <small>Activar solo si este servicio tiene un acuerdo diferente al normal.</small>
                                            </span>
                                        </label>
                                    </div>

                                    {servicioForm.condiciones_especiales && (
                                        <>
                                            <label className="saga-form-group">
                                                <span>Precio personalizado</span>
                                                <input
                                                    className="saga-input"
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={servicioForm.precio_personalizado}
                                                    onChange={(e) => setServicioForm({...servicioForm, precio_personalizado:e.target.value})}
                                                    placeholder="Vacío = precio normal"
                                                />
                                            </label>

                                            <label className="saga-form-group">
                                                <span>Días de gracia</span>
                                                <input
                                                    className="saga-input"
                                                    type="number"
                                                    min="0"
                                                    value={servicioForm.dias_gracia}
                                                    onChange={(e) => setServicioForm({...servicioForm, dias_gracia:e.target.value})}
                                                />
                                            </label>

                                            <div className="servicio-switches clientes-span-2">
                                                <label>
                                                    <input
                                                        type="checkbox"
                                                        checked={servicioForm.suspension_automatica}
                                                        onChange={(e)=>setServicioForm({...servicioForm,suspension_automatica:e.target.checked})}
                                                    />
                                                    Suspensión automática
                                                </label>
                                                <label>
                                                    <input
                                                        type="checkbox"
                                                        checked={servicioForm.reactivacion_automatica}
                                                        onChange={(e)=>setServicioForm({...servicioForm,reactivacion_automatica:e.target.checked})}
                                                    />
                                                    Reactivación automática
                                                </label>
                                            </div>
                                        </>
                                    )}

                                    <label className="saga-form-group clientes-span-2">
                                        <span>Observaciones</span>
                                        <textarea
                                            className="saga-textarea"
                                            rows="3"
                                            value={servicioForm.observaciones}
                                            onChange={(e) => setServicioForm({...servicioForm, observaciones:e.target.value})}
                                        />
                                    </label>
                                </div>
                            </div>

                            <div className="saga-modal-footer servicio-modal-footer">
                                <button
                                    type="button"
                                    className="saga-btn saga-btn-secondary"
                                    onClick={() => setModal("ver")}
                                    disabled={guardando}
                                >
                                    Finalizar sin agregar
                                </button>

                                <button
                                    type="submit"
                                    name="accion"
                                    value="otro"
                                    className="saga-btn saga-btn-secondary servicio-btn-otro"
                                    disabled={
                                        guardando ||
                                        (servicioForm.tipo_servicio_codigo === "TELEVISION" &&
                                         catalogosServicio.paquetes_tv.length === 0)
                                    }
                                >
                                    <i className="fas fa-plus"></i>
                                    Guardar y agregar otro
                                </button>

                                <button
                                    type="submit"
                                    name="accion"
                                    value="finalizar"
                                    className="saga-btn saga-btn-primary"
                                    disabled={
                                        guardando ||
                                        (servicioForm.tipo_servicio_codigo === "TELEVISION" &&
                                         catalogosServicio.paquetes_tv.length === 0)
                                    }
                                >
                                    {guardando
                                        ? <><i className="fas fa-spinner fa-spin"></i>Guardando...</>
                                        : <><i className="fas fa-check"></i>Guardar y finalizar</>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {modal === "ver" && clienteActual && (
                <div className="saga-modal-overlay clientes-modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}>
                    <div className="saga-modal saga-modal-lg clientes-modal">
                        <div className="saga-modal-header"><div><h2>{clienteActual.nombres} {clienteActual.apellido_paterno || ""}</h2><p>{clienteActual.folio}</p></div><button type="button" className="saga-btn-close" onClick={() => setModal(null)}><i className="fas fa-times"></i></button></div>
                        <div className="saga-modal-body">
                            <div className="cliente-detalle-grid">
                                <div><span>Tipo</span><strong>{clienteActual.tipo_persona === "MORAL" ? "Persona moral" : "Persona física"}</strong></div>
                                <div><span>Estado *</span><strong>{clienteActual.estado}</strong></div>
                                <div><span>Fecha de alta</span><strong>{formatearFecha(clienteActual.fecha_alta)}</strong></div>
                                <div><span>Teléfono</span><strong>{clienteActual.telefono || "—"}</strong></div>
                                <div><span>WhatsApp</span><strong>{clienteActual.whatsapp || "—"}</strong></div>
                                <div><span>Correo</span><strong>{clienteActual.correo || "—"}</strong></div>
                                <div className="clientes-span-2"><span>Domicilio</span><strong>{[clienteActual.calle, clienteActual.numero_exterior, clienteActual.colonia, clienteActual.municipio, clienteActual.estado_geografico].filter(Boolean).join(", ") || "—"}</strong></div>
                                <div className="clientes-span-2"><span>Referencias</span><strong>{clienteActual.referencias || "—"}</strong></div>
                                <div className="clientes-span-2"><span>Observaciones</span><strong>{clienteActual.observaciones || "—"}</strong></div>
                            </div>

                            {puede("servicios.ver") && (
                                <section className="cliente-servicios-seccion">
                                    <div className="cliente-servicios-header">
                                        <div><h3>Servicios</h3><p>{serviciosCliente.length} servicio(s) registrado(s)</p></div>
                                        {puede("servicios.crear") && <button type="button" className="saga-btn saga-btn-primary" onClick={() => abrirAgregarServicio(clienteActual)}><i className="fas fa-plus"></i>Agregar servicio</button>}
                                    </div>
                                    <div className="cliente-servicios-lista">
                                        {serviciosCliente.length ? serviciosCliente.map((s) => (
                                            <article className="cliente-servicio-card" key={s.id}>
                                                <div className="cliente-servicio-icono"><i className={s.tipo_codigo === "INTERNET" ? "fas fa-wifi" : "fas fa-tv"}></i></div>
                                                <div className="cliente-servicio-info">
                                                    <div className="cliente-servicio-titulo"><strong>{s.nombre_servicio || s.tipo_nombre}</strong><span className={`servicio-estado servicio-${String(s.estado_codigo).toLowerCase()}`}>{s.estado_nombre}</span></div>
                                                    <span>{s.folio} · {s.zona_nombre}</span>
                                                    {s.tipo_codigo === "INTERNET" && <small>{s.plan_nombre || "Sin plan"}{s.tecnologia ? ` · ${s.tecnologia}` : ""}</small>}
                                                </div>
                                            </article>
                                        )) : <div className="cliente-servicios-vacio"><i className="fas fa-layer-group"></i><p>Este cliente todavía no tiene servicios.</p></div>}
                                    </div>
                                </section>
                            )}
                        </div>
                        <div className="saga-modal-footer"><button type="button" className="saga-btn saga-btn-secondary" onClick={() => setModal(null)}>Cerrar</button>{puede("clientes.editar") && <button type="button" className="saga-btn saga-btn-primary" onClick={() => { setModal(null); abrirEditar(clienteActual.id); }}><i className="fas fa-pen"></i>Editar</button>}</div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Clientes;
