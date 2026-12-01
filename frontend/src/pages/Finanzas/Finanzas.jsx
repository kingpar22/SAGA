/* eslint-disable react-hooks/exhaustive-deps */
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../servicios/api.js";
import "./Finanzas.css";

const API_BASE = API_URL;
const CLIENTES_POR_PAGINA = 50;

function formatoMoneda(valor, moneda = "MXN") {
  const num = Number(valor || 0);
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: moneda,
    minimumFractionDigits: 2,
  }).format(num);
}

function formatoFechaLegible(valor) {
  if (!valor) return "—";
  const str = String(valor);
  const soloFecha = str.includes("T") ? str.split("T")[0] : str.split(" ")[0];
  const partes = soloFecha.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return str;
}

function periodoActualISO() {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

function fechaHoyMasDias(dias = 5) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function fechaHoyMasMeses(meses = 6) {
  const fecha = new Date();
  fecha.setMonth(fecha.getMonth() + meses);
  return fecha.toISOString().slice(0, 10);
}

function variantesMonto(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return [];
  const fijo = num.toFixed(2);
  const sinCeros = String(num);
  return [num, fijo, sinCeros, `$${fijo}`, `$${sinCeros}`];
}

function limpiarValorTelefono(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    return limpiarValorTelefono(
      val.telefono || val.celular || val.numero || val.valor || ""
    );
  }
  const str = String(val).trim();
  if (!str) return "";
  const lower = str.toLowerCase();
  if (
    [
      "null",
      "undefined",
      "n/a",
      "na",
      "s/n",
      "sn",
      "sin telefono",
      "sin teléfono",
      "no aplica",
      "no disponible",
      "-",
      "--",
    ].includes(lower)
  ) {
    return "";
  }
  return str;
}

function obtenerNombreCliente(c) {
  if (!c) return "Cliente";
  if (c.nombre_completo) return String(c.nombre_completo).trim();
  if (c.nombre_razon_social) return String(c.nombre_razon_social).trim();
  if (c.razon_social) return String(c.razon_social).trim();

  const completo = [
    c.nombres || c.nombre,
    c.apellido_paterno || c.apellido1,
    c.apellido_materno || c.apellido2,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  return (
    completo ||
    (c.nombre_comercial ? String(c.nombre_comercial).trim() : "") ||
    `Cliente #${c.id}`
  );
}

function buscarTelefonoEnObjeto(obj, profundidad = 0) {
  if (!obj || typeof obj !== "object" || profundidad > 3) return "";

  const clavesDirectas = [
    "telefono",
    "telefono_principal",
    "telefono_contacto",
    "telefono_1",
    "telefono_2",
    "telefono_movil",
    "telefono_celular",
    "numero_telefono",
    "contacto_telefono",
    "celular",
    "movil",
    "tel",
    "whatsapp",
  ];

  for (const k of clavesDirectas) {
    if (obj[k] !== undefined && obj[k] !== null) {
      const limpio = limpiarValorTelefono(obj[k]);
      if (limpio) return limpio;
    }
  }

  for (const [clave, valor] of Object.entries(obj)) {
    if (Array.isArray(valor)) {
      for (const item of valor) {
        const limpio = limpiarValorTelefono(item);
        if (limpio) return limpio;
        if (typeof item === "object") {
          const anidado = buscarTelefonoEnObjeto(item, profundidad + 1);
          if (anidado) return anidado;
        }
      }
    } else if (
      valor &&
      typeof valor === "object" &&
      /tel|cel|movil|contacto|ubicacion|domicilio|direccion|cliente|servicio/i.test(
        clave
      )
    ) {
      const anidado = buscarTelefonoEnObjeto(valor, profundidad + 1);
      if (anidado) return anidado;
    }
  }

  return "";
}

function obtenerTelefonoOpcional(c, servicios = []) {
  const directo = buscarTelefonoEnObjeto(c);
  if (directo) return directo;

  if (Array.isArray(servicios)) {
    for (const srv of servicios) {
      const telSrv = buscarTelefonoEnObjeto(srv);
      if (telSrv) return telSrv;
    }
  }

  return "";
}

function extraerCamposUbicacion(c, servicios = []) {
  const u =
    c && typeof c === "object"
      ? c.ubicacion || c.domicilio || c.direccion || {}
      : {};
  const primerSrv =
    Array.isArray(servicios) && servicios.length > 0 ? servicios[0] : {};

  const colonias = [
    c?.colonia,
    c?.colonia_nombre,
    c?.colonia_instalacion,
    c?.nombre_colonia,
    u?.colonia,
    u?.colonia_nombre,
    u?.nombre_colonia,
    primerSrv?.colonia,
    primerSrv?.colonia_nombre,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const zonas = [
    c?.zona_nombre && String(c.zona_nombre).trim() !== "Sin zona"
      ? c.zona_nombre
      : null,
    c?.zona,
    u?.zona_nombre,
    u?.zona,
    primerSrv?.zona_nombre && String(primerSrv.zona_nombre).trim() !== "Sin zona"
      ? primerSrv.zona_nombre
      : null,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const localidades = [c?.localidad, u?.localidad, primerSrv?.localidad]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const ciudades = [
    c?.ciudad,
    c?.municipio,
    u?.ciudad,
    u?.municipio,
    primerSrv?.ciudad,
    primerSrv?.municipio,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const calles = [
    c?.calle,
    c?.numero_exterior ? `#${c.numero_exterior}` : null,
    c?.direccion_completa,
    u?.calle,
    primerSrv?.calle,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  const referencias = [
    c?.referencia_instalacion,
    c?.referencia,
    u?.referencia,
    primerSrv?.referencia,
    primerSrv?.referencia_instalacion,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim());

  return { colonias, zonas, localidades, ciudades, calles, referencias };
}

function obtenerColoniaEtiqueta(c, servicios = []) {
  const { colonias, zonas, localidades, ciudades } = extraerCamposUbicacion(
    c,
    servicios
  );
  if (colonias[0]) {
    const limpio = colonias[0].replace(/^col\.?\s*/i, "").trim();
    return limpio ? `Col. ${limpio}` : "";
  }
  if (zonas[0]) return `Zona: ${zonas[0]}`;
  if (localidades[0]) return localidades[0];
  if (ciudades[0]) return ciudades[0];
  return "";
}

function formatearUbicacionCliente(c, servicios = []) {
  const { colonias, zonas, localidades, ciudades, calles } =
    extraerCamposUbicacion(c, servicios);

  const colLimpia = colonias[0]
    ? colonias[0].replace(/^col\.?\s*/i, "").trim()
    : "";

  const partes = [
    calles[0] || "",
    colLimpia ? `Col. ${colLimpia}` : "",
    localidades[0] || "",
    ciudades[0] || "",
    zonas[0] ? `Zona: ${zonas[0]}` : "",
  ].filter(Boolean);

  return partes.length > 0 ? partes.join(" • ") : "Sin ubicación";
}

function formatearUbicacionServicio(s) {
  if (!s) return "";
  const calleConNum = [s.calle, s.numero_exterior ? `#${s.numero_exterior}` : ""]
    .filter(Boolean)
    .join(" ");
  const colLimpia = s.colonia
    ? String(s.colonia).replace(/^col\.?\s*/i, "").trim()
    : "";
  const partes = [
    calleConNum,
    colLimpia ? `Col. ${colLimpia}` : "",
    s.localidad,
    s.ciudad,
    s.zona_nombre && String(s.zona_nombre).trim() !== "Sin zona"
      ? `Zona: ${s.zona_nombre}`
      : "",
  ]
    .map((p) => String(p || "").trim())
    .filter(Boolean);

  return partes.join(" • ");
}

function obtenerNombresServiciosCliente(c, servicios = []) {
  if (Array.isArray(servicios) && servicios.length > 0) {
    return servicios
      .map(
        (s) =>
          s.plan_nombre ||
          s.nombre_plan ||
          s.servicio_nombre ||
          s.nombre ||
          `Servicio #${s.id}`
      )
      .filter(Boolean)
      .join(", ");
  }
  if (c?.planes_nombres) return String(c.planes_nombres).trim();
  if (c?.plan_nombre) return String(c.plan_nombre).trim();
  if (c?.servicio_nombre) return String(c.servicio_nombre).trim();
  return "Sin servicio registrado";
}

function detectarTipoServicioTexto(texto = "") {
  const t = String(texto || "").toLowerCase();
  const tieneTv =
    /\btv\b|televisi[oó]n|television|cable|catv|iptv|canales/.test(t);
  const tieneInternet =
    /internet|fibra|ftth|mbps|megas|\bmega\b|\bmegas\b|wifi|banda\s*ancha|datos/.test(
      t
    );

  if (tieneTv && tieneInternet) return "COMBO";
  if (tieneTv) return "TV";
  if (tieneInternet) return "INTERNET";
  return "";
}

function obtenerTiposServicioCliente(c, servicios = []) {
  const tipos = new Set();
  const listaSrv = Array.isArray(servicios)
    ? servicios
    : Array.isArray(c?.servicios)
    ? c.servicios
    : [];

  let tieneServicioRegistrado = false;

  for (const s of listaSrv) {
    tieneServicioRegistrado = true;
    const combinado = [
      s?.tipo_servicio,
      s?.categoria_servicio,
      s?.tipo_plan,
      s?.plan_nombre,
      s?.nombre_plan,
      s?.servicio_nombre,
      s?.nombre,
    ]
      .filter(Boolean)
      .join(" ");
    const tipo = detectarTipoServicioTexto(combinado);
    if (tipo === "COMBO") {
      tipos.add("TV");
      tipos.add("INTERNET");
      tipos.add("COMBO");
    } else if (tipo) {
      tipos.add(tipo);
    } else {
      tipos.add("OTRO");
    }
  }

  const nombreSrv = obtenerNombresServiciosCliente(c, servicios);
  const sinServicioTexto =
    !nombreSrv || nombreSrv.trim().toLowerCase() === "sin servicio registrado";

  if (!sinServicioTexto) {
    tieneServicioRegistrado = true;
    const textoGral = [
      c?.tipo_servicio,
      c?.categoria_servicio,
      nombreSrv,
    ]
      .filter(Boolean)
      .join(" ");
    const tipoGral = detectarTipoServicioTexto(textoGral);
    if (tipoGral === "COMBO") {
      tipos.add("TV");
      tipos.add("INTERNET");
      tipos.add("COMBO");
    } else if (tipoGral) {
      tipos.add(tipoGral);
    } else {
      tipos.add("OTRO");
    }
  }

  if (!tieneServicioRegistrado) {
    const precios = obtenerPreciosPlanCliente(c, servicios);
    if (precios.length > 0) {
      tipos.add("OTRO");
    }
  }

  return [...tipos];
}

function obtenerPreciosPlanCliente(c, servicios = []) {
  const precios = new Set();
  const listaSrv = Array.isArray(servicios)
    ? servicios
    : Array.isArray(c?.servicios)
    ? c.servicios
    : [];

  for (const s of listaSrv) {
    for (const raw of [
      s?.precio_mensual,
      s?.precio_plan,
      s?.costo_mensual,
      s?.tarifa,
      s?.precio,
    ]) {
      const num = Number(raw);
      if (Number.isFinite(num) && num > 0) {
        precios.add(num.toFixed(2));
      }
    }
  }

  for (const raw of [
    c?.precio_mensual,
    c?.precio_plan,
    c?.costo_mensual,
    c?.tarifa,
    c?.precio,
  ]) {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      precios.add(num.toFixed(2));
    }
  }

  return [...precios];
}

function obtenerDiasCorteCliente(c) {
  const dias = new Set();
  const directos = [c?.dia_corte, c?.dia_cobro, c?.dia_pago];
  for (const d of directos) {
    const num = Number(d);
    if (Number.isInteger(num) && num >= 1 && num <= 31) {
      dias.add(num);
    }
  }
  if (Array.isArray(c?.servicios)) {
    for (const s of c.servicios) {
      const num = Number(s?.dia_corte || s?.dia_cobro);
      if (Number.isInteger(num) && num >= 1 && num <= 31) {
        dias.add(num);
      }
    }
  }
  return [...dias];
}

function textoUbicacionCliente(c) {
  const { colonias, zonas, localidades, ciudades, calles, referencias } =
    extraerCamposUbicacion(c);
  return [
    ...colonias,
    ...zonas,
    ...localidades,
    ...ciudades,
    ...calles,
    ...referencias,
  ]
    .join(" ")
    .toLowerCase();
}

function textoBusquedaCliente(c) {
  const dias = obtenerDiasCorteCliente(c).flatMap((d) => [
    d,
    `corte ${d}`,
    `dia ${d}`,
    `día ${d}`,
  ]);

  return [
    c.id,
    c.folio,
    c.codigo_cliente,
    c.nombre_completo,
    c.nombres,
    c.nombre,
    c.apellido_paterno,
    c.apellido_materno,
    c.nombre_comercial,
    obtenerTelefonoOpcional(c),
    ...obtenerTiposServicioCliente(c),
    c.zona_nombre,
    c.calle,
    c.colonia,
    c.localidad,
    c.ciudad,
    c.referencia_instalacion,
    c.planes_nombres,
    c.plan_nombre,
    c.servicio_nombre,
    c.estado,
    ...dias,
    ...variantesMonto(c.costo_mensual),
    ...variantesMonto(c.precio_mensual),
    ...variantesMonto(c.saldo_pendiente),
  ]
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
    .join(" ")
    .toLowerCase();
}

function badgeEstadoCargo(estado) {
  const map = {
    PAGADO: "saga-badge-success",
    VENCIDO: "saga-badge-danger",
    PARCIAL: "saga-badge-warning",
    PENDIENTE: "saga-badge-info",
    CANCELADO: "saga-badge-inactive",
  };
  return map[estado] || "saga-badge-inactive";
}

function badgeEstadoPromesa(estado) {
  const map = {
    VIGENTE: "saga-badge-info",
    CUMPLIDA: "saga-badge-success",
    PENDIENTE: "saga-badge-warning",
    VENCIDA: "saga-badge-danger",
    RECHAZADA: "saga-badge-danger",
    CANCELADA: "saga-badge-inactive",
  };
  return map[estado] || "saga-badge-inactive";
}

function Finanzas() {
  const [tabActiva, setTabActiva] = useState("cobranza");
  const [cargando, setCargando] = useState(false);
  const [mensajeGlobal, setMensajeGlobal] = useState(null);

  const usuario = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
    } catch {
      return {};
    }
  }, []);

  const permisos = Array.isArray(usuario.permisos) ? usuario.permisos : [];
  const roles = Array.isArray(usuario.roles) ? usuario.roles : [];
  const esAdmin = roles.some((r) =>
    ["ADMIN", "ADMINISTRADOR", "SUPERADMIN"].includes(
      typeof r === "string" ? r : r?.codigo
    )
  );
  const puede = (perm) => esAdmin || permisos.includes(perm);

  const [contexto, setContexto] = useState({
    metodos_pago: [],
    conceptos_cobro: [],
    sesion_caja_abierta: null,
  });

  // Búsqueda y filtros combinados de clientes
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const [filtroSaldoCliente, setFiltroSaldoCliente] = useState("TODOS");
  const [filtroTipoServicio, setFiltroTipoServicio] = useState("TODOS");
  const [filtroPrecioPlan, setFiltroPrecioPlan] = useState("TODOS");
  const [filtroDiaCorte, setFiltroDiaCorte] = useState("TODOS");
  const [soloConTelefono, setSoloConTelefono] = useState(false);
  const [lugaresSeleccionados, setLugaresSeleccionados] = useState([]);
  const [filtroOpcionesLugar, setFiltroOpcionesLugar] = useState("");
  const [paginaClientes, setPaginaClientes] = useState(1);

  const [clientesLista, setClientesLista] = useState([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [estadoCuenta, setEstadoCuenta] = useState(null);

  // Filtros en tabla de cargos del cliente
  const [filtroEstadoCargo, setFiltroEstadoCargo] = useState("EXIGIBLES");
  const [busquedaCargo, setBusquedaCargo] = useState("");

  // Historial general de pagos y filtros
  const [historialPagos, setHistorialPagos] = useState([]);
  const [busquedaPago, setBusquedaPago] = useState("");
  const [filtroEstadoPago, setFiltroEstadoPago] = useState("TODOS");

  // Promesas de pago y filtros
  const [listaPromesas, setListaPromesas] = useState([]);
  const [busquedaPromesa, setBusquedaPromesa] = useState("");
  const [filtroEstadoPromesa, setFiltroEstadoPromesa] = useState("TODOS");

  // Modal Cargo Extra Individual
  const [modalCargoAbierto, setModalCargoAbierto] = useState(false);
  const [guardandoCargo, setGuardandoCargo] = useState(false);
  const [errorModalCargo, setErrorModalCargo] = useState("");
  const [formCargo, setFormCargo] = useState({
    servicio_id: "",
    concepto_cobro_id: "",
    periodo: periodoActualISO(),
    fecha_vencimiento: fechaHoyMasDias(5),
    subtotal: "",
    descuento: "0",
    impuestos: "0",
  });

  // Modal Cancelar Cargo Extra
  const [cargoACancelar, setCargoACancelar] = useState(null);
  const [motivoCancelacionCargo, setMotivoCancelacionCargo] = useState("");
  const [errorModalCancelacion, setErrorModalCancelacion] = useState("");
  const [cancelandoCargo, setCancelandoCargo] = useState(false);

  // Modal Generar Mensualidades Masivas
  const [modalMensualidadesAbierto, setModalMensualidadesAbierto] = useState(false);
  const [periodoMensualidad, setPeriodoMensualidad] = useState(periodoActualISO());
  const [generandoMensualidades, setGenerandoMensualidades] = useState(false);
  const [errorModalMensualidades, setErrorModalMensualidades] = useState("");

  // Modal de Cobro
  const [modalCobroAbierto, setModalCobroAbierto] = useState(false);
  const [cargosSeleccionados, setCargosSeleccionados] = useState({});
  const [detallesPago, setDetallesPago] = useState([
    { metodo_pago_id: "", monto: "", referencia: "" },
  ]);
  const [observacionesPago, setObservacionesPago] = useState("");
  const [procesandoPago, setProcesandoPago] = useState(false);
  const [errorModalCobro, setErrorModalCobro] = useState("");
  const [reciboEmitido, setReciboEmitido] = useState(null);

  // Modal Reverso de Pago
  const [pagoAReversar, setPagoAReversar] = useState(null);
  const [motivoReverso, setMotivoReverso] = useState("");
  const [errorModalReverso, setErrorModalReverso] = useState("");

  // Modal Promesa de Pago con abono parcial por porcentaje (0%, 20%, 30%, 40%, 50%)
  const [modalPromesaAbierto, setModalPromesaAbierto] = useState(false);
  const [errorModalPromesa, setErrorModalPromesa] = useState("");
  const [porcentajeAbonoPromesa, setPorcentajeAbonoPromesa] = useState(null);
  const [formPromesa, setFormPromesa] = useState({
    servicio_id: "",
    cargo_id: "",
    fecha_limite: fechaHoyMasDias(15),
    monto_comprometido: "",
    abono_inicial: "0.00",
    motivo: "",
  });

  const fetchApi = async (ruta, opciones = {}) => {
    const token = sessionStorage.getItem("saga_token");
    const res = await fetch(`${API_BASE}${ruta}`, {
      credentials: "include",
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opciones.headers || {}),
      },
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.mensaje || "Error en la operación");
    }
    return data;
  };

  const cargarContextoYClientes = async () => {
    try {
      const ctxData = await fetchApi("/finanzas/contexto");
      setContexto({
        metodos_pago: ctxData.metodos_pago || [],
        conceptos_cobro: ctxData.conceptos_cobro || [],
        sesion_caja_abierta: ctxData.sesion_caja_abierta || null,
      });

      if (
        Array.isArray(ctxData.clientes_filtro) &&
        ctxData.clientes_filtro.length > 0
      ) {
        setClientesLista(ctxData.clientes_filtro);
        return;
      }
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    }

    try {
      const cliData = await fetchApi("/clientes");
      const lista = Array.isArray(cliData.clientes)
        ? cliData.clientes
        : Array.isArray(cliData.data)
        ? cliData.data
        : Array.isArray(cliData.datos)
        ? cliData.datos
        : Array.isArray(cliData)
        ? cliData
        : [];
      setClientesLista(lista);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    }
  };

  const cargarEstadoCuenta = async (clienteId, clientePrevio = null) => {
    setCargando(true);
    setMensajeGlobal(null);
    if (clientePrevio) {
      setClienteSeleccionado(clientePrevio);
    }
    try {
      const data = await fetchApi(`/finanzas/estado-cuenta/${clienteId}`);
      setEstadoCuenta(data);
      setClienteSeleccionado((prev) => ({
        ...(prev || {}),
        ...(clientePrevio || {}),
        ...(data.cliente || {}),
      }));
      setFiltroEstadoCargo("EXIGIBLES");
      setBusquedaCargo("");
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setCargando(false);
    }
  };

  const cargarHistorialPagos = async () => {
    setCargando(true);
    try {
      const data = await fetchApi("/finanzas/pagos");
      setHistorialPagos(data.pagos || []);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setCargando(false);
    }
  };

  const cargarPromesas = async (servicioId = null) => {
    setCargando(true);
    try {
      const query = servicioId ? `?servicio_id=${servicioId}` : "";
      const data = await fetchApi(`/promesas-pago${query}`);
      setListaPromesas(data.promesas || []);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarContextoYClientes();

  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tabActiva === "pagos") cargarHistorialPagos();
    if (tabActiva === "promesas") cargarPromesas();
    
  }, [tabActiva]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPaginaClientes(1);
  }, [
    busquedaCliente,
    filtroSaldoCliente,
    filtroTipoServicio,
    filtroPrecioPlan,
    filtroDiaCorte,
    soloConTelefono,
    lugaresSeleccionados,
  ]);

  const opcionesTipoServicio = useMemo(() => {
    const disponibles = new Set();
    for (const c of clientesLista) {
      for (const t of obtenerTiposServicioCliente(c)) {
        disponibles.add(t);
      }
    }

    const base = [
      { valor: "INTERNET", label: "Internet" },
      { valor: "TV", label: "TV / Cable" },
      { valor: "COMBO", label: "TV + Internet" },
      { valor: "OTRO", label: "Planes / Otros servicios" },
    ];

    const filtradas = base.filter((op) => disponibles.has(op.valor));
    return filtradas.length > 0 ? filtradas : base;
  }, [clientesLista]);

  const opcionesPrecioPlan = useMemo(() => {
    const mapa = new Map();
    for (const c of clientesLista) {
      for (const precioStr of obtenerPreciosPlanCliente(c)) {
        if (!mapa.has(precioStr)) {
          mapa.set(precioStr, {
            valor: precioStr,
            label: formatoMoneda(precioStr),
          });
        }
      }
    }
    return [...mapa.values()].sort((a, b) => Number(a.valor) - Number(b.valor));
  }, [clientesLista]);

  const opcionesDiaCorte = useMemo(() => {
    const mapa = new Map();
    for (const c of clientesLista) {
      for (const dia of obtenerDiasCorteCliente(c)) {
        if (!mapa.has(dia)) {
          mapa.set(dia, { valor: String(dia), label: `Día ${dia}` });
        }
      }
    }
    return [...mapa.values()].sort((a, b) => Number(a.valor) - Number(b.valor));
  }, [clientesLista]);

  const opcionesLugarInstalacion = useMemo(() => {
    const mapa = new Map();

    for (const c of clientesLista) {
      const { colonias, zonas, localidades, ciudades } =
        extraerCamposUbicacion(c);

      const candidatos = [
        ...colonias.map((col) => {
          const limpio = col.replace(/^col\.?\s*/i, "").trim();
          return {
            label: `Col. ${limpio}`,
            busqueda: limpio.toLowerCase(),
            tipo: "Colonia",
          };
        }),
        ...zonas.map((z) => ({
          label: z,
          busqueda: z.toLowerCase(),
          tipo: "Zona",
        })),
        ...localidades.map((l) => {
          const limpio = l.replace(/^col\.?\s*/i, "").trim();
          return {
            label: limpio,
            busqueda: limpio.toLowerCase(),
            tipo: "Localidad",
          };
        }),
        ...ciudades.map((ci) => {
          const limpio = ci.replace(/^col\.?\s*/i, "").trim();
          return {
            label: limpio,
            busqueda: limpio.toLowerCase(),
            tipo: "Ciudad",
          };
        }),
      ];

      for (const item of candidatos) {
        if (!item.busqueda) continue;
        if (!mapa.has(item.busqueda)) {
          mapa.set(item.busqueda, {
            valor: item.label,
            busqueda: item.busqueda,
            clave: item.busqueda,
            tipo: item.tipo,
            conteo: 0,
          });
        }
      }
    }

    for (const entry of mapa.values()) {
      entry.conteo = clientesLista.filter((c) =>
        textoUbicacionCliente(c).includes(entry.busqueda)
      ).length;
    }

    return [...mapa.values()].sort((a, b) =>
      a.valor.localeCompare(b.valor, "es")
    );
  }, [clientesLista]);

  const opcionesLugarFiltradas = useMemo(() => {
    const q = filtroOpcionesLugar.trim().toLowerCase();
    if (!q) return opcionesLugarInstalacion;
    return opcionesLugarInstalacion.filter(
      (op) =>
        op.valor.toLowerCase().includes(q) || op.tipo.toLowerCase().includes(q)
    );
  }, [opcionesLugarInstalacion, filtroOpcionesLugar]);

  const toggleLugarCheckbox = (clave) => {
    setLugaresSeleccionados((prev) =>
      prev.includes(clave) ? prev.filter((item) => item !== clave) : [...prev, clave]
    );
  };

  const limpiarTodosLosFiltros = () => {
    setBusquedaCliente("");
    setFiltroSaldoCliente("TODOS");
    setFiltroTipoServicio("TODOS");
    setFiltroPrecioPlan("TODOS");
    setFiltroDiaCorte("TODOS");
    setSoloConTelefono(false);
    setLugaresSeleccionados([]);
    setFiltroOpcionesLugar("");
  };

  const hayFiltroActivo =
    busquedaCliente.trim() !== "" ||
    filtroSaldoCliente !== "TODOS" ||
    filtroTipoServicio !== "TODOS" ||
    filtroPrecioPlan !== "TODOS" ||
    filtroDiaCorte !== "TODOS" ||
    soloConTelefono ||
    lugaresSeleccionados.length > 0;

  const clientesCoincidentes = useMemo(() => {
    const terminos = busquedaCliente
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const tieneLugares = lugaresSeleccionados.length > 0;

    return clientesLista.filter((c) => {
      const saldo = Number(c.saldo_pendiente || 0);
      const srvTexto = obtenerNombresServiciosCliente(c).toLowerCase();
      const sinServicio =
        srvTexto === "sin servicio registrado" &&
        (!Array.isArray(c.servicios) || c.servicios.length === 0);

      if (filtroSaldoCliente === "CON_ADEUDO" && saldo <= 0) return false;
      if (filtroSaldoCliente === "AL_CORRIENTE" && saldo > 0) return false;
      if (filtroSaldoCliente === "SIN_SERVICIO" && !sinServicio) return false;

      if (filtroTipoServicio !== "TODOS") {
        const tipos = obtenerTiposServicioCliente(c);
        if (!tipos.includes(filtroTipoServicio)) return false;
      }

      if (filtroPrecioPlan !== "TODOS") {
        const precios = obtenerPreciosPlanCliente(c);
        if (!precios.includes(filtroPrecioPlan)) return false;
      }

      if (filtroDiaCorte !== "TODOS") {
        const dias = obtenerDiasCorteCliente(c).map(String);
        if (!dias.includes(filtroDiaCorte)) return false;
      }

      if (soloConTelefono && !obtenerTelefonoOpcional(c)) {
        return false;
      }

      if (tieneLugares) {
        const textoUbi = textoUbicacionCliente(c);
        const coincideAlgunLugar = lugaresSeleccionados.some((clave) => {
          const opcion = opcionesLugarInstalacion.find((op) => op.clave === clave);
          const termino = opcion
            ? opcion.busqueda
            : clave.replace(/^col\.?\s*/i, "").trim();
          return termino && textoUbi.includes(termino);
        });
        if (!coincideAlgunLugar) return false;
      }

      if (terminos.length > 0) {
        const texto = textoBusquedaCliente(c);
        if (!terminos.every((t) => texto.includes(t))) return false;
      }

      return true;
    });
  }, [
    clientesLista,
    busquedaCliente,
    filtroSaldoCliente,
    filtroTipoServicio,
    filtroPrecioPlan,
    filtroDiaCorte,
    soloConTelefono,
    lugaresSeleccionados,
    opcionesLugarInstalacion,
  ]);

  const totalPaginasClientes = Math.max(
    1,
    Math.ceil(clientesCoincidentes.length / CLIENTES_POR_PAGINA)
  );

  const clientesVisibles = useMemo(() => {
    const inicio = (paginaClientes - 1) * CLIENTES_POR_PAGINA;
    return clientesCoincidentes.slice(inicio, inicio + CLIENTES_POR_PAGINA);
  }, [clientesCoincidentes, paginaClientes]);

  const cargosExigibles = useMemo(() => {
    if (!estadoCuenta?.cargos) return [];
    return estadoCuenta.cargos.filter((c) =>
      ["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado)
    );
  }, [estadoCuenta]);

  const cargosFiltrados = useMemo(() => {
    if (!estadoCuenta?.cargos) return [];
    const terminos = busquedaCargo
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return estadoCuenta.cargos.filter((c) => {
      if (filtroEstadoCargo === "EXIGIBLES") {
        if (!["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado)) return false;
      } else if (filtroEstadoCargo !== "TODOS") {
        if (c.estado !== filtroEstadoCargo) return false;
      }

      if (terminos.length === 0) return true;

      const haystack = [
        c.id,
        c.folio,
        `cargo-${c.id}`,
        c.concepto_nombre,
        c.concepto_categoria,
        c.periodo,
        c.estado,
        c.fecha_emision,
        formatoFechaLegible(c.fecha_emision),
        c.fecha_vencimiento,
        formatoFechaLegible(c.fecha_vencimiento),
        ...variantesMonto(c.subtotal),
        ...variantesMonto(c.total),
        ...variantesMonto(c.saldo_pendiente),
      ]
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => haystack.includes(t));
    });
  }, [estadoCuenta, filtroEstadoCargo, busquedaCargo]);

  const pagosFiltrados = useMemo(() => {
    const terminos = busquedaPago
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return historialPagos.filter((p) => {
      if (filtroEstadoPago !== "TODOS" && p.estado !== filtroEstadoPago) {
        return false;
      }
      if (terminos.length === 0) return true;

      const haystack = [
        p.id,
        p.folio,
        p.cliente_nombre,
        p.codigo_cliente,
        p.cajero_nombre,
        p.estado,
        p.fecha_pago,
        formatoFechaLegible(p.fecha_pago),
        p.referencia_general,
        p.observaciones,
        ...variantesMonto(p.total),
      ]
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => haystack.includes(t));
    });
  }, [historialPagos, busquedaPago, filtroEstadoPago]);

  const promesasFiltradas = useMemo(() => {
    const terminos = busquedaPromesa
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return listaPromesas.filter((p) => {
      if (filtroEstadoPromesa !== "TODOS" && p.estado !== filtroEstadoPromesa) {
        return false;
      }
      if (terminos.length === 0) return true;

      const haystack = [
        p.id,
        `#${p.id}`,
        p.servicio_id,
        `servicio ${p.servicio_id}`,
        `servicio #${p.servicio_id}`,
        p.cargo_id,
        p.estado,
        p.fecha_corte_original,
        formatoFechaLegible(p.fecha_corte_original),
        p.fecha_limite,
        formatoFechaLegible(p.fecha_limite),
        p.motivo,
        p.motivo_rechazo,
        p.motivo_cancelacion,
        ...variantesMonto(p.monto_comprometido),
      ]
        .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => haystack.includes(t));
    });
  }, [listaPromesas, busquedaPromesa, filtroEstadoPromesa]);

  // =========================================================
  // CARGOS EXTRAS Y MENSUALIDADES
  // =========================================================
  const serviciosCliente = estadoCuenta?.servicios || [];
  const tieneMultiplesServicios = serviciosCliente.length >= 2;

  const abrirModalCargoExtra = () => {
    const conceptoExtra =
      contexto.conceptos_cobro?.find(
        (c) => !String(c.codigo || "").toUpperCase().includes("MENSUAL")
      ) || contexto.conceptos_cobro?.[0];
    const servicioPorDefecto =
      serviciosCliente.length === 1 ? String(serviciosCliente[0].id) : "";

    setErrorModalCargo("");
    setFormCargo({
      servicio_id: servicioPorDefecto,
      concepto_cobro_id: conceptoExtra ? String(conceptoExtra.id) : "",
      periodo: periodoActualISO(),
      fecha_vencimiento: fechaHoyMasDias(5),
      subtotal: "",
      descuento: "0",
      impuestos: "0",
    });
    setModalCargoAbierto(true);
  };

  const guardarCargoExtra = async (e) => {
    e.preventDefault();
    if (!clienteSeleccionado) return;
    setGuardandoCargo(true);
    setErrorModalCargo("");

    try {
      const res = await fetchApi("/finanzas/cargos", {
        method: "POST",
        body: JSON.stringify({
          cliente_id: clienteSeleccionado.id,
          servicio_id: formCargo.servicio_id ? Number(formCargo.servicio_id) : null,
          concepto_cobro_id: Number(formCargo.concepto_cobro_id),
          periodo: formCargo.periodo.trim() || null,
          fecha_vencimiento: formCargo.fecha_vencimiento,
          subtotal: Number(formCargo.subtotal),
          descuento: Number(formCargo.descuento || 0),
          impuestos: Number(formCargo.impuestos || 0),
        }),
      });

      setModalCargoAbierto(false);
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarContextoYClientes();
    } catch (err) {
      setErrorModalCargo(err.message);
    } finally {
      setGuardandoCargo(false);
    }
  };

  const confirmarCancelarCargoExtra = async (e) => {
    e.preventDefault();
    if (!cargoACancelar) return;
    setCancelandoCargo(true);
    setErrorModalCancelacion("");

    try {
      const res = await fetchApi(
        `/finanzas/cargos/${cargoACancelar.id}/cancelar`,
        {
          method: "PATCH",
          body: JSON.stringify({ motivo: motivoCancelacionCargo }),
        }
      );
      setCargoACancelar(null);
      setMotivoCancelacionCargo("");
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      if (clienteSeleccionado) {
        await cargarEstadoCuenta(clienteSeleccionado.id);
      }
      await cargarContextoYClientes();
    } catch (err) {
      setErrorModalCancelacion(err.message);
    } finally {
      setCancelandoCargo(false);
    }
  };

  const ejecutarGenerarMensualidades = async (e) => {
    e.preventDefault();
    setGenerandoMensualidades(true);
    setErrorModalMensualidades("");

    try {
      const res = await fetchApi("/finanzas/cargos/generar-mensualidades", {
        method: "POST",
        body: JSON.stringify({ periodo: periodoMensualidad }),
      });

      setModalMensualidadesAbierto(false);
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      if (clienteSeleccionado) {
        await cargarEstadoCuenta(clienteSeleccionado.id);
      }
      await cargarContextoYClientes();
    } catch (err) {
      setErrorModalMensualidades(err.message);
    } finally {
      setGenerandoMensualidades(false);
    }
  };

  // =========================================================
  // COBRO
  // =========================================================
  const reiniciarFormularioCobro = () => {
    const seleccionInicial = {};
    let suma = 0;
    for (const c of cargosExigibles) {
      seleccionInicial[c.id] = Number(c.saldo_pendiente);
      suma += Number(c.saldo_pendiente);
    }
    const metodoDefault = contexto.metodos_pago[0]?.id || "";
    setCargosSeleccionados(seleccionInicial);
    setDetallesPago([
      {
        metodo_pago_id: String(metodoDefault),
        monto: suma > 0 ? suma.toFixed(2) : "",
        referencia: "",
      },
    ]);
    setObservacionesPago("");
    setErrorModalCobro("");
  };

  const abrirModalCobro = () => {
    reiniciarFormularioCobro();
    setModalCobroAbierto(true);
  };

  const totalSeleccionadoCobro = useMemo(() => {
    return Object.values(cargosSeleccionados).reduce(
      (acc, val) => acc + Number(val || 0),
      0
    );
  }, [cargosSeleccionados]);

  const totalMetodosCobro = useMemo(() => {
    return detallesPago.reduce((acc, d) => acc + Number(d.monto || 0), 0);
  }, [detallesPago]);

  const diferenciaCobro = useMemo(() => {
    return totalMetodosCobro - totalSeleccionadoCobro;
  }, [totalMetodosCobro, totalSeleccionadoCobro]);

  const toggleCargoCobro = (cargo) => {
    setErrorModalCobro("");
    setCargosSeleccionados((prev) => {
      const copia = { ...prev };
      if (copia[cargo.id] !== undefined) {
        delete copia[cargo.id];
      } else {
        copia[cargo.id] = Number(cargo.saldo_pendiente);
      }
      return copia;
    });
  };

  const actualizarMontoCargoCobro = (cargo, nuevoMonto) => {
    setErrorModalCobro("");
    if (nuevoMonto === "") {
      setCargosSeleccionados((prev) => ({ ...prev, [cargo.id]: "" }));
      return;
    }
    const val = Math.min(
      Math.max(0, Number(nuevoMonto || 0)),
      Number(cargo.saldo_pendiente)
    );
    setCargosSeleccionados((prev) => ({ ...prev, [cargo.id]: val }));
  };

  const igualarMontoAlSeleccionado = () => {
    setErrorModalCobro("");
    if (detallesPago.length === 0) return;
    const sumaOtros = detallesPago
      .slice(1)
      .reduce((acc, d) => acc + Number(d.monto || 0), 0);
    const restante = Math.max(0, totalSeleccionadoCobro - sumaOtros);
    setDetallesPago((prev) =>
      prev.map((item, idx) =>
        idx === 0 ? { ...item, monto: restante.toFixed(2) } : item
      )
    );
  };

  const agregarFilaMetodo = () => {
    setErrorModalCobro("");
    const metodoDefault = contexto.metodos_pago[0]?.id || "";
    const faltante = Math.max(0, totalSeleccionadoCobro - totalMetodosCobro);
    setDetallesPago((prev) => [
      ...prev,
      {
        metodo_pago_id: String(metodoDefault),
        monto: faltante > 0 ? faltante.toFixed(2) : "",
        referencia: "",
      },
    ]);
  };

  const actualizarDetalleMetodo = (idx, campo, valor) => {
    setErrorModalCobro("");
    setDetallesPago((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [campo]: valor } : item))
    );
  };

  const confirmarPago = async (e) => {
    e.preventDefault();
    if (!clienteSeleccionado) return;
    setErrorModalCobro("");

    const aplicaciones = Object.entries(cargosSeleccionados)
      .filter(([, monto]) => Number(monto) > 0)
      .map(([cargoId, monto]) => ({
        cargo_id: Number(cargoId),
        monto_aplicado: Number(monto),
      }));

    if (aplicaciones.length === 0) {
      setErrorModalCobro(
        "Selecciona al menos un cargo con monto mayor a $0.00."
      );
      return;
    }

    if (Math.abs(totalMetodosCobro - totalSeleccionadoCobro) > 0.009) {
      setErrorModalCobro(
        `El monto recibido (${formatoMoneda(
          totalMetodosCobro
        )}) no coincide con el total aplicado a cargos (${formatoMoneda(
          totalSeleccionadoCobro
        )}). Ajusta el monto o pulsa "Igualar monto".`
      );
      return;
    }

    setProcesandoPago(true);

    try {
      const payload = {
        cliente_id: clienteSeleccionado.id,
        detalles: detallesPago.map((d) => ({
          metodo_pago_id: Number(d.metodo_pago_id),
          monto: Number(d.monto),
          referencia: d.referencia?.trim() || null,
        })),
        aplicaciones,
        observaciones: observacionesPago.trim() || null,
      };

      const res = await fetchApi("/finanzas/pagos", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setModalCobroAbierto(false);
      setReciboEmitido(res.recibo);
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarContextoYClientes();
    } catch (err) {
      setErrorModalCobro(err.message);
    } finally {
      setProcesandoPago(false);
    }
  };

  const ejecutarReverso = async (e) => {
    e.preventDefault();
    if (!pagoAReversar) return;
    setErrorModalReverso("");
    try {
      const res = await fetchApi(`/finanzas/pagos/${pagoAReversar.id}/reversar`, {
        method: "POST",
        body: JSON.stringify({ motivo: motivoReverso }),
      });
      setPagoAReversar(null);
      setMotivoReverso("");
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      await cargarHistorialPagos();
      if (clienteSeleccionado) {
        await cargarEstadoCuenta(clienteSeleccionado.id);
      }
      await cargarContextoYClientes();
    } catch (err) {
      setErrorModalReverso(err.message);
    }
  };

  // =========================================================
  // PROMESAS DE PAGO CON ABONO PARCIAL POR PORCENTAJE
  // =========================================================
  const baseCalculoPromesa = useMemo(() => {
    if (formPromesa.cargo_id) {
      const cargoObj = cargosExigibles.find(
        (c) => String(c.id) === String(formPromesa.cargo_id)
      );
      if (cargoObj) return Number(cargoObj.saldo_pendiente || 0);
    }
    return Number(estadoCuenta?.resumen?.saldo_total_exigible || 0);
  }, [formPromesa.cargo_id, cargosExigibles, estadoCuenta]);

  const abrirModalPromesa = () => {
    const primerServicio = serviciosCliente[0]?.id || "";
    const primerCargo = cargosExigibles[0]?.id || "";
    const montoBase = primerCargo
      ? Number(cargosExigibles[0]?.saldo_pendiente || 0)
      : Number(estadoCuenta?.resumen?.saldo_total_exigible || 0);

    setErrorModalPromesa("");
    setPorcentajeAbonoPromesa(null);
    setFormPromesa({
      servicio_id: String(primerServicio),
      cargo_id: primerCargo ? String(primerCargo) : "",
      fecha_limite: fechaHoyMasDias(15),
      monto_comprometido: montoBase > 0 ? montoBase.toFixed(2) : "",
      abono_inicial: "0.00",
      motivo: "",
    });
    setModalPromesaAbierto(true);
  };

  const aplicarPorcentajePromesa = (pct) => {
    setPorcentajeAbonoPromesa(pct);
    const abono = Math.round(baseCalculoPromesa * (pct / 100) * 100) / 100;
    const restante = Math.max(
      0,
      Math.round((baseCalculoPromesa - abono) * 100) / 100
    );
    setFormPromesa((prev) => ({
      ...prev,
      abono_inicial: abono.toFixed(2),
      monto_comprometido:
        pct === 0 ? baseCalculoPromesa.toFixed(2) : restante.toFixed(2),
    }));
  };

  const registrarPromesa = async (e) => {
    e.preventDefault();
    setErrorModalPromesa("");
    try {
      const abonoNum = Number(formPromesa.abono_inicial || 0);
      const montoComprometidoNum = formPromesa.monto_comprometido
        ? Number(formPromesa.monto_comprometido)
        : null;

      const etiquetaAbono =
        porcentajeAbonoPromesa !== null
          ? `Abono pactado ${porcentajeAbonoPromesa}% (${formatoMoneda(abonoNum)})`
          : abonoNum > 0
          ? `Abono inicial ${formatoMoneda(abonoNum)}`
          : "Sin abono inicial (0% hoy)";

      const motivoFinal = [formPromesa.motivo?.trim(), etiquetaAbono]
        .filter(Boolean)
        .join(" • ");

      const res = await fetchApi("/promesas-pago", {
        method: "POST",
        body: JSON.stringify({
          servicio_id: Number(formPromesa.servicio_id),
          cargo_id: formPromesa.cargo_id ? Number(formPromesa.cargo_id) : null,
          fecha_limite: formPromesa.fecha_limite,
          monto_comprometido: montoComprometidoNum,
          motivo: motivoFinal,
        }),
      });
      setModalPromesaAbierto(false);
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
      if (tabActiva === "promesas") await cargarPromesas();
    } catch (err) {
      setErrorModalPromesa(err.message);
    }
  };

  const accionPromesa = async (id, accion) => {
    try {
      let body = {};
      if (accion === "rechazar") {
        const motivo = window.prompt("Motivo del rechazo de la promesa:");
        if (!motivo) return;
        body = { motivo_rechazo: motivo };
      } else if (accion === "cancelar") {
        const motivo = window.prompt("Motivo de cancelación de la promesa:");
        if (!motivo) return;
        body = { motivo_cancelacion: motivo };
      }

      const res = await fetchApi(`/promesas-pago/${id}/${accion}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setMensajeGlobal({ tipo: "success", texto: res.mensaje });
      await cargarPromesas();
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    }
  };

  const totalPrevioCargo = useMemo(() => {
    const sub = Number(formCargo.subtotal || 0);
    const desc = Number(formCargo.descuento || 0);
    const imp = Number(formCargo.impuestos || 0);
    return Math.max(0, sub - desc + imp);
  }, [formCargo]);

  const clienteVerificado = useMemo(() => {
    if (!estadoCuenta && !clienteSeleccionado) return null;
    return {
      ...(clienteSeleccionado || {}),
      ...(estadoCuenta?.cliente || {}),
    };
  }, [estadoCuenta, clienteSeleccionado]);

  const telefonoVerificado = useMemo(
    () => obtenerTelefonoOpcional(clienteVerificado, serviciosCliente),
    [clienteVerificado, serviciosCliente]
  );

  const coloniaVerificada = useMemo(
    () => obtenerColoniaEtiqueta(clienteVerificado, serviciosCliente),
    [clienteVerificado, serviciosCliente]
  );

  const ubicacionVerificada = useMemo(
    () => formatearUbicacionCliente(clienteVerificado, serviciosCliente),
    [clienteVerificado, serviciosCliente]
  );

  const referenciaVerificada = useMemo(() => {
    const { referencias } = extraerCamposUbicacion(
      clienteVerificado,
      serviciosCliente
    );
    return referencias[0] || "";
  }, [clienteVerificado, serviciosCliente]);

  return (
    <div className="finanzas-wrap">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div className="finanzas-tabs">
          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "cobranza" ? "active" : ""}`}
            onClick={() => setTabActiva("cobranza")}
          >
            <i className="fas fa-cash-register" />
            <span>Cobranza y Estado de Cuenta</span>
          </button>

          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "pagos" ? "active" : ""}`}
            onClick={() => setTabActiva("pagos")}
          >
            <i className="fas fa-receipt" />
            <span>Historial de Pagos</span>
          </button>

          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "promesas" ? "active" : ""}`}
            onClick={() => setTabActiva("promesas")}
          >
            <i className="fas fa-handshake" />
            <span>Promesas de Pago</span>
          </button>
        </div>

        {puede("cargos.crear") && (
          <button
            type="button"
            className="saga-btn saga-btn-primary"
            onClick={() => {
              setErrorModalMensualidades("");
              setModalMensualidadesAbierto(true);
            }}
          >
            <i className="fas fa-calendar-check" />
            <span>Generar Mensualidades del Mes</span>
          </button>
        )}
      </div>

      {mensajeGlobal && (
        <div
          className={
            mensajeGlobal.tipo === "error"
              ? "saga-form-error"
              : "saga-form-success"
          }
        >
          {mensajeGlobal.texto}
        </div>
      )}

      {/* =========================================================
          PESTAÑA 1: COBRANZA Y ESTADO DE CUENTA
      ========================================================= */}
      {tabActiva === "cobranza" && (
        <>
          {!estadoCuenta && (
            <div className="saga-card finanzas-buscador-box">
              {/* Buscador principal */}
              <div className="saga-search">
                <i className="fas fa-search saga-text-muted" />
                <input
                  type="text"
                  placeholder="Buscar por nombre, folio, servicio, tarifa, día de corte, calle o teléfono..."
                  value={busquedaCliente}
                  onChange={(e) => setBusquedaCliente(e.target.value)}
                />
                {busquedaCliente && (
                  <button
                    type="button"
                    className="saga-btn-close"
                    style={{
                      width: 26,
                      height: 26,
                      minHeight: 26,
                      fontSize: 16,
                    }}
                    title="Limpiar búsqueda"
                    onClick={() => setBusquedaCliente("")}
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Panel amplio de filtros */}
              <div
                style={{
                  marginTop: 12,
                  border: "1px solid var(--saga-border-light)",
                  borderRadius: 8,
                  padding: 12,
                  background: "var(--saga-bg-subtle, #f8fafc)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <span
                    className="saga-table-primary"
                    style={{ fontSize: 12 }}
                  >
                    <i className="fas fa-sliders-h" /> Filtros de búsqueda
                  </span>
                  {hayFiltroActivo && (
                    <button
                      type="button"
                      className="saga-btn saga-btn-secondary"
                      style={{
                        minHeight: 24,
                        padding: "1px 8px",
                        fontSize: 11,
                      }}
                      onClick={limpiarTodosLosFiltros}
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>

                {/* Fila de selects: Saldo, Tipo de servicio, Precio de plan, Día de corte + Teléfono */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(175px, 1fr))",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <select
                    className="saga-select"
                    style={{ height: 34, fontSize: 12 }}
                    value={filtroSaldoCliente}
                    onChange={(e) => setFiltroSaldoCliente(e.target.value)}
                  >
                    <option value="TODOS">Saldo: Todos</option>
                    <option value="CON_ADEUDO">Saldo: Con adeudo</option>
                    <option value="AL_CORRIENTE">Saldo: Al corriente</option>
                    <option value="SIN_SERVICIO">Sin servicio registrado</option>
                  </select>

                  <select
                    className="saga-select"
                    style={{ height: 34, fontSize: 12 }}
                    value={filtroTipoServicio}
                    onChange={(e) => setFiltroTipoServicio(e.target.value)}
                  >
                    <option value="TODOS">Tipo de servicio: Todos</option>
                    {opcionesTipoServicio.map((t) => (
                      <option key={t.valor} value={t.valor}>
                        {t.label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="saga-select"
                    style={{ height: 34, fontSize: 12 }}
                    value={filtroPrecioPlan}
                    onChange={(e) => setFiltroPrecioPlan(e.target.value)}
                  >
                    <option value="TODOS">Precio de plan: Todos</option>
                    {opcionesPrecioPlan.map((p) => (
                      <option key={p.valor} value={p.valor}>
                        {p.label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="saga-select"
                    style={{ height: 34, fontSize: 12 }}
                    value={filtroDiaCorte}
                    onChange={(e) => setFiltroDiaCorte(e.target.value)}
                  >
                    <option value="TODOS">Día de corte: Todos</option>
                    {opcionesDiaCorte.map((d) => (
                      <option key={d.valor} value={d.valor}>
                        {d.label}
                      </option>
                    ))}
                  </select>

                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      cursor: "pointer",
                      margin: 0,
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: "1px solid var(--saga-border-light)",
                      background: "#fff",
                    }}
                  >
                    <input
                      type="checkbox"
                      className="saga-checkbox"
                      checked={soloConTelefono}
                      onChange={(e) => setSoloConTelefono(e.target.checked)}
                    />
                    <span>Con teléfono capturado</span>
                  </label>
                </div>

                {/* Sub-sección de Colonia / Lugar de instalación */}
                <div
                  style={{
                    borderTop: "1px solid var(--saga-border-light)",
                    paddingTop: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <span
                      className="saga-table-primary"
                      style={{ fontSize: 12 }}
                    >
                      <i className="fas fa-map-marker-alt" /> Colonia / Lugar de
                      instalación ({lugaresSeleccionados.length} seleccionado(s))
                    </span>
                    {lugaresSeleccionados.length > 0 && (
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        style={{
                          minHeight: 22,
                          padding: "1px 8px",
                          fontSize: 11,
                        }}
                        onClick={() => setLugaresSeleccionados([])}
                      >
                        Quitar colonias
                      </button>
                    )}
                  </div>

                  {opcionesLugarInstalacion.length > 5 && (
                    <input
                      type="text"
                      className="saga-input"
                      style={{ height: 30, fontSize: 12, marginBottom: 8 }}
                      placeholder="Filtrar colonias o zonas..."
                      value={filtroOpcionesLugar}
                      onChange={(e) => setFiltroOpcionesLugar(e.target.value)}
                    />
                  )}

                  {opcionesLugarFiltradas.length === 0 ? (
                    <div
                      className="saga-table-secondary"
                      style={{ fontSize: 12 }}
                    >
                      No hay colonias o lugares registrados.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "6px 12px",
                        maxHeight: 112,
                        overflowY: "auto",
                      }}
                    >
                      {opcionesLugarFiltradas.map((op) => {
                        const checked = lugaresSeleccionados.includes(op.clave);
                        return (
                          <label
                            key={op.clave}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              fontSize: 12,
                              cursor: "pointer",
                              margin: 0,
                              padding: "3px 6px",
                              borderRadius: 6,
                              background: checked
                                ? "var(--saga-primary-soft, #dbeafe)"
                                : "transparent",
                            }}
                          >
                            <input
                              type="checkbox"
                              className="saga-checkbox"
                              checked={checked}
                              onChange={() => toggleLugarCheckbox(op.clave)}
                            />
                            <span>{op.valor}</span>
                            <span className="saga-table-secondary">
                              ({op.conteo})
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Listado paginado de hasta 50 clientes por página */}
              <div style={{ marginTop: 14 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                    marginBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <span className="saga-table-secondary">
                    {hayFiltroActivo
                      ? `${clientesCoincidentes.length} cliente(s) encontrado(s)`
                      : `${clientesCoincidentes.length} cliente(s) en total`}{" "}
                    • Máximo {CLIENTES_POR_PAGINA} por página
                  </span>
                  {hayFiltroActivo && (
                    <button
                      type="button"
                      className="saga-btn saga-btn-secondary"
                      style={{ minHeight: 24, padding: "1px 8px", fontSize: 11 }}
                      onClick={limpiarTodosLosFiltros}
                    >
                      Ver todos los clientes
                    </button>
                  )}
                </div>

                {clientesVisibles.length === 0 ? (
                  <div
                    className="saga-table-empty"
                    style={{ padding: "16px 8px" }}
                  >
                    No hay clientes que coincidan con los filtros seleccionados.
                  </div>
                ) : (
                  <div className="finanzas-resultados-dropdown">
                    {clientesVisibles.map((cli) => {
                      const saldoCli = Number(cli.saldo_pendiente || 0);
                      const preciosCli = obtenerPreciosPlanCliente(cli);
                      const costoCli =
                        preciosCli.length > 0
                          ? Number(preciosCli[0])
                          : Number(cli.costo_mensual || 0);
                      const telCli = obtenerTelefonoOpcional(cli);
                      const colCli = obtenerColoniaEtiqueta(cli);
                      const srvCli = obtenerNombresServiciosCliente(cli);
                      const diasCorte = obtenerDiasCorteCliente(cli);

                      return (
                        <button
                          key={cli.id}
                          type="button"
                          className="finanzas-cliente-item"
                          onClick={() => cargarEstadoCuenta(cli.id, cli)}
                        >
                          <div style={{ textAlign: "left" }}>
                            <div className="saga-table-primary">
                              {obtenerNombreCliente(cli)}{" "}
                              <span className="saga-table-secondary">
                                ({cli.folio || `ID #${cli.id}`})
                              </span>
                              {telCli && (
                                <span
                                  className="saga-table-secondary"
                                  style={{ marginLeft: 8 }}
                                >
                                  • <i className="fas fa-phone" /> {telCli}
                                </span>
                              )}
                            </div>
                            <div className="saga-table-secondary">
                              <i className="fas fa-wifi" /> {srvCli}
                              {costoCli > 0
                                ? ` • Plan ${formatoMoneda(costoCli)}`
                                : ""}
                              {diasCorte.length > 0
                                ? ` • Corte día ${diasCorte.join(", ")}`
                                : ""}
                            </div>
                            {(colCli ||
                              formatearUbicacionCliente(cli) !==
                                "Sin ubicación") && (
                              <div className="saga-table-secondary">
                                <i className="fas fa-map-marker-alt" />{" "}
                                {colCli ? `${colCli} • ` : ""}
                                {formatearUbicacionCliente(cli)}
                              </div>
                            )}
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              flexShrink: 0,
                            }}
                          >
                            {saldoCli > 0 && (
                              <span className="saga-badge saga-badge-danger">
                                Debe {formatoMoneda(saldoCli)}
                              </span>
                            )}
                            <span className="saga-badge saga-badge-info">
                              Ver cuenta
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {totalPaginasClientes > 1 && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: 12,
                      fontSize: 12,
                    }}
                  >
                    <button
                      type="button"
                      className="saga-btn saga-btn-secondary"
                      style={{ minHeight: 28, padding: "2px 10px" }}
                      disabled={paginaClientes <= 1}
                      onClick={() =>
                        setPaginaClientes((p) => Math.max(1, p - 1))
                      }
                    >
                      Anterior
                    </button>
                    <span className="saga-table-secondary">
                      Página {paginaClientes} de {totalPaginasClientes} (
                      {clientesCoincidentes.length} registro(s))
                    </span>
                    <button
                      type="button"
                      className="saga-btn saga-btn-secondary"
                      style={{ minHeight: 28, padding: "2px 10px" }}
                      disabled={paginaClientes >= totalPaginasClientes}
                      onClick={() =>
                        setPaginaClientes((p) =>
                          Math.min(totalPaginasClientes, p + 1)
                        )
                      }
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {cargando && (
            <div className="saga-card saga-table-loading">
              Cargando estado de cuenta...
            </div>
          )}

          {!cargando && estadoCuenta && (
            <>
              <div className="finanzas-kpi-grid">
                <div
                  className="saga-card finanzas-kpi"
                  style={{ borderLeft: "4px solid var(--saga-primary, #2563eb)" }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span className="finanzas-kpi-label">CLIENTE</span>
                    <button
                      type="button"
                      className="saga-btn saga-btn-secondary"
                      style={{ minHeight: 24, padding: "1px 8px", fontSize: 11 }}
                      onClick={() => {
                        setEstadoCuenta(null);
                        setClienteSeleccionado(null);
                      }}
                    >
                      Cambiar
                    </button>
                  </div>
                  <span className="finanzas-kpi-value" style={{ fontSize: 17 }}>
                    {obtenerNombreCliente(clienteVerificado)}
                  </span>
                  <span className="saga-table-secondary">
                    {clienteVerificado?.codigo_cliente ||
                      clienteVerificado?.folio ||
                      `ID #${clienteVerificado?.id}`}{" "}
                    • {clienteVerificado?.estado || "ACTIVO"}
                    {telefonoVerificado ? ` • Tel: ${telefonoVerificado}` : ""}
                  </span>
                </div>

                <div
                  className="saga-card finanzas-kpi"
                  style={{
                    borderLeft: `4px solid ${
                      estadoCuenta.resumen.saldo_total_exigible > 0
                        ? "#dc2626"
                        : "#16a34a"
                    }`,
                  }}
                >
                  <span className="finanzas-kpi-label">SALDO EXIGIBLE TOTAL</span>
                  <span
                    className={`finanzas-kpi-value ${
                      estadoCuenta.resumen.saldo_total_exigible > 0
                        ? "saga-text-danger"
                        : "saga-text-success"
                    }`}
                  >
                    {formatoMoneda(estadoCuenta.resumen.saldo_total_exigible)}
                  </span>
                  <span className="saga-table-secondary">
                    {estadoCuenta.resumen.cargos_pendientes} cargo(s) por cubrir
                  </span>
                </div>

                <div
                  className="saga-card finanzas-kpi"
                  style={{ borderLeft: "4px solid #0ea5e9" }}
                >
                  <span className="finanzas-kpi-label">SERVICIOS INSTALADOS</span>
                  <span className="finanzas-kpi-value">
                    {serviciosCliente.length}
                  </span>
                  <span className="saga-table-secondary">
                    {obtenerNombresServiciosCliente(
                      clienteVerificado,
                      serviciosCliente
                    )}
                  </span>
                </div>

                <div
                  className="saga-card finanzas-kpi"
                  style={{ borderLeft: "4px solid #8b5cf6" }}
                >
                  <span className="finanzas-kpi-label">PROMESAS ACTIVAS</span>
                  <span className="finanzas-kpi-value">
                    {estadoCuenta.resumen.promesas_activas}
                  </span>
                  <span className="saga-table-secondary">
                    Acuerdos de prórroga y abono
                  </span>
                </div>
              </div>

              {/* Verificación de identidad antes de cobrar */}
              {clienteVerificado && (
                <div className="saga-card" style={{ padding: 18 }}>
                  <div className="finanzas-seccion-header">
                    <div>
                      <h3 className="finanzas-seccion-titulo">
                        Verificación del Cliente antes de Cobrar
                      </h3>
                      <div
                        className="saga-table-secondary"
                        style={{ marginTop: 4 }}
                      >
                        Confirma nombre, servicio, colonia/ubicación y folio para
                        diferenciar clientes con nombres similares.
                      </div>
                    </div>
                    <span className="saga-badge saga-badge-info">
                      {clienteVerificado.estado || "ACTIVO"}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: 12,
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid var(--saga-border-light)",
                      background: "var(--saga-bg-subtle, #f8fafc)",
                    }}
                  >
                    <div>
                      <div className="finanzas-kpi-label">NOMBRE Y FOLIO</div>
                      <div
                        className="saga-table-primary"
                        style={{ fontSize: 14, marginTop: 2 }}
                      >
                        {obtenerNombreCliente(clienteVerificado)}
                      </div>
                      <div
                        className="saga-table-secondary"
                        style={{ marginTop: 2 }}
                      >
                        {clienteVerificado.codigo_cliente ||
                          clienteVerificado.folio ||
                          `ID #${clienteVerificado.id}`}
                      </div>
                    </div>

                    <div>
                      <div className="finanzas-kpi-label">SERVICIO / PLAN</div>
                      <div
                        className="saga-table-primary"
                        style={{ fontSize: 13, marginTop: 2 }}
                      >
                        <i className="fas fa-wifi" />{" "}
                        {obtenerNombresServiciosCliente(
                          clienteVerificado,
                          serviciosCliente
                        )}
                      </div>
                      {telefonoVerificado && (
                        <div
                          className="saga-table-secondary"
                          style={{ marginTop: 2 }}
                        >
                          <i className="fas fa-phone" /> Tel: {telefonoVerificado}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="finanzas-kpi-label">
                        COLONIA / PROCEDENCIA
                      </div>
                      <div
                        className="saga-table-primary"
                        style={{ fontSize: 13, marginTop: 2 }}
                      >
                        <i className="fas fa-map-marker-alt" />{" "}
                        {coloniaVerificada || ubicacionVerificada}
                      </div>
                      {ubicacionVerificada !== "Sin ubicación" && (
                        <div
                          className="saga-table-secondary"
                          style={{ marginTop: 2 }}
                        >
                          {ubicacionVerificada}
                        </div>
                      )}
                    </div>

                    {referenciaVerificada && (
                      <div>
                        <div className="finanzas-kpi-label">REFERENCIA</div>
                        <div
                          className="saga-table-secondary"
                          style={{ fontSize: 13, marginTop: 2 }}
                        >
                          {referenciaVerificada}
                        </div>
                      </div>
                    )}
                  </div>

                  {serviciosCliente.length > 0 && (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(260px, 1fr))",
                        gap: 12,
                        marginTop: 12,
                      }}
                    >
                      {serviciosCliente.map((srv) => {
                        const ubicacionSrv = formatearUbicacionServicio(srv);
                        const colSrv = obtenerColoniaEtiqueta(
                          clienteVerificado,
                          [srv]
                        );
                        const telSrv = obtenerTelefonoOpcional(
                          clienteVerificado,
                          [srv]
                        );
                        const nombreSrv =
                          srv.plan_nombre ||
                          srv.nombre_plan ||
                          srv.servicio_nombre ||
                          srv.nombre ||
                          `Servicio #${srv.id}`;

                        return (
                          <div
                            key={srv.id}
                            style={{
                              padding: 12,
                              borderRadius: 8,
                              border: "1px solid var(--saga-border-light)",
                              background: "#fff",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <strong className="saga-table-primary">
                                {nombreSrv}
                              </strong>
                              <span
                                className={`saga-badge ${
                                  srv.estado_codigo === "ACTIVO"
                                    ? "saga-badge-success"
                                    : "saga-badge-warning"
                                }`}
                              >
                                {srv.estado_nombre ||
                                  srv.estado_codigo ||
                                  "ACTIVO"}
                              </span>
                            </div>
                            <div
                              className="saga-table-secondary"
                              style={{ marginTop: 4 }}
                            >
                              Folio:{" "}
                              {srv.codigo_servicio ||
                                srv.folio ||
                                `SER-${srv.id}`}
                              {srv.dia_corte ? ` • Corte día ${srv.dia_corte}` : ""}
                              {srv.precio_mensual || srv.costo_mensual
                                ? ` • ${formatoMoneda(
                                    srv.precio_mensual || srv.costo_mensual
                                  )}`
                                : ""}
                            </div>
                            {(colSrv || ubicacionSrv) && (
                              <div
                                className="saga-table-secondary"
                                style={{ marginTop: 4 }}
                              >
                                <i className="fas fa-map-marker-alt" />{" "}
                                {colSrv ? `${colSrv} • ` : ""}
                                {ubicacionSrv}
                              </div>
                            )}
                            {telSrv && (
                              <div
                                className="saga-table-secondary"
                                style={{ marginTop: 2 }}
                              >
                                <i className="fas fa-phone" /> Tel: {telSrv}
                              </div>
                            )}
                            {srv.referencia && (
                              <div
                                className="saga-table-secondary"
                                style={{ marginTop: 2 }}
                              >
                                Ref: {srv.referencia}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="saga-card" style={{ padding: 18 }}>
                <div className="finanzas-seccion-header">
                  <h3 className="finanzas-seccion-titulo">
                    Cargos y Mensualidades del Cliente
                  </h3>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {puede("cargos.crear") && (
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        onClick={abrirModalCargoExtra}
                        title="Agregar cargo extra (reconexión, visita, material, equipo)"
                      >
                        <i className="fas fa-plus" />
                        <span>+ Cargo Extra</span>
                      </button>
                    )}

                    {puede("promesas.crear") && serviciosCliente.length > 0 && (
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        onClick={abrirModalPromesa}
                      >
                        <i className="fas fa-handshake" />
                        <span>Promesa / Abono Parcial</span>
                      </button>
                    )}

                    {puede("pagos.registrar") && cargosExigibles.length > 0 && (
                      <button
                        type="button"
                        className="saga-btn saga-btn-success"
                        onClick={abrirModalCobro}
                      >
                        <i className="fas fa-dollar-sign" />
                        <span>Registrar Cobro</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="saga-form-row" style={{ marginTop: 12 }}>
                  <div className="saga-search">
                    <i className="fas fa-filter saga-text-muted" />
                    <input
                      type="text"
                      placeholder="Filtrar cargos por folio, concepto, periodo, monto, fecha o estado..."
                      value={busquedaCargo}
                      onChange={(e) => setBusquedaCargo(e.target.value)}
                    />
                  </div>
                  <select
                    className="saga-select"
                    value={filtroEstadoCargo}
                    onChange={(e) => setFiltroEstadoCargo(e.target.value)}
                  >
                    <option value="EXIGIBLES">
                      Por cobrar (Pendiente / Vencido / Parcial)
                    </option>
                    <option value="TODOS">Todos los cargos</option>
                    <option value="PENDIENTE">Solo Pendientes</option>
                    <option value="VENCIDO">Solo Vencidos</option>
                    <option value="PARCIAL">Solo Parciales</option>
                    <option value="PAGADO">Solo Pagados</option>
                    <option value="CANCELADO">Solo Cancelados</option>
                  </select>
                </div>
              </div>

              <div className="saga-table-container">
                <table className="saga-table">
                  <thead>
                    <tr>
                      <th>Folio</th>
                      <th>Concepto</th>
                      <th>Periodo</th>
                      <th>Vencimiento</th>
                      <th className="saga-table-right">Total</th>
                      <th className="saga-table-right">Saldo Pendiente</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cargosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="saga-table-empty">
                          No hay cargos que coincidan con el filtro seleccionado.
                        </td>
                      </tr>
                    ) : (
                      cargosFiltrados.map((cargo) => (
                        <tr key={cargo.id}>
                          <td className="saga-table-primary">
                            {cargo.folio || `CARGO-${cargo.id}`}
                          </td>
                          <td>{cargo.concepto_nombre}</td>
                          <td>{cargo.periodo || "—"}</td>
                          <td>{formatoFechaLegible(cargo.fecha_vencimiento)}</td>
                          <td className="saga-table-right">
                            {formatoMoneda(cargo.total)}
                          </td>
                          <td className="saga-table-right saga-table-primary">
                            {formatoMoneda(cargo.saldo_pendiente)}
                          </td>
                          <td>
                            <span
                              className={`saga-badge ${badgeEstadoCargo(
                                cargo.estado
                              )}`}
                            >
                              {cargo.estado}
                            </span>
                          </td>
                          <td>
                            <div className="saga-table-actions">
                              {puede("cargos.cancelar") &&
                                cargo.estado === "PENDIENTE" &&
                                Number(cargo.saldo_pendiente) ===
                                  Number(cargo.total) && (
                                  <button
                                    type="button"
                                    className="saga-btn-action saga-btn-revoke"
                                    title="Retirar / Cancelar cargo"
                                    onClick={() => {
                                      setCargoACancelar(cargo);
                                      setMotivoCancelacionCargo("");
                                      setErrorModalCancelacion("");
                                    }}
                                  >
                                    <i className="fas fa-ban" />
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
            </>
          )}
        </>
      )}

      {/* =========================================================
          PESTAÑA 2: HISTORIAL DE PAGOS
      ========================================================= */}
      {tabActiva === "pagos" && (
        <>
          <div className="saga-card" style={{ padding: 16 }}>
            <div className="saga-form-row">
              <div className="saga-search">
                <i className="fas fa-search saga-text-muted" />
                <input
                  type="text"
                  placeholder="Buscar por folio, cliente, cajero, monto, fecha o referencia..."
                  value={busquedaPago}
                  onChange={(e) => setBusquedaPago(e.target.value)}
                />
              </div>
              <select
                className="saga-select"
                value={filtroEstadoPago}
                onChange={(e) => setFiltroEstadoPago(e.target.value)}
              >
                <option value="TODOS">Todos los estados</option>
                <option value="CONFIRMADO">Confirmados</option>
                <option value="REVERSADO">Reversados</option>
              </select>
            </div>
          </div>

          <div className="saga-table-container">
            <table className="saga-table">
              <thead>
                <tr>
                  <th>Folio Recibo</th>
                  <th>Cliente</th>
                  <th>Fecha de Pago</th>
                  <th>Cajero</th>
                  <th className="saga-table-right">Total</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pagosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="saga-table-empty">
                      No hay pagos que coincidan con la búsqueda.
                    </td>
                  </tr>
                ) : (
                  pagosFiltrados.map((pago) => (
                    <tr key={pago.id}>
                      <td className="saga-table-primary">{pago.folio}</td>
                      <td>
                        <div className="saga-table-primary">
                          {pago.cliente_nombre || "Cliente"}
                        </div>
                        <div className="saga-table-secondary">
                          {pago.codigo_cliente}
                        </div>
                      </td>
                      <td>{pago.fecha_pago}</td>
                      <td>{pago.cajero_nombre || "Sistema"}</td>
                      <td className="saga-table-right saga-table-primary">
                        {formatoMoneda(pago.total, pago.moneda)}
                      </td>
                      <td>
                        <span
                          className={`saga-badge ${
                            pago.estado === "CONFIRMADO"
                              ? "saga-badge-success"
                              : "saga-badge-danger"
                          }`}
                        >
                          {pago.estado}
                        </span>
                      </td>
                      <td>
                        <div className="saga-table-actions">
                          {puede("pagos.reversar") &&
                            pago.estado === "CONFIRMADO" && (
                              <button
                                type="button"
                                className="saga-btn-action saga-btn-revoke"
                                title="Reversar pago erróneo"
                                onClick={() => {
                                  setPagoAReversar(pago);
                                  setMotivoReverso("");
                                  setErrorModalReverso("");
                                }}
                              >
                                <i className="fas fa-undo" />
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
        </>
      )}

      {/* =========================================================
          PESTAÑA 3: PROMESAS DE PAGO
      ========================================================= */}
      {tabActiva === "promesas" && (
        <>
          <div className="saga-card" style={{ padding: 16 }}>
            <div className="saga-form-row">
              <div className="saga-search">
                <i className="fas fa-search saga-text-muted" />
                <input
                  type="text"
                  placeholder="Buscar por #ID, servicio, fecha, monto, estado o motivo..."
                  value={busquedaPromesa}
                  onChange={(e) => setBusquedaPromesa(e.target.value)}
                />
              </div>
              <select
                className="saga-select"
                value={filtroEstadoPromesa}
                onChange={(e) => setFiltroEstadoPromesa(e.target.value)}
              >
                <option value="TODOS">Todos los estados</option>
                <option value="PENDIENTE">Pendientes de autorización</option>
                <option value="VIGENTE">Vigentes</option>
                <option value="CUMPLIDA">Cumplidas</option>
                <option value="VENCIDA">Vencidas</option>
                <option value="RECHAZADA">Rechazadas</option>
                <option value="CANCELADA">Canceladas</option>
              </select>
            </div>
          </div>

          <div className="saga-table-container">
            <table className="saga-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Servicio ID</th>
                  <th>Corte Original</th>
                  <th>Fecha Límite</th>
                  <th className="saga-table-right">Monto</th>
                  <th>Motivo / Abono</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {promesasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="saga-table-empty">
                      No hay promesas de pago que coincidan con el filtro.
                    </td>
                  </tr>
                ) : (
                  promesasFiltradas.map((p) => (
                    <tr key={p.id}>
                      <td className="saga-table-primary">#{p.id}</td>
                      <td>Servicio #{p.servicio_id}</td>
                      <td>{formatoFechaLegible(p.fecha_corte_original)}</td>
                      <td className="saga-table-primary">
                        {formatoFechaLegible(p.fecha_limite)}
                      </td>
                      <td className="saga-table-right">
                        {p.monto_comprometido
                          ? formatoMoneda(p.monto_comprometido)
                          : "—"}
                      </td>
                      <td>{p.motivo || "—"}</td>
                      <td>
                        <span
                          className={`saga-badge ${badgeEstadoPromesa(p.estado)}`}
                        >
                          {p.estado}
                        </span>
                      </td>
                      <td>
                        <div className="saga-table-actions">
                          {p.estado === "PENDIENTE" &&
                            puede("promesas.autorizar") && (
                              <>
                                <button
                                  type="button"
                                  className="saga-btn saga-btn-success"
                                  style={{ minHeight: 32, padding: "4px 10px" }}
                                  onClick={() => accionPromesa(p.id, "autorizar")}
                                >
                                  Autorizar
                                </button>
                                <button
                                  type="button"
                                  className="saga-btn saga-btn-danger"
                                  style={{ minHeight: 32, padding: "4px 10px" }}
                                  onClick={() => accionPromesa(p.id, "rechazar")}
                                >
                                  Rechazar
                                </button>
                              </>
                            )}
                          {p.estado === "VIGENTE" &&
                            puede("promesas.cancelar") && (
                              <button
                                type="button"
                                className="saga-btn saga-btn-secondary"
                                style={{ minHeight: 32, padding: "4px 10px" }}
                                onClick={() => accionPromesa(p.id, "cancelar")}
                              >
                                Cancelar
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
        </>
      )}

      {/* =========================================================
          MODAL: CARGO EXTRA INDIVIDUAL
      ========================================================= */}
      {modalCargoAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-md">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Agregar Cargo Extra</h3>
                <p className="saga-modal-subtitle">
                  {obtenerNombreCliente(clienteSeleccionado)} • Reconexión, visita,
                  material o equipo
                </p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalCargoAbierto(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={guardarCargoExtra}>
              <div className="saga-modal-body">
                {errorModalCargo && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    {errorModalCargo}
                  </div>
                )}

                <div className="saga-modal-info" style={{ marginBottom: 14 }}>
                  Usa este formulario solo para conceptos extraordinarios (visita
                  técnica, reconexión, equipo, material). Las mensualidades se
                  generan desde <strong>Generar Mensualidades del Mes</strong>.
                </div>

                <div className="saga-form-row">
                  <div className="saga-form-group">
                    <label>Concepto extra</label>
                    <select
                      className="saga-select"
                      value={formCargo.concepto_cobro_id}
                      onChange={(e) =>
                        setFormCargo({
                          ...formCargo,
                          concepto_cobro_id: e.target.value,
                        })
                      }
                      required
                    >
                      <option value="">Selecciona concepto...</option>
                      {contexto.conceptos_cobro.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  {tieneMultiplesServicios && (
                    <div className="saga-form-group">
                      <label>Servicio</label>
                      <select
                        className="saga-select"
                        value={formCargo.servicio_id}
                        onChange={(e) =>
                          setFormCargo({
                            ...formCargo,
                            servicio_id: e.target.value,
                          })
                        }
                      >
                        <option value="">General del cliente</option>
                        {serviciosCliente.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.codigo_servicio || `SER-${s.id}`} -{" "}
                            {s.plan_nombre || "Servicio"} ({s.estado_codigo})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="saga-form-row">
                  <div className="saga-form-group">
                    <label>Periodo (YYYY-MM)</label>
                    <input
                      type="month"
                      className="saga-input"
                      value={formCargo.periodo}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, periodo: e.target.value })
                      }
                    />
                  </div>

                  <div className="saga-form-group">
                    <label>Fecha de vencimiento</label>
                    <input
                      type="date"
                      className="saga-input"
                      value={formCargo.fecha_vencimiento}
                      onChange={(e) =>
                        setFormCargo({
                          ...formCargo,
                          fecha_vencimiento: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>

                <div className="saga-form-row-3">
                  <div className="saga-form-group">
                    <label>Subtotal</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="saga-input"
                      placeholder="0.00"
                      value={formCargo.subtotal}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, subtotal: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="saga-form-group">
                    <label>Descuento</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="saga-input"
                      value={formCargo.descuento}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, descuento: e.target.value })
                      }
                    />
                  </div>

                  <div className="saga-form-group">
                    <label>Impuestos (IVA)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="saga-input"
                      value={formCargo.impuestos}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, impuestos: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 8,
                    textAlign: "right",
                    fontSize: 15,
                    fontWeight: 800,
                  }}
                >
                  Total del cargo extra: {formatoMoneda(totalPrevioCargo)}
                </div>
              </div>

              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setModalCargoAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="saga-btn saga-btn-primary"
                  disabled={guardandoCargo}
                >
                  {guardandoCargo ? "Guardando..." : "Emitir Cargo Extra"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: CANCELAR / RETIRAR CARGO
      ========================================================= */}
      {cargoACancelar && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Retirar / Cancelar Cargo</h3>
                <p className="saga-modal-subtitle">
                  Folio: {cargoACancelar.folio || `#${cargoACancelar.id}`}
                </p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setCargoACancelar(null)}
              >
                ×
              </button>
            </div>
            <form onSubmit={confirmarCancelarCargoExtra}>
              <div className="saga-modal-body">
                {errorModalCancelacion && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    {errorModalCancelacion}
                  </div>
                )}
                <div className="saga-modal-warning" style={{ marginBottom: 14 }}>
                  Se cancelará el cargo por{" "}
                  <strong>{formatoMoneda(cargoACancelar.total)}</strong> y su saldo
                  pendiente pasará a $0.00.
                </div>
                <div className="saga-form-group" style={{ marginBottom: 0 }}>
                  <label>Motivo del retiro</label>
                  <textarea
                    className="saga-textarea"
                    value={motivoCancelacionCargo}
                    onChange={(e) => setMotivoCancelacionCargo(e.target.value)}
                    placeholder="Ej. Cargo duplicado o aplicado por error"
                    required
                  />
                </div>
              </div>
              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setCargoACancelar(null)}
                >
                  Volver
                </button>
                <button
                  type="submit"
                  className="saga-btn saga-btn-danger"
                  disabled={cancelandoCargo}
                >
                  {cancelandoCargo ? "Cancelando..." : "Confirmar Retiro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: GENERAR MENSUALIDADES DEL MES
      ========================================================= */}
      {modalMensualidadesAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Generar Mensualidades</h3>
                <p className="saga-modal-subtitle">
                  Emisión masiva para servicios facturables
                </p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalMensualidadesAbierto(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={ejecutarGenerarMensualidades}>
              <div className="saga-modal-body">
                {errorModalMensualidades && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    {errorModalMensualidades}
                  </div>
                )}

                <div className="saga-modal-info" style={{ marginBottom: 14 }}>
                  Calcula la fecha de vencimiento según día de corte y días de
                  gracia de cada servicio facturable. Si ya existe cargo para el
                  periodo, se omite sin duplicar.
                </div>

                <div className="saga-form-group" style={{ marginBottom: 0 }}>
                  <label>Periodo a facturar</label>
                  <input
                    type="month"
                    className="saga-input"
                    value={periodoMensualidad}
                    onChange={(e) => setPeriodoMensualidad(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setModalMensualidadesAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="saga-btn saga-btn-primary"
                  disabled={generandoMensualidades}
                >
                  {generandoMensualidades
                    ? "Procesando lote..."
                    : "Generar Mensualidades"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: REGISTRAR COBRO
      ========================================================= */}
      {modalCobroAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-lg">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Registrar Cobro</h3>
                <p className="saga-modal-subtitle">
                  Cliente: {obtenerNombreCliente(clienteSeleccionado)}
                  {coloniaVerificada ? ` • ${coloniaVerificada}` : ""}
                  {telefonoVerificado ? ` • Tel: ${telefonoVerificado}` : ""}
                </p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalCobroAbierto(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={confirmarPago}>
              <div className="saga-modal-body">
                {errorModalCobro && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    <strong>Atención:</strong> {errorModalCobro}
                  </div>
                )}

                <div className="saga-modal-section">
                  <h4 className="saga-modal-section-title">
                    1. Cargos por cubrir
                  </h4>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    {cargosExigibles.map((c) => {
                      const marcado = cargosSeleccionados[c.id] !== undefined;
                      return (
                        <div
                          key={c.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 14,
                            padding: "10px 12px",
                            borderRadius: 8,
                            border: "1px solid var(--saga-border-light)",
                            background: marcado
                              ? "var(--saga-bg-subtle, #f8fafc)"
                              : "#fff",
                          }}
                        >
                          <label
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              cursor: "pointer",
                              flex: 1,
                              minWidth: 0,
                              margin: 0,
                            }}
                          >
                            <input
                              type="checkbox"
                              className="saga-checkbox"
                              checked={marcado}
                              onChange={() => toggleCargoCobro(c)}
                            />
                            <span
                              style={{
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              <strong>{c.folio || `Cargo #${c.id}`}</strong> —{" "}
                              {c.concepto_nombre} (
                              {c.periodo || formatoFechaLegible(c.fecha_vencimiento)})
                            </span>
                          </label>

                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              flexShrink: 0,
                            }}
                          >
                            <span
                              className="saga-table-secondary"
                              style={{ whiteSpace: "nowrap" }}
                            >
                              Saldo: {formatoMoneda(c.saldo_pendiente)}
                            </span>
                            {marcado && (
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={Number(c.saldo_pendiente)}
                                className="saga-input"
                                style={{ width: 110, height: 34 }}
                                value={cargosSeleccionados[c.id]}
                                onChange={(e) =>
                                  actualizarMontoCargoCobro(c, e.target.value)
                                }
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    <span className="saga-table-secondary">
                      Para abonos parciales pactados (0%, 20%, 30%, 40%), usa
                      "Promesa / Abono Parcial".
                    </span>
                    <span>
                      Total cargos: {formatoMoneda(totalSeleccionadoCobro)}
                    </span>
                  </div>
                </div>

                <div className="saga-modal-section">
                  <div className="finanzas-seccion-header">
                    <h4
                      className="saga-modal-section-title"
                      style={{ margin: 0 }}
                    >
                      2. Forma(s) de pago recibida
                    </h4>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        style={{ minHeight: 32, padding: "4px 10px" }}
                        onClick={igualarMontoAlSeleccionado}
                      >
                        Igualar monto
                      </button>
                      <button
                        type="button"
                        className="saga-btn saga-btn-secondary"
                        style={{ minHeight: 32, padding: "4px 10px" }}
                        onClick={agregarFilaMetodo}
                      >
                        + Agregar método
                      </button>
                    </div>
                  </div>

                  {detallesPago.map((det, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          detallesPago.length > 1
                            ? "1.2fr 0.9fr 1.2fr auto"
                            : "1.2fr 0.9fr 1.3fr",
                        gap: 12,
                        alignItems: "end",
                        marginBottom: 10,
                      }}
                    >
                      <div className="saga-form-group" style={{ marginBottom: 0 }}>
                        <label>Método de pago</label>
                        <select
                          className="saga-select"
                          value={det.metodo_pago_id}
                          onChange={(e) =>
                            actualizarDetalleMetodo(
                              idx,
                              "metodo_pago_id",
                              e.target.value
                            )
                          }
                          required
                        >
                          <option value="">Selecciona...</option>
                          {contexto.metodos_pago.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nombre}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="saga-form-group" style={{ marginBottom: 0 }}>
                        <label>Monto recibido</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="saga-input"
                          value={det.monto}
                          onChange={(e) =>
                            actualizarDetalleMetodo(idx, "monto", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div className="saga-form-group" style={{ marginBottom: 0 }}>
                        <label>Referencia / Folio</label>
                        <input
                          type="text"
                          className="saga-input"
                          placeholder="Opcional en efectivo"
                          value={det.referencia}
                          onChange={(e) =>
                            actualizarDetalleMetodo(
                              idx,
                              "referencia",
                              e.target.value
                            )
                          }
                        />
                      </div>

                      {detallesPago.length > 1 && (
                        <button
                          type="button"
                          className="saga-btn-action saga-btn-state"
                          title="Retirar este método de pago"
                          onClick={() => {
                            setErrorModalCobro("");
                            setDetallesPago((prev) =>
                              prev.filter((_, i) => i !== idx)
                            );
                          }}
                        >
                          <i className="fas fa-trash" />
                        </button>
                      )}
                    </div>
                  ))}

                  <div
                    style={{
                      marginTop: 10,
                      display: "flex",
                      justifyContent: "flex-end",
                      gap: 18,
                      fontSize: 14,
                      fontWeight: 800,
                    }}
                  >
                    {diferenciaCobro > 0.009 && (
                      <span className="saga-text-success">
                        Cambio: {formatoMoneda(diferenciaCobro)}
                      </span>
                    )}
                    <span>
                      Total recibido: {formatoMoneda(totalMetodosCobro)}
                    </span>
                  </div>
                </div>

                <div
                  className="saga-form-group"
                  style={{ marginTop: 14, marginBottom: 0 }}
                >
                  <label>Observaciones del recibo (opcional)</label>
                  <input
                    type="text"
                    className="saga-input"
                    value={observacionesPago}
                    onChange={(e) => setObservacionesPago(e.target.value)}
                    placeholder="Ej. Pago en ventanilla, liquidación de mensualidad"
                  />
                </div>
              </div>

              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={reiniciarFormularioCobro}
                >
                  Restablecer
                </button>
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setModalCobroAbierto(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="saga-btn saga-btn-success"
                  disabled={procesandoPago || totalMetodosCobro <= 0}
                >
                  {procesandoPago ? "Registrando..." : "Confirmar Cobro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: RECIBO EMITIDO
      ========================================================= */}
      {reciboEmitido && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Comprobante de Pago</h3>
                <p className="saga-modal-subtitle">Folio: {reciboEmitido.folio}</p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setReciboEmitido(null)}
              >
                ×
              </button>
            </div>
            <div className="saga-modal-body">
              <div className="saga-modal-success" style={{ marginBottom: 14 }}>
                Pago registrado exitosamente por{" "}
                <strong>
                  {formatoMoneda(reciboEmitido.total, reciboEmitido.moneda)}
                </strong>
              </div>
              <p style={{ fontSize: 13, margin: "6px 0" }}>
                <strong>Cliente:</strong> {reciboEmitido.cliente_nombre}
              </p>
              <p style={{ fontSize: 13, margin: "6px 0" }}>
                <strong>Cargos aplicados:</strong>{" "}
                {reciboEmitido.aplicaciones
                  ?.map(
                    (a) =>
                      `${a.folio_cargo || "#" + a.cargo_id} (${formatoMoneda(
                        a.monto_aplicado
                      )})`
                  )
                  .join(", ")}
              </p>
              {reciboEmitido.promesas_cumplidas?.length > 0 && (
                <div className="saga-modal-info" style={{ marginTop: 10 }}>
                  Promesa(s) de pago marcada(s) como <strong>CUMPLIDA</strong>:{" "}
                  #{reciboEmitido.promesas_cumplidas.join(", #")}
                </div>
              )}
            </div>
            <div className="saga-modal-footer">
              {puede("pagos.reversar") && (
                <button
                  type="button"
                  className="saga-btn saga-btn-danger"
                  onClick={() => {
                    const pagoParaCorregir = {
                      id: reciboEmitido.pago_id,
                      folio: reciboEmitido.folio,
                    };
                    setReciboEmitido(null);
                    setPagoAReversar(pagoParaCorregir);
                    setMotivoReverso("");
                    setErrorModalReverso("");
                  }}
                >
                  Reversar por error
                </button>
              )}
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                onClick={() => window.print()}
              >
                <i className="fas fa-print" /> Imprimir
              </button>
              <button
                type="button"
                className="saga-btn saga-btn-primary"
                onClick={() => setReciboEmitido(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: PROMESA DE PAGO CON PORCENTAJES DE ABONO
      ========================================================= */}
      {modalPromesaAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-md">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">
                  Promesa de Pago y Abono Parcial
                </h3>
                <p className="saga-modal-subtitle">
                  {obtenerNombreCliente(clienteSeleccionado)} • Base:{" "}
                  {formatoMoneda(baseCalculoPromesa)}
                </p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalPromesaAbierto(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={registrarPromesa}>
              <div className="saga-modal-body">
                {errorModalPromesa && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    {errorModalPromesa}
                  </div>
                )}

                <div className="saga-form-row">
                  <div className="saga-form-group">
                    <label>Servicio</label>
                    <select
                      className="saga-select"
                      value={formPromesa.servicio_id}
                      onChange={(e) =>
                        setFormPromesa({
                          ...formPromesa,
                          servicio_id: e.target.value,
                        })
                      }
                      required
                    >
                      {serviciosCliente.map((s) => (
                        <option key={s.id} value={s.id}>
                          #{s.id} - {s.plan_nombre || "Servicio"} (Corte día{" "}
                          {s.dia_corte})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="saga-form-group">
                    <label>Cargo vinculado (opcional)</label>
                    <select
                      className="saga-select"
                      value={formPromesa.cargo_id}
                      onChange={(e) => {
                        setPorcentajeAbonoPromesa(null);
                        setFormPromesa({
                          ...formPromesa,
                          cargo_id: e.target.value,
                        });
                      }}
                    >
                      <option value="">Saldo general del cliente</option>
                      {cargosExigibles.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.folio || `Cargo #${c.id}`} (
                          {formatoMoneda(c.saldo_pendiente)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="saga-form-group">
                  <label>Porcentaje de abono hoy (o 0% para cubrir después)</label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[0, 20, 30, 40, 50].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`saga-btn ${
                          porcentajeAbonoPromesa === pct
                            ? "saga-btn-primary"
                            : "saga-btn-secondary"
                        }`}
                        style={{ minHeight: 32, padding: "4px 12px" }}
                        onClick={() => aplicarPorcentajePromesa(pct)}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="saga-form-row-3">
                  <div className="saga-form-group">
                    <label>Abono inicial hoy</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max={baseCalculoPromesa || undefined}
                      className="saga-input"
                      value={formPromesa.abono_inicial}
                      onChange={(e) => {
                        setPorcentajeAbonoPromesa(null);
                        setFormPromesa({
                          ...formPromesa,
                          abono_inicial: e.target.value,
                        });
                      }}
                    />
                  </div>

                  <div className="saga-form-group">
                    <label>Monto a cubrir en promesa</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="saga-input"
                      value={formPromesa.monto_comprometido}
                      onChange={(e) =>
                        setFormPromesa({
                          ...formPromesa,
                          monto_comprometido: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="saga-form-group">
                    <label>Fecha límite de pago (hasta 6 meses)</label>
                    <input
                      type="date"
                      className="saga-input"
                      min={hoyISO()}
                      max={fechaHoyMasMeses(6)}
                      value={formPromesa.fecha_limite}
                      onChange={(e) =>
                        setFormPromesa({
                          ...formPromesa,
                          fecha_limite: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                </div>

                <div className="saga-form-group" style={{ marginBottom: 0 }}>
                  <label>Motivo / Acuerdo con el cliente</label>
                  <textarea
                    className="saga-textarea"
                    value={formPromesa.motivo}
                    onChange={(e) =>
                      setFormPromesa({ ...formPromesa, motivo: e.target.value })
                    }
                    placeholder="Ej. Abona 30% hoy y liquida el resto el viernes"
                  />
                </div>
              </div>
              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setModalPromesaAbierto(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="saga-btn saga-btn-primary">
                  Registrar Promesa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL: REVERSAR PAGO
      ========================================================= */}
      {pagoAReversar && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <div>
                <h3 className="saga-modal-title">Reversar Pago</h3>
                <p className="saga-modal-subtitle">Folio: {pagoAReversar.folio}</p>
              </div>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setPagoAReversar(null)}
              >
                ×
              </button>
            </div>
            <form onSubmit={ejecutarReverso}>
              <div className="saga-modal-body">
                {errorModalReverso && (
                  <div className="saga-modal-danger" style={{ marginBottom: 14 }}>
                    {errorModalReverso}
                  </div>
                )}

                <div className="saga-modal-warning" style={{ marginBottom: 14 }}>
                  Esta acción devolverá el saldo pendiente a los cargos cubiertos y
                  quedará registrada en la auditoría para que puedas volver a cobrar
                  correctamente.
                </div>
                <div className="saga-form-group" style={{ marginBottom: 0 }}>
                  <label>Motivo del reverso</label>
                  <textarea
                    className="saga-textarea"
                    value={motivoReverso}
                    onChange={(e) => setMotivoReverso(e.target.value)}
                    placeholder="Ej. Error de captura en monto o método de pago"
                    required
                  />
                </div>
              </div>
              <div className="saga-modal-footer">
                <button
                  type="button"
                  className="saga-btn saga-btn-secondary"
                  onClick={() => setPagoAReversar(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="saga-btn saga-btn-danger">
                  Confirmar Reverso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Finanzas;