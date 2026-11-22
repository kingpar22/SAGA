/* eslint-disable react-hooks/set-state-in-effect */
import { Fragment, useEffect, useMemo, useState } from "react";
import { API_URL } from "../../servicios/api.js";
import "./Empleados.css";
const vacio = {
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  telefono: "",
  email: "",
  puesto_id: "",
  fecha_ingreso: "",
  observaciones: "",
  zonas: [],
  zona_principal: "",
};
export default function Empleados() {
  const [items, setItems] = useState([]),
    [puestos, setPuestos] = useState([]),
    [zonas, setZonas] = useState([]),
    [busqueda, setBusqueda] = useState(""),
    [modal, setModal] = useState(""),
    [actual, setActual] = useState(null),
    [form, setForm] = useState(vacio),
    [error, setError] = useState(""),
    [mensaje, setMensaje] = useState(""),
    [cargando, setCargando] = useState(true),
    [guardando, setGuardando] = useState(false),
    [usuariosDisponibles, setUsuariosDisponibles] = useState([]),
    [rolesDisponibles, setRolesDisponibles] = useState([]),
    [cuentaForm, setCuentaForm] = useState({
      usuario_id: "",
      username: "",
      password: "",
      rol_id: "",
    }),
    [tipoVinculo, setTipoVinculo] = useState(""),
    [cuentaAlta, setCuentaAlta] = useState("ninguna");
  const [cambiosAbiertos, setCambiosAbiertos] = useState(null);
  const [historial, setHistorial] = useState([]),
    [histPagina, setHistPagina] = useState(1),
    [histPaginas, setHistPaginas] = useState(1),
    [histTotal, setHistTotal] = useState(0),
    [histCargando, setHistCargando] = useState(false),
    [histError, setHistError] = useState("");
  const usuario = (() => {
    try {
      return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
    } catch {
      return {};
    }
  })();
  const permisos = Array.isArray(usuario.permisos) ? usuario.permisos : [];
  const superadmin =
    String(usuario.rol || usuario.rol_codigo || "").toUpperCase() ===
      "SUPERADMIN" ||
    (Array.isArray(usuario.roles) &&
      usuario.roles.some(
        (r) =>
          String(
            typeof r === "string" ? r : r?.codigo || r?.nombre || "",
          ).toUpperCase() === "SUPERADMIN",
      ));
  const puede = (p) =>
    superadmin ||
    permisos.includes(p) ||
    permisos.includes("roles.administrar");

  async function api(ruta, opts = {}) {
    const url = `${API_URL}${ruta}`;

    try {
      const respuesta = await fetch(url, {
        ...opts,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionStorage.getItem("saga_token")}`,
          ...opts.headers,
        },
      });

      const texto = await respuesta.text();

      let datos = {};

      try {
        datos = texto ? JSON.parse(texto) : {};
      } catch {
        console.error("Respuesta no JSON:", texto);
      }

      if (!respuesta.ok || datos.ok === false) {
        console.error("Error API SAGA:", {
          url,
          estado: respuesta.status,
          respuesta: datos,
          texto,
        });

        throw new Error(
          datos.mensaje ||
            `Error HTTP ${respuesta.status}: ${respuesta.statusText}`,
        );
      }

      return datos;
    } catch (error) {
      console.error("Error en solicitud SAGA:", url, error);
      throw error;
    }
  }

  async function cargar() {
    try {
      setCargando(true);
      setError("");
      const [a, b] = await Promise.all([
        api("/empleados"),
        api("/empleados/catalogos"),
      ]);
      setItems(a.empleados || []);
      setPuestos(b.puestos || []);
      setZonas(b.zonas || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    if (puede("empleados.ver")) cargar();
    else setCargando(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [filtroPuesto, setFiltroPuesto] = useState("TODOS");
  const [filtroZona, setFiltroZona] = useState("TODAS");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLocaleLowerCase("es");
    return items.filter((e) => {
      const coincideTexto =
        !texto ||
        [
          e.folio,
          e.nombres,
          e.apellido_paterno,
          e.apellido_materno,
          e.puesto_nombre,
          e.telefono,
          e.email,
          e.username,
        ].some((x) =>
          String(x ?? "")
            .toLocaleLowerCase("es")
            .includes(texto),
        );
      const coincideEstado =
        filtroEstado === "TODOS" || e.estado === filtroEstado;
      const coincidePuesto =
        filtroPuesto === "TODOS" ||
        (filtroPuesto === "SIN_PUESTO"
          ? e.puesto_id == null
          : String(e.puesto_id) === filtroPuesto);
      const coincideZona =
        filtroZona === "TODAS" ||
        (filtroZona === "SIN_ZONA"
          ? !(e.zonas || []).length
          : (e.zonas || []).some((z) => String(z.zona_id) === filtroZona));
      return coincideTexto && coincideEstado && coincidePuesto && coincideZona;
    });
  }, [items, busqueda, filtroEstado, filtroPuesto, filtroZona]);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const empleadosPagina = useMemo(
    () =>
      filtrados.slice((paginaActual - 1) * porPagina, paginaActual * porPagina),
    [filtrados, paginaActual, porPagina],
  );
  const reiniciarPagina = () => setPagina(1);
  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroEstado("TODOS");
    setFiltroPuesto("TODOS");
    setFiltroZona("TODAS");
    setPagina(1);
  };
  async function abrirHistorial(empleado, pagina = 1) {
    setActual(empleado);
    setModal("historial");
    setHistCargando(true);
    setHistError("");
    setCambiosAbiertos(null);
    try {
      const d = await api(
        `/empleados/${empleado.id}/historial?pagina=${pagina}`,
      );
      setHistorial(d.historial || []);
      setHistPagina(d.pagina || 1);
      setHistPaginas(d.paginas || 1);
      setHistTotal(d.total || 0);
    } catch (e) {
      setHistError(e.message);
    } finally {
      setHistCargando(false);
    }
  }
  const camposOcultos = /password|contrasena|contraseña|token|secret|secreto|hash|cookie|authorization|credencial|api_key|llave_privada|clave_privada/i;
  const etiquetasAuditoria = {
    nombres: "Nombres", apellido_paterno: "Apellido paterno",
    apellido_materno: "Apellido materno", telefono: "Teléfono",
    email: "Correo", puesto_id: "Puesto", estado: "Estado",
    fecha_ingreso: "Fecha de ingreso", observaciones: "Observaciones",
    zonas: "Zonas", zona_principal: "Zona principal",
    empleado_id: "Empleado ID", usuario_id: "Usuario ID",
    username: "Usuario SAGA", folio: "Folio",
  };
  const interpretarAuditoria = (valor) => {
    if (!valor) return null;
    if (typeof valor === "object" && !Array.isArray(valor)) return valor;
    if (typeof valor !== "string") return null;
    try {
      const dato = JSON.parse(valor);
      return dato && typeof dato === "object" && !Array.isArray(dato) ? dato : null;
    } catch { return null; }
  };
  const textoAuditoria = (valor, campo = "") => {
    if (valor === null || valor === undefined || valor === "") return "—";
    if (typeof valor === "boolean") return valor ? "Sí" : "No";
    if (Array.isArray(valor)) {
      return valor.map((v) => textoAuditoria(v, campo)).join(", ") || "—";
    }
    if (typeof valor === "object") {
      const nombre = valor.zona_nombre || valor.nombre || valor.username;
      if (nombre && Object.keys(valor).length <= 3) return String(nombre);
      return "Información estructurada";
    }
    if (campo === "puesto_id") {
      const puesto = puestos.find((p) => String(p.id) === String(valor));
      return puesto ? puesto.nombre : String(valor);
    }
    if (campo === "zona_principal") {
      const zona = zonas.find((z) => String(z.id) === String(valor));
      return zona ? zona.nombre : String(valor);
    }
    return String(valor);
  };
  const obtenerCambios = (registro) => {
    const antes = interpretarAuditoria(registro.datos_anteriores);
    const despues = interpretarAuditoria(registro.datos_nuevos);
    if (!antes && !despues) return [];
    const claves = new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})]);
    return [...claves].filter((clave) => !camposOcultos.test(clave)).map((clave) => {
      const previo = antes && Object.prototype.hasOwnProperty.call(antes, clave) ? antes[clave] : undefined;
      const nuevo = despues && Object.prototype.hasOwnProperty.call(despues, clave) ? despues[clave] : undefined;
      if (previo === undefined && nuevo === undefined) return null;
      if (JSON.stringify(previo) === JSON.stringify(nuevo)) return null;
      return { clave, etiqueta: etiquetasAuditoria[clave] || clave.replaceAll("_", " "),
        anterior: previo === undefined ? "No registrado" : textoAuditoria(previo, clave),
        nuevo: nuevo === undefined ? "No registrado" : textoAuditoria(nuevo, clave) };
    }).filter(Boolean);
  };
 const alternarCambios = (id) => {
  setCambiosAbiertos((prev) => (prev === id ? null : id));
};

  const fechaAuditoria = (v) => {
    if (!v) return "—";
    const d = new Date(v);
    return Number.isNaN(d.getTime())
      ? String(v)
      : d.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
  };
  const nuevo = () => {
    setActual(null);
    setForm({ ...vacio, zonas: [] });
    setCuentaAlta("ninguna");
    setCuentaForm({ usuario_id: "", username: "", password: "", rol_id: "" });
    setError("");
    setModal("form");
  };
  const editar = (e) => {
    setActual(e);
    setForm({
      nombres: e.nombres || "",
      apellido_paterno: e.apellido_paterno || "",
      apellido_materno: e.apellido_materno || "",
      telefono: e.telefono || "",
      email: e.email || "",
      puesto_id: e.puesto_id || "",
      fecha_ingreso: e.fecha_ingreso
        ? String(e.fecha_ingreso).slice(0, 10)
        : "",
      observaciones: e.observaciones || "",
      zonas: e.zonas.map((z) => z.zona_id),
      zona_principal:
        e.zonas.find((z) => Number(z.es_principal) === 1)?.zona_id || "",
    });
    setError("");
    setModal("form");
  };
  const campo = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  async function elegirCuentaAlta(tipo) {
    setCuentaAlta(tipo);
    setCuentaForm({ usuario_id: "", username: "", password: "", rol_id: "" });
    setError("");
    if (tipo === "ninguna") return;
    try {
      const datos = await api(
        tipo === "crear"
          ? "/empleados/roles-disponibles"
          : "/empleados/usuarios-disponibles",
      );
      if (tipo === "crear") setRolesDisponibles(datos.roles || []);
      else setUsuariosDisponibles(datos.usuarios || []);
    } catch (e) {
      setError(e.message);
    }
  }
  async function abrirCuenta(empleado, tipo) {
    if (guardando) return;
    setActual(empleado);
    setTipoVinculo(tipo);
    setError("");
    setCuentaForm({ usuario_id: "", username: "", password: "", rol_id: "" });
    setUsuariosDisponibles([]);
    setRolesDisponibles([]);
    setModal("cuenta");
    try {
      const datos = await api(
        tipo === "crear"
          ? "/empleados/roles-disponibles"
          : "/empleados/usuarios-disponibles",
      );
      if (tipo === "crear") setRolesDisponibles(datos.roles || []);
      else setUsuariosDisponibles(datos.usuarios || []);
    } catch (e) {
      setError(e.message);
    }
  }
  async function guardarCuenta(ev) {
    ev.preventDefault();
    if (guardando || !actual) return;
    try {
      setGuardando(true);
      setError("");
      const crear = tipoVinculo === "crear";
      const payload = crear
        ? {
            username: cuentaForm.username.trim(),
            password: cuentaForm.password,
            rol_id: cuentaForm.rol_id,
          }
        : { usuario_id: cuentaForm.usuario_id };
      const d = await api(
        `/empleados/${actual.id}/${crear ? "crear-usuario" : "vincular-usuario"}`,
        { method: "POST", body: JSON.stringify(payload) },
      );
      setModal("");
      setMensaje(d.mensaje || "Cuenta vinculada correctamente");
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }
  const validarFormulario = () => {
    const soloLetras = /^[\p{L}][\p{L}\p{M} .'-]*$/u;
    for (const [valor, etiqueta, obligatorio] of [
      [form.nombres, "Nombres", true],
      [form.apellido_paterno, "Apellido paterno", false],
      [form.apellido_materno, "Apellido materno", false],
    ]) {
      const t = valor.trim();
      if (obligatorio && t.length < 2)
        return `${etiqueta}: escribe al menos 2 letras`;
      if (t && !soloLetras.test(t))
        return `${etiqueta}: utiliza solamente letras y separadores válidos`;
    }
    if (form.telefono && !/^\d{10}$/.test(form.telefono))
      return "El teléfono debe tener 10 dígitos numéricos";
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return "Introduce un correo válido";
    if (form.fecha_ingreso) {
      const d = new Date(`${form.fecha_ingreso}T12:00:00`);
      if (
        Number.isNaN(d.getTime()) ||
        d.toISOString().slice(0, 10) !== form.fecha_ingreso
      )
        return "La fecha de ingreso no es válida";
    }
    if (
      form.zona_principal &&
      !form.zonas.map(Number).includes(Number(form.zona_principal))
    )
      return "La zona principal debe estar entre las zonas seleccionadas";
    return "";
  };
  async function guardar(ev) {
    ev.preventDefault();
    const aviso = validarFormulario();
    if (aviso) {
      setError(aviso);
      return;
    }
    if (
      !actual &&
      cuentaAlta === "crear" &&
      (cuentaForm.username.trim().length < 4 ||
        cuentaForm.password.length < 8 ||
        !cuentaForm.rol_id)
    ) {
      setError(
        "Indica usuario (mínimo 4 caracteres), contraseña (mínimo 8) y rol",
      );
      return;
    }
    if (!actual && cuentaAlta === "existente" && !cuentaForm.usuario_id) {
      setError("Selecciona una cuenta existente");
      return;
    }
    try {
      setGuardando(true);
      setError("");
      const payload = actual
        ? form
        : {
            ...form,
            cuenta:
              cuentaAlta === "ninguna"
                ? { tipo: "ninguna" }
                : cuentaAlta === "crear"
                  ? {
                      tipo: "crear",
                      username: cuentaForm.username.trim(),
                      password: cuentaForm.password,
                      rol_id: cuentaForm.rol_id,
                    }
                  : { tipo: "existente", usuario_id: cuentaForm.usuario_id },
          };
      const d = await api(actual ? `/empleados/${actual.id}` : "/empleados", {
        method: actual ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setModal("");
      setMensaje(d.mensaje);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }
  async function estado(nuevoEstado) {
    try {
      setGuardando(true);
      setError("");
      const d = await api(`/empleados/${actual.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      setModal("");
      setMensaje(d.mensaje);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }
  if (!puede("empleados.ver"))
    return (
      <div className="empleados-page">
        <h2>Acceso restringido</h2>
        <p>No tienes permiso para consultar empleados.</p>
      </div>
    );
  return (
    <div className="empleados-page">
      <header className="empleados-head">
        <div>
          <h1>Gestión de empleados</h1>
          <p>Personal, puestos y zonas de trabajo</p>
        </div>
        {puede("empleados.crear") && (
          <button className="saga-btn saga-btn-primary" onClick={nuevo}>
            + Agregar empleado
          </button>
        )}
      </header>
      {mensaje && <div className="empleados-ok">{mensaje}</div>}
      {error && !modal && <div className="empleados-error">{error}</div>}
      <div className="empleados-stats">
        {[
          ["Total", items.length],
          ["Activos", items.filter((x) => x.estado === "ACTIVO").length],
          ["Inactivos", items.filter((x) => x.estado === "INACTIVO").length],
          ["Bajas", items.filter((x) => x.estado === "BAJA").length],
        ].map(([k, v]) => (
          <div key={k} className="empleados-stat">
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="empleados-card empleados-filtros-card">
        <div className="empleados-filtros-head">
          <h2>Buscar y filtrar empleados</h2>
          <button
            type="button"
            className="saga-btn saga-btn-secondary"
            onClick={limpiarFiltros}
          >
            Limpiar filtros
          </button>
        </div>
        <div className="empleados-filtros-grid">
          <label className="saga-form-group">
            <span>Buscar</span>
            <input
              className="saga-input"
              placeholder="Nombre, folio, teléfono, correo o usuario..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                reiniciarPagina();
              }}
            />
          </label>
          <label className="saga-form-group">
            <span>Estado laboral</span>
            <select
              className="saga-input"
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                reiniciarPagina();
              }}
            >
              <option value="TODOS">Todos los estados</option>
              <option value="ACTIVO">Activos</option>
              <option value="INACTIVO">Inactivos</option>
              <option value="BAJA">Bajas</option>
            </select>
          </label>
          <label className="saga-form-group">
            <span>Puesto</span>
            <select
              className="saga-input"
              value={filtroPuesto}
              onChange={(e) => {
                setFiltroPuesto(e.target.value);
                reiniciarPagina();
              }}
            >
              <option value="TODOS">Todos los puestos</option>
              <option value="SIN_PUESTO">Sin puesto</option>
              {puestos.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="saga-form-group">
            <span>Zona</span>
            <select
              className="saga-input"
              value={filtroZona}
              onChange={(e) => {
                setFiltroZona(e.target.value);
                reiniciarPagina();
              }}
            >
              <option value="TODAS">Todas las zonas</option>
              <option value="SIN_ZONA">Sin zona</option>
              {zonas.map((z) => (
                <option key={z.id} value={String(z.id)}>
                  {z.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <section className="empleados-card">
        <div className="empleados-listado-head">
          <h2>Listado de empleados</h2>
          <span className="empleados-resultados">
            {filtrados.length} de {items.length} empleados
          </span>
        </div>
        <div className="empleados-table-wrap">
          <table className="empleados-table">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Empleado</th>
                <th>Puesto</th>
                <th>Zonas</th>
                <th>Teléfono</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan="7">Cargando...</td>
                </tr>
              ) : filtrados.length === 0 ? (
                <tr>
                  <td colSpan="7">Sin resultados</td>
                </tr>
              ) : (
                empleadosPagina.map((e) => (
                  <tr key={e.id}>
                    <td>{e.folio || `#${e.id}`}</td>
                    <td>
                      <strong>
                        {[e.nombres, e.apellido_paterno, e.apellido_materno]
                          .filter(Boolean)
                          .join(" ")}
                      </strong>
                      <small>{e.email || ""}</small>
                    </td>
                    <td>{e.puesto_nombre || "Sin puesto"}</td>
                    <td>
                      {e.zonas.map((z) => z.zona_nombre).join(", ") ||
                        "Sin asignación"}
                    </td>
                    <td>{e.telefono || "—"}</td>
                    <td>
                      <span
                        className={`empleados-estado ${e.estado.toLowerCase()}`}
                      >
                        {e.estado}
                      </span>
                    </td>
                    <td>
                      <div className="empleados-actions">
                        <button
                          title="Consultar"
                          onClick={() => {
                            setActual(e);
                            setModal("ver");
                          }}
                        >
                          Ver
                        </button>
                        {puede("auditoria.ver") && (
                          <button
                            title="Ver historial"
                            onClick={() => abrirHistorial(e)}
                          >
                            Historial
                          </button>
                        )}
                        {puede("empleados.editar") && (
                          <button title="Editar" onClick={() => editar(e)}>
                            Editar
                          </button>
                        )}
                        {puede("empleados.estado") && (
                          <button
                            title="Cambiar estado"
                            onClick={() => {
                              setActual(e);
                              setError("");
                              setModal("estado");
                            }}
                          >
                            Estado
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
        {!cargando && filtrados.length > 0 && (
          <div className="empleados-paginacion">
            <label className="empleados-por-pagina">
              Mostrar{" "}
              <select
                className="saga-input"
                value={porPagina}
                onChange={(e) => {
                  setPorPagina(Number(e.target.value));
                  setPagina(1);
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>{" "}
              por página
            </label>
            <span className="empleados-rango">
              {(paginaActual - 1) * porPagina + 1}–
              {Math.min(paginaActual * porPagina, filtrados.length)} de{" "}
              {filtrados.length}
            </span>
            <div className="empleados-paginas">
              <button
                type="button"
                disabled={paginaActual <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <span>
                Página {paginaActual} de {totalPaginas}
              </span>
              <button
                type="button"
                disabled={paginaActual >= totalPaginas}
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </section>
      {modal && (
        <div className="saga-modal-overlay">
      <div
  className={`saga-modal saga-modal-lg empleados-modal ${
    modal === "historial" ? "empleados-modal-historial" : ""
  }`}
>
            <div className="saga-modal-header">
              <h2>
                {modal === "form"
                  ? actual
                    ? "Editar empleado"
                    : "Agregar empleado"
                  : modal === "ver"
                    ? "Datos del empleado"
                    : modal === "historial"
                      ? "Historial del Empleado"
                      : modal === "cuenta"
                        ? tipoVinculo === "crear"
                          ? "Crear y vincular usuario"
                          : "Vincular usuario existente"
                        : "Cambiar estado"}
              </h2>
              <button
                className="saga-btn-close"
                onClick={() => !guardando && setModal("")}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            {modal === "form" ? (
              <form onSubmit={guardar} className="empleados-modal-form">
                <div className="saga-modal-body empleados-modal-body">
                  {error && <div className="empleados-error">{error}</div>}
                  <div className="empleados-grid">
                    {[
                      ["nombres", "Nombres *"],
                      ["apellido_paterno", "Apellido paterno"],
                      ["apellido_materno", "Apellido materno"],
                      ["telefono", "Teléfono"],
                      ["email", "Correo electrónico"],
                    ].map(([key, label]) => (
                      <label key={key} className="saga-form-group">
                        <span>{label}</span>
                        <input
                          className="saga-input"
                          type={
                            key === "email"
                              ? "email"
                              : key === "telefono"
                                ? "tel"
                                : "text"
                          }
                          inputMode={key === "telefono" ? "numeric" : undefined}
                          pattern={key === "telefono" ? "[0-9]{10}" : undefined}
                          title={
                            key === "telefono"
                              ? "10 dígitos numéricos"
                              : undefined
                          }
                          required={key === "nombres"}
                          maxLength={
                            key === "nombres"
                              ? 120
                              : key.startsWith("apellido")
                                ? 100
                                : key === "telefono"
                                  ? 30
                                  : 150
                          }
                          value={form[key]}
                          onChange={(e) =>
                            campo(
                              key,
                              key === "telefono"
                                ? e.target.value.replace(/\D/g, "").slice(0, 10)
                                : e.target.value,
                            )
                          }
                        />
                      </label>
                    ))}
                    <label className="saga-form-group">
                      <span>Puesto</span>
                      <select
                        className="saga-input"
                        value={form.puesto_id}
                        onChange={(e) => campo("puesto_id", e.target.value)}
                      >
                        <option value="">Sin puesto</option>
                        {puestos.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="saga-form-group">
                      <span>Fecha de ingreso</span>
                      <input
                        className="saga-input"
                        type="date"
                        value={form.fecha_ingreso}
                        onChange={(e) => campo("fecha_ingreso", e.target.value)}
                      />
                    </label>
                    <fieldset className="empleados-zonas">
                      <legend>Zonas de trabajo</legend>
                      {zonas.length ? (
                        zonas.map((z) => (
                          <label key={z.id}>
                            <input
                              type="checkbox"
                              checked={form.zonas
                                .map(Number)
                                .includes(Number(z.id))}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  zonas: e.target.checked
                                    ? [...f.zonas, Number(z.id)]
                                    : f.zonas.filter(
                                        (x) => Number(x) !== Number(z.id),
                                      ),
                                  zona_principal:
                                    !e.target.checked &&
                                    Number(f.zona_principal) === Number(z.id)
                                      ? ""
                                      : f.zona_principal,
                                }))
                              }
                            />
                            {z.nombre}
                          </label>
                        ))
                      ) : (
                        <p>No hay zonas activas</p>
                      )}
                      <label className="saga-form-group">
                        <span>Zona principal</span>
                        <select
                          className="saga-input"
                          value={form.zona_principal}
                          onChange={(e) =>
                            campo("zona_principal", e.target.value)
                          }
                        >
                          <option value="">Sin zona principal</option>
                          {zonas
                            .filter((z) =>
                              form.zonas.map(Number).includes(Number(z.id)),
                            )
                            .map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.nombre}
                              </option>
                            ))}
                        </select>
                      </label>
                    </fieldset>
                    {!actual && (
                      <fieldset className="empleados-cuenta-alta empleados-wide">
                        <legend>Acceso al sistema SAGA</legend>
                        <p>
                          ¿Este empleado tendrá una cuenta para ingresar al
                          sistema?
                        </p>
                        <div className="empleados-cuenta-eleccion">
                          {[
                            ["ninguna", "Sin cuenta"],
                            ["crear", "Crear cuenta nueva"],
                            ["existente", "Vincular cuenta existente"],
                          ]
                            .filter(
                              ([tipo]) =>
                                tipo === "ninguna" ||
                                (tipo === "crear" && puede("usuarios.crear")) ||
                                (tipo === "existente" &&
                                  puede("usuarios.editar")),
                            )
                            .map(([tipo, texto]) => (
                              <label key={tipo}>
                                <input
                                  type="radio"
                                  name="tipoCuentaAlta"
                                  checked={cuentaAlta === tipo}
                                  onChange={() => elegirCuentaAlta(tipo)}
                                />
                                {texto}
                              </label>
                            ))}
                        </div>
                        {cuentaAlta === "crear" && (
                          <div className="empleados-cuenta-alta-campos">
                            <label className="saga-form-group">
                              <span>Usuario *</span>
                              <input
                                className="saga-input"
                                minLength={4}
                                maxLength={80}
                                autoComplete="off"
                                required
                                value={cuentaForm.username}
                                onChange={(e) =>
                                  setCuentaForm((f) => ({
                                    ...f,
                                    username: e.target.value,
                                  }))
                                }
                              />
                            </label>
                            <label className="saga-form-group">
                              <span>Contraseña *</span>
                              <input
                                className="saga-input"
                                type="password"
                                minLength={8}
                                autoComplete="new-password"
                                required
                                value={cuentaForm.password}
                                onChange={(e) =>
                                  setCuentaForm((f) => ({
                                    ...f,
                                    password: e.target.value,
                                  }))
                                }
                              />
                            </label>
                            <label className="saga-form-group">
                              <span>Rol *</span>
                              <select
                                className="saga-input"
                                required
                                value={cuentaForm.rol_id}
                                onChange={(e) =>
                                  setCuentaForm((f) => ({
                                    ...f,
                                    rol_id: e.target.value,
                                  }))
                                }
                              >
                                <option value="">Seleccionar rol</option>
                                {rolesDisponibles.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.nombre}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                        {cuentaAlta === "existente" && (
                          <label className="saga-form-group empleados-cuenta-alta-campos">
                            <span>Usuario disponible *</span>
                            <select
                              className="saga-input"
                              required
                              value={cuentaForm.usuario_id}
                              onChange={(e) =>
                                setCuentaForm((f) => ({
                                  ...f,
                                  usuario_id: e.target.value,
                                }))
                              }
                            >
                              <option value="">Seleccionar usuario</option>
                              {usuariosDisponibles.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.username} — {u.estado}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </fieldset>
                    )}
                    <label className="saga-form-group empleados-wide">
                      <span>Observaciones</span>
                      <textarea
                        className="saga-textarea"
                        rows="3"
                        maxLength="3000"
                        value={form.observaciones}
                        onChange={(e) => campo("observaciones", e.target.value)}
                      />
                    </label>
                  </div>
                </div>
                <div className="saga-modal-footer">
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary"
                    onClick={() => setModal("")}
                    disabled={guardando}
                  >
                    Cancelar
                  </button>
                  <button
                    className="saga-btn saga-btn-primary"
                    disabled={guardando}
                  >
                    {guardando
                      ? "Guardando..."
                      : actual
                        ? "Guardar cambios"
                        : "Crear empleado"}
                  </button>
                </div>
              </form>
            ) : modal === "ver" ? (
              <>
                <div className="saga-modal-body empleados-modal-body">
                  <div className="empleados-detail">
                    {[
                      ["Folio", actual.folio],
                      [
                        "Nombre",
                        [
                          actual.nombres,
                          actual.apellido_paterno,
                          actual.apellido_materno,
                        ]
                          .filter(Boolean)
                          .join(" "),
                      ],
                      ["Puesto", actual.puesto_nombre],
                      ["Teléfono", actual.telefono],
                      ["Correo", actual.email],
                      [
                        "Ingreso",
                        actual.fecha_ingreso
                          ? String(actual.fecha_ingreso).slice(0, 10)
                          : "—",
                      ],
                      ["Estado", actual.estado],
                      [
                        "Zonas",
                        actual.zonas.map((z) => z.zona_nombre).join(", "),
                      ],
                      ["Usuario SAGA", actual.username || "Sin cuenta"],
                      ["Observaciones", actual.observaciones],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <span>{k}</span>
                        <strong>{v || "—"}</strong>
                      </div>
                    ))}
                  </div>
                  {!actual.usuario_id &&
                    actual.estado === "ACTIVO" &&
                    (puede("usuarios.crear") || puede("usuarios.editar")) && (
                      <div className="empleados-cuenta-actions">
                        {puede("usuarios.crear") && (
                          <button
                            type="button"
                            className="saga-btn saga-btn-primary"
                            onClick={() => abrirCuenta(actual, "crear")}
                          >
                            Crear y vincular usuario
                          </button>
                        )}
                        {puede("usuarios.editar") && (
                          <button
                            type="button"
                            className="saga-btn saga-btn-secondary"
                            onClick={() => abrirCuenta(actual, "existente")}
                          >
                            Vincular usuario existente
                          </button>
                        )}
                      </div>
                    )}
                </div>
                <div className="saga-modal-footer">
                  <button
                    className="saga-btn saga-btn-secondary"
                    onClick={() => setModal("")}
                  >
                    Cerrar
                  </button>
                </div>
              </>
            ) : modal === "historial" ? (
              <>
                <div className="saga-modal-body empleados-modal-body">
                  <p>
                    Historial de{" "}
                    <strong>
                      {[actual.nombres, actual.apellido_paterno]
                        .filter(Boolean)
                        .join(" ")}
                    </strong>{" "}
                    · {histTotal} registros
                  </p>
                  {histError && (
                    <div className="empleados-error">{histError}</div>
                  )}
                  {histCargando ? (
                    <p>Cargando historial...</p>
                  ) : historial.length === 0 ? (
                    <p>No hay registros de auditoría para este empleado.</p>
                  ) : (
                    <div className="empleados-table-wrap">
                      <table className="empleados-table empleados-historial-tabla">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Acción</th>
                            <th>Responsable</th>
                            <th>Resultado</th>
                            <th>Descripción</th>
                            <th>Detalles</th>
                          </tr>
                        </thead>
                        <tbody>
                          {historial.map((h) => (
                            <Fragment key={h.id}>
                            <tr>
                              <td>{fechaAuditoria(h.created_at)}</td>
                              <td>
                                {h.accion
                                  .replace(/^EMPLEADO_/, "")
                                  .replaceAll("_", " ")}
                              </td>
                              <td>{h.responsable}</td>
                              <td>{h.resultado}</td>
                              <td>{h.descripcion || "—"}</td>
                              <td>
                                {obtenerCambios(h).length > 0 ? (
                                  <button type="button" className="empleados-ver-cambios"
                                    aria-expanded={cambiosAbiertos === h.id}
                                    onClick={() => alternarCambios(h.id)}>
                                    {cambiosAbiertos === h.id ? "Ocultar cambios" : "Ver cambios"}
                                  </button>
                                ) : <span className="empleados-sin-cambios">Sin detalle disponible</span>}
                              </td>
                            </tr>
                            {cambiosAbiertos === h.id && obtenerCambios(h).length > 0 && (
                              <tr key={`${h.id}-cambios`} className="empleados-cambios-fila">
                                <td colSpan={6}>
                                  <div className="empleados-cambios-panel">
                                    <strong>Detalle de la operación</strong>
                                    <div className="empleados-cambios-scroll">
                                      <table className="empleados-cambios-tabla">
                                        <thead><tr><th>Campo</th><th>Antes</th><th>Después</th></tr></thead>
                                        <tbody>{obtenerCambios(h).map((c) => (
                                          <tr key={c.clave}>
                                            <td>{c.etiqueta}</td>
                                            <td>{c.anterior}</td>
                                            <td>{c.nuevo}</td>
                                          </tr>
                                        ))}</tbody>
                                      </table>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="empleados-historial-paginacion">
                    <button
                      type="button"
                      disabled={histCargando || histPagina <= 1}
                      onClick={() => abrirHistorial(actual, histPagina - 1)}
                    >
                      Anterior
                    </button>
                    <span>
                      Página {histPagina} de {histPaginas}
                    </span>
                    <button
                      type="button"
                      disabled={histCargando || histPagina >= histPaginas}
                      onClick={() => abrirHistorial(actual, histPagina + 1)}
                    >
                      Siguiente
                    </button>
                  </div>
                </div>
                <div className="saga-modal-footer">
                  <button
                    className="saga-btn saga-btn-secondary"
                    onClick={() => setModal("")}
                  >
                    Cerrar
                  </button>
                </div>
              </>
            ) : modal === "cuenta" ? (
              <form className="empleados-modal-form" onSubmit={guardarCuenta}>
                <div className="saga-modal-body empleados-modal-body">
                  <p>
                    Empleado:{" "}
                    <strong>
                      {[actual.nombres, actual.apellido_paterno]
                        .filter(Boolean)
                        .join(" ")}
                    </strong>
                  </p>
                  {tipoVinculo === "crear" ? (
                    <div className="empleados-cuenta-form">
                      <label className="saga-form-group">
                        <span>Nombre de usuario *</span>
                        <input
                          className="saga-input"
                          minLength={4}
                          maxLength={80}
                          required
                          autoComplete="off"
                          value={cuentaForm.username}
                          onChange={(e) =>
                            setCuentaForm((f) => ({
                              ...f,
                              username: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="saga-form-group">
                        <span>Contraseña *</span>
                        <input
                          className="saga-input"
                          type="password"
                          minLength={8}
                          required
                          autoComplete="new-password"
                          value={cuentaForm.password}
                          onChange={(e) =>
                            setCuentaForm((f) => ({
                              ...f,
                              password: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="saga-form-group">
                        <span>Rol *</span>
                        <select
                          className="saga-input"
                          required
                          value={cuentaForm.rol_id}
                          onChange={(e) =>
                            setCuentaForm((f) => ({
                              ...f,
                              rol_id: e.target.value,
                            }))
                          }
                        >
                          <option value="">Seleccionar rol</option>
                          {rolesDisponibles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : (
                    <label className="saga-form-group">
                      <span>Usuario sin empleado asignado *</span>
                      <select
                        className="saga-input"
                        required
                        value={cuentaForm.usuario_id}
                        onChange={(e) =>
                          setCuentaForm((f) => ({
                            ...f,
                            usuario_id: e.target.value,
                          }))
                        }
                      >
                        <option value="">Seleccionar usuario</option>
                        {usuariosDisponibles.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.username} — {u.estado}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {error && <div className="empleados-error">{error}</div>}
                </div>
                <div className="saga-modal-footer">
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary"
                    disabled={guardando}
                    onClick={() => setModal("")}
                  >
                    Cancelar
                  </button>
                  <button
                    className="saga-btn saga-btn-primary"
                    disabled={guardando}
                  >
                    {guardando
                      ? "Guardando..."
                      : tipoVinculo === "crear"
                        ? "Crear y vincular"
                        : "Vincular usuario"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="saga-modal-body empleados-modal-body">
                  <p>
                    Selecciona la acción <strong>{actual.nombres}</strong>. Se
                    conservará su historial.
                  </p>
                  <div className="empleados-estado-opciones">
                    {actual.estado === "ACTIVO" ? (
                      <>
                        <button
                          type="button"
                          className="empleados-estado-opcion inactivar"
                          disabled={guardando}
                          onClick={() => estado("INACTIVO")}
                        >
                          <i className="fas fa-user-clock"></i>
                          <strong>Inactivar</strong>
                          <span>Suspensión temporal</span>
                        </button>
                        <button
                          type="button"
                          className="empleados-estado-opcion baja"
                          disabled={guardando}
                          onClick={() => estado("BAJA")}
                        >
                          <i className="fas fa-user-minus"></i>
                          <strong>Dar de baja</strong>
                          <span>Salida del personal</span>
                        </button>
                      </>
                    ) : actual.estado === "INACTIVO" ? (
                      <>
                        <button
                          type="button"
                          className="empleados-estado-opcion reactivar"
                          disabled={guardando}
                          onClick={() => estado("ACTIVO")}
                        >
                          <i className="fas fa-user-check"></i>
                          <strong>Reactivar</strong>
                          <span>Regresar a activo</span>
                        </button>
                        <button
                          type="button"
                          className="empleados-estado-opcion baja"
                          disabled={guardando}
                          onClick={() => estado("BAJA")}
                        >
                          <i className="fas fa-user-minus"></i>
                          <strong>Dar de baja</strong>
                          <span>Salida del personal</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="empleados-estado-opcion reactivar"
                        disabled={guardando}
                        onClick={() => estado("ACTIVO")}
                      >
                        <i className="fas fa-user-check"></i>
                        <strong>Reingresar</strong>
                        <span>Registrar nuevamente como activo</span>
                      </button>
                    )}
                  </div>
                  {actual.usuario_id && (
                    <p className="empleados-warning">
                      Al inactivar o dar de baja a este empleado, SAGA
                      desactivará su cuenta vinculada y revocará sus sesiones
                      activas. Al reactivar al empleado, su cuenta no se
                      reactivará automáticamente: deberá habilitarse desde
                      Usuarios.
                    </p>
                  )}
                  {error && <div className="empleados-error">{error}</div>}
                </div>
                <div className="saga-modal-footer">
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary"
                    disabled={guardando}
                    onClick={() => setModal("")}
                  >
                    Cancelar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
