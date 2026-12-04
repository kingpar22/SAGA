/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import "./Clientes.css";
import ModalFormCliente from "../../componentes/Clientes/ModalFormCliente.jsx";
import ModalDetalleCliente from "../../componentes/Clientes/ModalDetalleCliente.jsx";
import ModalPaqueteServicio from "../../componentes/Clientes/ModalPaqueteServicio.jsx";
import ModalDatosTecnicosServicio from "../../componentes/Clientes/ModalDatosTecnicosServicio.jsx";
import ModalCredencialesServicio from "../../componentes/Clientes/ModalCredencialesServicio.jsx";
import { apiRequest } from "../../servicios/apiClient.js";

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
  observaciones: "",
};

const CREDENCIALES_FORM_INICIAL = {
  router_mikrotik_id: "",
  usuario: "",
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
  estado: "ACTIVA",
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
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [estadoPendiente, setEstadoPendiente] = useState(null);

  const [serviciosCliente, setServiciosCliente] = useState([]);
  const [cargandoServicios, setCargandoServicios] = useState(false);

  const [catalogosServicio, setCatalogosServicio] = useState({
    tipos: [],
    estados: [],
    zonas: [],
    planes: [],
    paquetes_tv: [],
  });
  const [catalogosRed, setCatalogosRed] = useState({
    routers: [],
    nodos: [],
    sectores: [],
    naps: [],
  });

  const [servicioForm, setServicioForm] = useState(SERVICIO_FORM_INICIAL);
  const [servicioPaqueteActual, setServicioPaqueteActual] = useState(null);
  const [servicioTecnicoActual, setServicioTecnicoActual] = useState(null);
  const [servicioCredencialActual, setServicioCredencialActual] = useState(null);
  const [credencialesForm, setCredencialesForm] = useState(CREDENCIALES_FORM_INICIAL);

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

  const puede = useCallback(
    (codigo) =>
      permisos.includes(codigo) ||
      permisos.includes("roles.administrar") ||
      String(usuario?.rol || usuario?.role || "").toUpperCase() === "SUPERADMIN",
    [permisos, usuario]
  );

  const cargarClientes = useCallback(async () => {
    const jwt = sessionStorage.getItem("saga_token");
    if (!jwt) {
      setPermisoDenegado(true);
      setCargando(false);
      return;
    }

    try {
      setCargando(true);
      setError("");
      const datos = await apiRequest("/clientes");
      const clientesUnicos = Array.from(
        new Map((datos.clientes || []).map((cliente) => [cliente.id, cliente])).values()
      );
      setClientes(clientesUnicos);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        setPermisoDenegado(true);
        return;
      }
      console.error("Error cargando clientes:", err);
      setError(err.message || "No fue posible cargar los clientes.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarClientes();
  }, [cargarClientes]);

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

  const esActivo = (cliente) => obtenerEstado(cliente).toUpperCase() === "ACTIVO";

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

  const totalPaginas = Math.max(1, Math.ceil(clientesFiltrados.length / porPagina));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicio = (paginaSegura - 1) * porPagina;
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

  const copiarTexto = async (texto, etiqueta = "Dato") => {
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(String(texto));
      setMensaje(`${etiqueta} copiado al portapapeles`);
    } catch {
      setError(`No se pudo copiar ${etiqueta.toLowerCase()}`);
    }
  };

  const obtenerDetalle = async (id) => {
    const datos = await apiRequest(`/clientes/${id}`);
    return datos.cliente;
  };

  const cargarServiciosCliente = useCallback(
    async (clienteId) => {
      if (!puede("servicios.ver")) {
        setServiciosCliente([]);
        return;
      }
      try {
        setCargandoServicios(true);
        const datos = await apiRequest(`/clientes/${clienteId}/servicios`);
        setServiciosCliente(datos.servicios || []);
      } finally {
        setCargandoServicios(false);
      }
    },
    [puede]
  );

  const cargarCatalogosServicio = async () => {
    const datos = await apiRequest("/clientes/catalogos/servicios");
    const normalizado = {
      tipos: datos.tipos || [],
      estados: datos.estados || [],
      zonas: datos.zonas || [],
      planes: datos.planes || [],
      paquetes_tv: datos.paquetes_tv || [],
    };
    setCatalogosServicio(normalizado);
    return normalizado;
  };

  const cargarCatalogosRed = async () => {
    if (
      catalogosRed.routers.length ||
      catalogosRed.nodos.length ||
      catalogosRed.naps.length
    ) {
      return catalogosRed;
    }
    const datos = await apiRequest("/clientes/catalogos/red");
    const normalizado = {
      routers: datos.routers || [],
      nodos: datos.nodos || [],
      sectores: datos.sectores || [],
      naps: datos.naps || [],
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
        modo_registro: "NUEVO",
        fecha_alta: new Date().toISOString().slice(0, 10),
        zona_id: catalogos.zonas?.[0]?.id || "",
        plan_internet_id: catalogos.planes?.[0]?.id || "",
        paquete_tv_id: catalogos.paquetes_tv?.[0]?.id || "",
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
      setErrorModal(
        "No hay un paquete de televisión seleccionado. Primero registra un paquete de TV."
      );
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
          : true,
      };

      const datos = await apiRequest(
        `/clientes/${clienteActual.id}/servicios/${endpoint}`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );

      setMensaje(datos.mensaje || "Servicio registrado correctamente");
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
      if (!catalogosServicio.planes.length && !catalogosServicio.paquetes_tv.length) {
        await cargarCatalogosServicio();
      }
      setServicioPaqueteActual(servicio);
      setModal("paquete");
    } catch (err) {
      setError(err.message);
    }
  };

  const abrirEditarTecnicos = async (servicio) => {
    try {
      if (!clienteActual?.id || !servicio?.id) return;
      setErrorModal("");
      await cargarCatalogosRed();
      setServicioTecnicoActual(servicio);
      setModal("tecnicos");
    } catch (err) {
      setError(err.message);
    }
  };

  const abrirEditarCredenciales = async (servicio) => {
    try {
      if (!clienteActual?.id || !servicio?.id) return;
      setErrorModal("");
      await cargarCatalogosRed();
      setServicioCredencialActual(servicio);

      const expStr = servicio.xtream?.fecha_expiracion
        ? String(servicio.xtream.fecha_expiracion).slice(0, 16)
        : "";
      const esInternet = String(servicio.tipo_codigo || "").toUpperCase() === "INTERNET";
      const usuarioActual = esInternet
        ? servicio.pppoe?.username_pppoe || ""
        : servicio.xtream?.username || "";

      setCredencialesForm({
        router_mikrotik_id:
          servicio.pppoe?.router_mikrotik_id ?? servicio.si_router_mikrotik_id ?? "",
        usuario: usuarioActual,
        username_pppoe: servicio.pppoe?.username_pppoe || "",
        password: "",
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
        estado: servicio.xtream?.estado || "ACTIVA",
      });
      setModal("credenciales");
    } catch (err) {
      setError(err.message);
    }
  };

  const guardarCredenciales = async (e) => {
    e.preventDefault();
    if (!clienteActual?.id || !servicioCredencialActual?.id) return;

    const codigoTipo = String(
      servicioCredencialActual.tipo_servicio_codigo ||
        servicioCredencialActual.tipo_codigo ||
        ""
    ).toUpperCase();
    const esInternet = codigoTipo === "INTERNET";

    const usuarioFinal = String(
      credencialesForm.usuario ??
        (esInternet
          ? credencialesForm.username_pppoe
          : credencialesForm.username) ??
        ""
    ).trim();

    if (!usuarioFinal) {
      setErrorModal(
        esInternet ? "Indica el usuario PPPoE." : "Indica el usuario Xtream."
      );
      return;
    }

    try {
      setGuardando(true);
      setErrorModal("");

      const payload = esInternet
        ? {
            router_mikrotik_id: credencialesForm.router_mikrotik_id
              ? Number(credencialesForm.router_mikrotik_id)
              : null,
            username_pppoe: usuarioFinal,
            password: credencialesForm.password || undefined,
            ip_remota: credencialesForm.ip_remota,
            ip_local: credencialesForm.ip_local,
            caller_id: credencialesForm.caller_id,
            comentario_mikrotik: credencialesForm.comentario_mikrotik,
            perfil_mikrotik: credencialesForm.perfil_mikrotik,
            estado_deseado: credencialesForm.estado_deseado,
          }
        : {
            servidor_xtream_id: credencialesForm.servidor_xtream_id
              ? Number(credencialesForm.servidor_xtream_id)
              : null,
            identificador_externo: credencialesForm.identificador_externo,
            username: usuarioFinal,
            password: credencialesForm.password || undefined,
            conexiones_maximas: Number(credencialesForm.conexiones_maximas || 1),
            fecha_expiracion: credencialesForm.fecha_expiracion || null,
            estado: credencialesForm.estado,
          };

      const datos = await apiRequest(
        `/clientes/${clienteActual.id}/servicios/${servicioCredencialActual.id}/credenciales`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      setMensaje(datos.mensaje || "Credenciales guardadas correctamente");
      await cargarServiciosCliente(clienteActual.id);
      setServicioCredencialActual(null);
      setPestanaDetalle("servicios");
      setModal("ver");
    } catch (err) {
      setErrorModal(err.message || "No se pudieron guardar las credenciales");
    } finally {
      setGuardando(false);
    }
  };

  const abrirNuevo = () => {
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
      setErrorModal("");
      setModal("form");
    } catch (err) {
      setError(err.message);
    }
  };

  const onClienteGuardado = async (clienteGuardado, editando) => {
    await cargarClientes();
    setClienteActual(clienteGuardado);
    if (editando) {
      setModal(null);
      setMensaje("Cliente actualizado correctamente");
    } else {
      setServiciosCliente([]);
      setMensaje(`Cliente ${clienteGuardado?.folio || ""} creado correctamente`);
      setModal("creado");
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

      const datos = await apiRequest(`/clientes/${cliente.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ estado: nuevoEstado }),
      });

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
          <p>
            Consulta y administra clientes, planes, datos técnicos y credenciales de red.
          </p>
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
          <div className="resumen-icono">
            <i className="fas fa-users"></i>
          </div>
          <div>
            <span>Total de clientes</span>
            <strong>{clientes.length}</strong>
          </div>
        </div>
        <div className="cliente-resumen-card">
          <div className="resumen-icono activo-icono">
            <i className="fas fa-user-check"></i>
          </div>
          <div>
            <span>Clientes activos</span>
            <strong>{activos}</strong>
          </div>
        </div>
        <div className="cliente-resumen-card">
          <div className="resumen-icono suspendido-icono">
            <i className="fas fa-user-slash"></i>
          </div>
          <div>
            <span>Inactivos / baja</span>
            <strong>{noActivos}</strong>
          </div>
        </div>
      </section>

      <section className="clientes-buscador-panel">
        <div className="clientes-buscador-titulo">
          <div>
            <h3>
              <i className="fas fa-search"></i>Buscar clientes
            </h3>
            <p>Localiza clientes y aplica filtros al listado.</p>
          </div>
          <button
            type="button"
            className={`btn-filtros saga-btn saga-btn-secondary ${
              mostrarFiltros ? "activo" : ""
            }`}
            onClick={() => setMostrarFiltros(!mostrarFiltros)}
          >
            <i className="fas fa-sliders-h"></i> Filtros{" "}
            <i
              className={`fas ${mostrarFiltros ? "fa-chevron-up" : "fa-chevron-down"}`}
            ></i>
          </button>
        </div>

        <div className="busqueda-principal">
          <i className="fas fa-search"></i>
          <input
            type="text"
            placeholder="Buscar por nombre, folio, teléfono, correo o plan..."
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setPagina(1);
            }}
          />
          {busqueda && (
            <button
              type="button"
              className="limpiar-busqueda"
              onClick={() => {
                setBusqueda("");
                setPagina(1);
              }}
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
              <select
                className="saga-select"
                value={estado}
                onChange={(e) => {
                  setEstado(e.target.value);
                  setPagina(1);
                }}
              >
                <option value="">Todos</option>
                <option value="ACTIVO">Activo</option>
                <option value="INACTIVO">Inactivo</option>
                <option value="BAJA">Baja</option>
              </select>
            </div>
            <div className="filtro-campo">
              <label>Plan / paquete</label>
              <select
                className="saga-select"
                value={plan}
                onChange={(e) => {
                  setPlan(e.target.value);
                  setPagina(1);
                }}
              >
                <option value="">Todos los planes</option>
                {planesDisponibles.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="filtro-campo">
              <label>Tipo de cliente</label>
              <select
                className="saga-select"
                value={tipoPersona}
                onChange={(e) => {
                  setTipoPersona(e.target.value);
                  setPagina(1);
                }}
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
              onChange={(e) => {
                setPorPagina(Number(e.target.value));
                setPagina(1);
              }}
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
                      <td>
                        <span className="cliente-folio">{cliente.folio || "—"}</span>
                      </td>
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
                                  onClick={() =>
                                    solicitarCambioEstado(cliente, "BAJA")
                                  }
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
              disabled={paginaSegura === 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
            >
              <i className="fas fa-chevron-left"></i>Anterior
            </button>
            <span>
              Página {paginaSegura} de {totalPaginas}
            </span>
            <button
              type="button"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
            >
              Siguiente<i className="fas fa-chevron-right"></i>
            </button>
          </div>
        </div>
      </section>

      {/* MODAL ALTA / EDICIÓN DE CLIENTE */}
      <ModalFormCliente
        abierto={modal === "form"}
        cliente={clienteActual}
        onClose={() => setModal(null)}
        onGuardado={onClienteGuardado}
      />

      {/* MODAL CLIENTE CREADO */}
      {modal === "creado" && clienteActual && (
        <div className="saga-modal-overlay clientes-modal-overlay">
          <div className="saga-modal clientes-modal clientes-modal-exito">
            <div className="saga-modal-header">
              <div>
                <h2>Cliente creado</h2>
                <p>{clienteActual.folio}</p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModal(null)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="saga-modal-body cliente-creado-body">
              <div className="cliente-creado-icono">
                <i className="fas fa-check"></i>
              </div>
              <h3>
                {clienteActual.nombres} {clienteActual.apellido_paterno || ""}
              </h3>
              <p>
                El cliente ya está registrado. Puedes cerrar o agregar ahora su
                servicio.
              </p>
            </div>
            <div className="saga-modal-footer">
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                onClick={() => setModal(null)}
              >
                Cerrar
              </button>
              {puede("servicios.crear") && (
                <button
                  type="button"
                  className="saga-btn saga-btn-primary"
                  onClick={() => abrirAgregarServicio(clienteActual)}
                >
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
          <div
            className={`saga-modal clientes-estado-modal estado-${estadoPendiente.nuevoEstado.toLowerCase()}`}
          >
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
              <button
                type="button"
                className="saga-btn-close"
                disabled={guardando}
                onClick={() => setModal(null)}
              >
                <i className="fas fa-times"></i>
              </button>
            </div>
            <div className="saga-modal-body clientes-estado-body">
              <div className="clientes-estado-icono">
                <i
                  className={
                    estadoPendiente.nuevoEstado === "ACTIVO"
                      ? "fas fa-user-check"
                      : estadoPendiente.nuevoEstado === "INACTIVO"
                      ? "fas fa-user-clock"
                      : "fas fa-user-slash"
                  }
                ></i>
              </div>
              <h3>
                {estadoPendiente.cliente.nombre || estadoPendiente.cliente.folio}
              </h3>
              {estadoPendiente.nuevoEstado === "INACTIVO" && (
                <div className="clientes-estado-aviso">
                  <strong>Automatización de servicios</strong>
                  <p>
                    El cliente pasará a <b>Inactivo</b> y todos sus servicios en{" "}
                    <b>Activo</b> pasarán a <b>Suspendido</b>.
                  </p>
                </div>
              )}
              {estadoPendiente.nuevoEstado === "BAJA" && (
                <div className="clientes-estado-aviso">
                  <strong>Proceso de baja automático</strong>
                  <p>
                    El cliente pasará a <b>Baja</b>. Sus servicios no dados de baja
                    pasarán a <b>En proceso de baja</b>.
                  </p>
                </div>
              )}
              {estadoPendiente.nuevoEstado === "ACTIVO" && (
                <div className="clientes-estado-aviso">
                  <strong>Reactivación del cliente</strong>
                  <p>
                    El cliente volverá a <b>Activo</b>. Sus servicios no se
                    reactivarán automáticamente.
                  </p>
                </div>
              )}
              {errorModal && (
                <div className="clientes-error">
                  <i className="fas fa-circle-exclamation"></i>
                  {errorModal}
                </div>
              )}
            </div>
            <div className="saga-modal-footer">
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                disabled={guardando}
                onClick={() => setModal(null)}
              >
                Cancelar
              </button>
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
                {guardando ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>Procesando...
                  </>
                ) : (
                  "Confirmar"
                )}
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
                <p>
                  {clienteActual.folio} · {clienteActual.nombres}
                </p>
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
                        className={`servicio-modo-btn ${
                          servicioForm.modo_registro === "NUEVO" ? "activo" : ""
                        }`}
                        onClick={() =>
                          setServicioForm({ ...servicioForm, modo_registro: "NUEVO" })
                        }
                      >
                        <i className="fas fa-screwdriver-wrench"></i>
                        <span>
                          <strong>Servicio nuevo</strong>
                          <small>Requiere instalación</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={`servicio-modo-btn ${
                          servicioForm.modo_registro === "EXISTENTE" ? "activo" : ""
                        }`}
                        onClick={() =>
                          setServicioForm({
                            ...servicioForm,
                            modo_registro: "EXISTENTE",
                          })
                        }
                      >
                        <i className="fas fa-tower-broadcast"></i>
                        <span>
                          <strong>Servicio existente</strong>
                          <small>Ya opera en producción</small>
                        </span>
                      </button>
                    </div>
                  </div>

                  <label className="saga-form-group">
                    <span>Tipo de servicio *</span>
                    <select
                      className="saga-select"
                      value={servicioForm.tipo_servicio_codigo}
                      onChange={(e) =>
                        setServicioForm({
                          ...servicioForm,
                          tipo_servicio_codigo: e.target.value,
                        })
                      }
                      required
                    >
                      {catalogosServicio.tipos.map((x) => (
                        <option key={x.id} value={x.codigo}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="saga-form-group">
                    <span>Zona *</span>
                    <select
                      className="saga-select"
                      value={servicioForm.zona_id}
                      onChange={(e) =>
                        setServicioForm({ ...servicioForm, zona_id: e.target.value })
                      }
                      required
                    >
                      {catalogosServicio.zonas.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                  </label>

                  {servicioForm.tipo_servicio_codigo === "INTERNET" ? (
                    <label className="saga-form-group clientes-span-2">
                      <span>Plan de Internet *</span>
                      <select
                        className="saga-select"
                        value={servicioForm.plan_internet_id}
                        onChange={(e) =>
                          setServicioForm({
                            ...servicioForm,
                            plan_internet_id: e.target.value,
                          })
                        }
                        required
                      >
                        {catalogosServicio.planes.length === 0 && (
                          <option value="">No hay planes disponibles</option>
                        )}
                        {catalogosServicio.planes.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre} · {x.velocidad_bajada_mbps}/
                            {x.velocidad_subida_mbps} Mbps · $
                            {Number(x.precio).toFixed(2)}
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
                        onChange={(e) =>
                          setServicioForm({
                            ...servicioForm,
                            paquete_tv_id: e.target.value,
                          })
                        }
                        required
                        disabled={catalogosServicio.paquetes_tv.length === 0}
                      >
                        {catalogosServicio.paquetes_tv.length === 0 && (
                          <option value="">No hay paquetes de TV registrados</option>
                        )}
                        {catalogosServicio.paquetes_tv.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre} · ${Number(x.precio).toFixed(2)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="saga-form-group">
                    <span>Fecha de alta *</span>
                    <input
                      className="saga-input"
                      type="date"
                      value={servicioForm.fecha_alta}
                      onChange={(e) =>
                        setServicioForm({ ...servicioForm, fecha_alta: e.target.value })
                      }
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
                      onChange={(e) =>
                        setServicioForm({ ...servicioForm, dia_corte: e.target.value })
                      }
                      placeholder="Ej. 10"
                      required
                    />
                  </label>
                  <label className="saga-form-group clientes-span-2">
                    <span>Nombre del servicio</span>
                    <input
                      className="saga-input"
                      value={servicioForm.nombre_servicio}
                      onChange={(e) =>
                        setServicioForm({
                          ...servicioForm,
                          nombre_servicio: e.target.value,
                        })
                      }
                    />
                  </label>

                  <div className="clientes-span-2 servicio-condiciones-toggle">
                    <label>
                      <input
                        type="checkbox"
                        checked={servicioForm.condiciones_especiales}
                        onChange={(e) =>
                          setServicioForm({
                            ...servicioForm,
                            condiciones_especiales: e.target.checked,
                          })
                        }
                      />
                      <span>
                        <strong>Condiciones especiales</strong>
                        <small>Acuerdo distinto al estándar</small>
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
                          onChange={(e) =>
                            setServicioForm({
                              ...servicioForm,
                              precio_personalizado: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="saga-form-group">
                        <span>Días de gracia</span>
                        <input
                          className="saga-input"
                          type="number"
                          min="0"
                          value={servicioForm.dias_gracia}
                          onChange={(e) =>
                            setServicioForm({
                              ...servicioForm,
                              dias_gracia: e.target.value,
                            })
                          }
                        />
                      </label>
                      <div className="servicio-switches clientes-span-2">
                        <label>
                          <input
                            type="checkbox"
                            checked={servicioForm.suspension_automatica}
                            onChange={(e) =>
                              setServicioForm({
                                ...servicioForm,
                                suspension_automatica: e.target.checked,
                              })
                            }
                          />
                          Suspensión automática
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={servicioForm.reactivacion_automatica}
                            onChange={(e) =>
                              setServicioForm({
                                ...servicioForm,
                                reactivacion_automatica: e.target.checked,
                              })
                            }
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
                      rows="2"
                      value={servicioForm.observaciones}
                      onChange={(e) =>
                        setServicioForm({
                          ...servicioForm,
                          observaciones: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="saga-modal-footer servicio-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => {
                    setPestanaDetalle("servicios");
                    setModal("ver");
                  }}
                  disabled={guardando}
                >
                  Finalizar sin agregar
                </button>
                <button
                  type="submit"
                  name="accion"
                  value="otro"
                  className="saga-btn saga-btn-secondary servicio-btn-otro"
                  disabled={guardando}
                >
                  <i className="fas fa-plus"></i> Guardar y agregar otro
                </button>
                <button
                  type="submit"
                  name="accion"
                  value="finalizar"
                  className="saga-btn saga-btn-primary"
                  disabled={guardando}
                >
                  {guardando ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i>Guardando...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check"></i>Guardar y finalizar
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CAMBIAR PAQUETE */}
      <ModalPaqueteServicio
        abierto={modal === "paquete"}
        cliente={clienteActual}
        servicio={servicioPaqueteActual}
        catalogos={catalogosServicio}
        onClose={() => {
          setServicioPaqueteActual(null);
          setPestanaDetalle("servicios");
          setModal("ver");
        }}
        onGuardado={async (msg) => {
          setMensaje(msg || "Paquete actualizado correctamente");
          await cargarServiciosCliente(clienteActual.id);
          await cargarClientes();
        }}
      />

      {/* MODAL DATOS TÉCNICOS */}
      <ModalDatosTecnicosServicio
        abierto={modal === "tecnicos" && Boolean(clienteActual && servicioTecnicoActual)}
        cliente={clienteActual}
        servicio={servicioTecnicoActual}
        catalogosRed={catalogosRed}
        onClose={() => {
          setServicioTecnicoActual(null);
          setPestanaDetalle("servicios");
          setModal("ver");
        }}
        onGuardado={async (msg) => {
          setMensaje(msg || "Datos técnicos actualizados");
          await cargarServiciosCliente(clienteActual.id);
        }}
      />

      {/* MODAL CREDENCIALES */}
      <ModalCredencialesServicio
        abierto={
          modal === "credenciales" && Boolean(clienteActual && servicioCredencialActual)
        }
        onCerrar={() => {
          setServicioCredencialActual(null);
          setPestanaDetalle("servicios");
          setModal("ver");
        }}
        servicio={servicioCredencialActual}
        formCredenciales={credencialesForm}
        setFormCredenciales={setCredencialesForm}
        routers={catalogosRed.routers || []}
        guardando={guardando}
        errorModal={errorModal}
        onSubmit={guardarCredenciales}
      />

      {/* MODAL CONSULTA CON PESTAÑAS */}
      <ModalDetalleCliente
        key={`${clienteActual?.id || "none"}-${pestanaDetalle}-${modal === "ver"}`}
        abierto={modal === "ver" && Boolean(clienteActual)}
        cliente={clienteActual}
        pestanaInicial={pestanaDetalle}
        servicios={serviciosCliente}
        cargandoServicios={cargandoServicios}
        puedeVerServicios={puede("servicios.ver")}
        puedeCrearServicios={puede("servicios.crear")}
        puedeEditarServicios={puede("servicios.editar")}
        puedeEditarCliente={puede("clientes.editar")}
        onClose={() => setModal(null)}
        onSeleccionarPestanaServicios={cargarServiciosCliente}
        onAgregarServicio={abrirAgregarServicio}
        onEditarCliente={abrirEditar}
        onEditarCredenciales={abrirEditarCredenciales}
        onEditarTecnicos={abrirEditarTecnicos}
        onCambiarPaquete={abrirEditarPaqueteServicio}
        onCopiarTexto={copiarTexto}
      />
    </div>
  );
}

export default Clientes;