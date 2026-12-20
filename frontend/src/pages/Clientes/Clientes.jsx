/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import "./Clientes.css";
import { useFiltrosClientes } from "../../hooks/clientes/useFiltrosClientes.js";
import ModalFormCliente from "../../componentes/Clientes/ModalFormCliente.jsx";
import ModalClienteCreado from "../../componentes/Clientes/ModalClienteCreado.jsx";
import ModalEstadoCliente from "../../componentes/Clientes/ModalEstadoCliente.jsx";
import ModalDetalleCliente from "../../componentes/Clientes/ModalDetalleCliente.jsx";
import ModalAgregarServicio from "../../componentes/Clientes/ModalAgregarServicio.jsx";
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

const CATALOGOS_SERVICIO_INICIAL = {
  tipos: [],
  estados: [],
  zonas: [],
  planes: [],
  paquetes_tv: [],
};

const CATALOGOS_RED_INICIAL = {
  routers: [],
  nodos: [],
  sectores: [],
  naps: [],
};

function obtenerEstadoCliente(cliente) {
  if (cliente.estado_servicio) return cliente.estado_servicio;
  if (cliente.estado_cliente === "ACTIVO") return "Activo";
  if (cliente.estado_cliente === "INACTIVO") return "Inactivo";
  if (cliente.estado_cliente === "BAJA") return "Baja";
  return cliente.estado_cliente || "Sin estado";
}

function esClienteActivo(cliente) {
  return obtenerEstadoCliente(cliente).toUpperCase() === "ACTIVO";
}

function formatearFechaCorta(valor) {
  if (!valor) return "—";
  const texto = String(valor).slice(0, 10);
  const partes = texto.split("-");
  if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "—" : fecha.toLocaleDateString("es-MX");
}

function Clientes() {
  const [clientes, setClientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [permisoDenegado, setPermisoDenegado] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [porPagina, setPorPagina] = useState(10);

  // "form" | "ver" | "creado" | "servicio" | "estado" | "paquete" | "tecnicos" | "credenciales"
  const [modal, setModal] = useState(null);
  const [pestanaDetalle, setPestanaDetalle] = useState("datos");
  const [clienteActual, setClienteActual] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [estadoPendiente, setEstadoPendiente] = useState(null);

  const [serviciosCliente, setServiciosCliente] = useState([]);
  const [cargandoServicios, setCargandoServicios] = useState(false);

  const [catalogosServicio, setCatalogosServicio] = useState(CATALOGOS_SERVICIO_INICIAL);
  const [catalogosRed, setCatalogosRed] = useState(CATALOGOS_RED_INICIAL);

  const [servicioForm, setServicioForm] = useState(SERVICIO_FORM_INICIAL);
  const [servicioPaqueteActual, setServicioPaqueteActual] = useState(null);
  const [servicioTecnicoActual, setServicioTecnicoActual] = useState(null);
  const [servicioCredencialActual, setServicioCredencialActual] = useState(null);

  const {
    busqueda,
    setBusqueda,
    estado,
    setEstado,
    plan,
    setPlan,
    tipoPersona,
    setTipoPersona,
    setPagina,
    planesDisponibles,
    clientesFiltrados,
    totalPaginas,
    paginaSegura,
    inicio,
    clientesPagina,
    limpiarFiltros,
  } = useFiltrosClientes(clientes, porPagina);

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

  const abrirSubModalServicio = async (tipoModal, servicio, cargarFn) => {
    try {
      if (!clienteActual?.id || !servicio?.id) return;
      setErrorModal("");
      if (cargarFn) {
        await cargarFn();
      }
      if (tipoModal === "paquete") setServicioPaqueteActual(servicio);
      if (tipoModal === "tecnicos") setServicioTecnicoActual(servicio);
      if (tipoModal === "credenciales") setServicioCredencialActual(servicio);
      setModal(tipoModal);
    } catch (err) {
      setError(err.message);
    }
  };

  const abrirEditarPaqueteServicio = (servicio) =>
    abrirSubModalServicio("paquete", servicio, () =>
      !catalogosServicio.planes.length && !catalogosServicio.paquetes_tv.length
        ? cargarCatalogosServicio()
        : Promise.resolve(catalogosServicio)
    );

  const abrirEditarTecnicos = (servicio) =>
    abrirSubModalServicio("tecnicos", servicio, cargarCatalogosRed);

  const abrirEditarCredenciales = (servicio) =>
    abrirSubModalServicio("credenciales", servicio, cargarCatalogosRed);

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

  const volverADetalleServicios = () => {
    setServicioPaqueteActual(null);
    setServicioTecnicoActual(null);
    setServicioCredencialActual(null);
    setPestanaDetalle("servicios");
    setModal("ver");
  };

  const activos = clientes.filter(esClienteActivo).length;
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
                  const estadoTexto = obtenerEstadoCliente(cliente);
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
                            esClienteActivo(cliente) ? "estado-activo" : "estado-suspendido"
                          }`}
                        >
                          {estadoTexto}
                        </span>
                      </td>
                      <td>{formatearFechaCorta(cliente.fecha_alta)}</td>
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

      <ModalFormCliente
        abierto={modal === "form"}
        cliente={clienteActual}
        onClose={() => setModal(null)}
        onGuardado={onClienteGuardado}
      />

      <ModalClienteCreado
        abierto={modal === "creado" && Boolean(clienteActual)}
        cliente={clienteActual}
        puedeCrearServicios={puede("servicios.crear")}
        onClose={() => setModal(null)}
        onAgregarServicio={abrirAgregarServicio}
      />

      <ModalEstadoCliente
        abierto={modal === "estado" && Boolean(estadoPendiente)}
        estadoPendiente={estadoPendiente}
        guardando={guardando}
        errorModal={errorModal}
        onClose={() => {
          setModal(null);
          setEstadoPendiente(null);
        }}
        onConfirmar={confirmarCambioEstado}
      />

      <ModalAgregarServicio
        abierto={modal === "servicio" && Boolean(clienteActual)}
        cliente={clienteActual}
        servicioForm={servicioForm}
        setServicioForm={setServicioForm}
        catalogosServicio={catalogosServicio}
        guardando={guardando}
        errorModal={errorModal}
        onClose={volverADetalleServicios}
        onSubmit={guardarServicio}
      />

      <ModalPaqueteServicio
        abierto={modal === "paquete"}
        cliente={clienteActual}
        servicio={servicioPaqueteActual}
        catalogos={catalogosServicio}
        onClose={volverADetalleServicios}
        onGuardado={async (msg) => {
          setMensaje(msg || "Paquete actualizado correctamente");
          await cargarServiciosCliente(clienteActual.id);
          await cargarClientes();
        }}
      />

      <ModalDatosTecnicosServicio
        abierto={modal === "tecnicos" && Boolean(clienteActual && servicioTecnicoActual)}
        cliente={clienteActual}
        servicio={servicioTecnicoActual}
        catalogosRed={catalogosRed}
        onClose={volverADetalleServicios}
        onGuardado={async (msg) => {
          setMensaje(msg || "Datos técnicos actualizados");
          await cargarServiciosCliente(clienteActual.id);
        }}
      />

      <ModalCredencialesServicio
        abierto={
          modal === "credenciales" && Boolean(clienteActual && servicioCredencialActual)
        }
        cliente={clienteActual}
        servicio={servicioCredencialActual}
        catalogosRed={catalogosRed}
        onClose={volverADetalleServicios}
        onGuardado={async (msg) => {
          setMensaje(msg || "Credenciales guardadas correctamente");
          await cargarServiciosCliente(clienteActual.id);
          await cargarClientes();
        }}
      />

      <ModalDetalleCliente
        key={`detalle-${clienteActual?.id || "none"}-${modal === "ver"}`}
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