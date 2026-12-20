/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";
import { usePermisos } from "../../hooks/comunes/usePermisos.js";
import { usePaginacion } from "../../hooks/comunes/usePaginacion.js";
import {
  extraerPaquetesActivosCliente,
  extraerTelefonoCliente,
  extraerUbicacionRealCliente,
  useFiltrosCobranza,
} from "../../hooks/finanzas/useFiltrosCobranza.js";
import ModalCobro from "../../componentes/Finanzas/ModalCobro.jsx";
import ModalPromesa from "../../componentes/Finanzas/ModalPromesa.jsx";
import {
  badgeEstadoCargo,
  badgeEstadoPromesa,
  fechaHoyMasDias,
  formatoFechaLegible,
  formatoMoneda,
  hoyISO,
  obtenerNombreCliente,
  periodoActualISO,
  variantesMonto,
} from "../../utils/finanzasHelpers.js";
import "./Finanzas.css";

const CLIENTES_POR_PAGINA = 25;

export default function Finanzas() {
  const { puede } = usePermisos();
  const puedeCobrar = puede("pagos.registrar");
  const puedeReversar = puede("pagos.reversar");
  const puedeCrearCargo = puede("cargos.crear");
  const puedeCancelarCargo = puede("cargos.cancelar");
  const puedeCrearPromesa = puede("promesas.crear");
  const puedeAutorizarPromesa = puede("promesas.autorizar");

  const [tabActiva, setTabActiva] = useState("cobranza");
  const [mensajeGlobal, setMensajeGlobal] = useState(null);
  const [cargandoInicial, setCargandoInicial] = useState(false);

  // Catálogos y listas maestras
  const [contexto, setContexto] = useState({
    metodos_pago: [],
    conceptos_cobro: [],
    clientes_filtro: [],
  });
  const [historialPagos, setHistorialPagos] = useState([]);
  const [listaPromesas, setListaPromesas] = useState([]);

  // Cliente y estado de cuenta activo
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [estadoCuenta, setEstadoCuenta] = useState(null);
  const [cargandoCuenta, setCargandoCuenta] = useState(false);
  const [mostrarListaClientes, setMostrarListaClientes] = useState(true);

  // Filtros en pestañas secundarias
  const [filtroEstadoCargo, setFiltroEstadoCargo] = useState("EXIGIBLES");
  const [busquedaCargo, setBusquedaCargo] = useState("");
  const [filtroEstadoPago, setFiltroEstadoPago] = useState("TODOS");
  const [busquedaPago, setBusquedaPago] = useState("");
  const [filtroEstadoPromesa, setFiltroEstadoPromesa] = useState("TODOS");
  const [busquedaPromesa, setBusquedaPromesa] = useState("");

  // Estado ModalCobro
  const [modalCobroAbierto, setModalCobroAbierto] = useState(false);
  const [cargosSeleccionados, setCargosSeleccionados] = useState({});
  const [detallesPago, setDetallesPago] = useState([
    { metodo_pago_id: "", monto: "", referencia: "" },
  ]);
  const [observacionesPago, setObservacionesPago] = useState("");
  const [errorModalCobro, setErrorModalCobro] = useState("");
  const [procesandoPago, setProcesandoPago] = useState(false);

  // Estado ModalPromesa
  const [modalPromesaAbierto, setModalPromesaAbierto] = useState(false);
  const [porcentajeAbono, setPorcentajeAbono] = useState(0);
  const [errorModalPromesa, setErrorModalPromesa] = useState("");
  const [procesandoPromesa, setProcesandoPromesa] = useState(false);
  const [formPromesa, setFormPromesa] = useState({
    servicio_id: "",
    cargo_id: "",
    fecha_limite: fechaHoyMasDias(5),
    monto_comprometido: "",
    abono_inicial: "0",
    motivo: "",
  });

  // Estado Modal Cargo Extra & Generar Mensualidades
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

  const [modalMensualidadesAbierto, setModalMensualidadesAbierto] = useState(false);
  const [periodoGenerar, setPeriodoGenerar] = useState(periodoActualISO());
  const [generandoMensualidades, setGenerandoMensualidades] = useState(false);

  // Confirmaciones críticas (Reverso de pago / Cancelación de cargo)
  const [pagoAReversar, setPagoAReversar] = useState(null);
  const [motivoReverso, setMotivoReverso] = useState("");
  const [procesandoReverso, setProcesandoReverso] = useState(false);

  const [cargoACancelar, setCargoACancelar] = useState(null);
  const [procesandoCancelacion, setProcesandoCancelacion] = useState(false);

  // =========================================================
  // CARGA DE DATOS
  // =========================================================
  const cargarDatosBase = useCallback(async () => {
    setCargandoInicial(true);
    try {
      const [resCtx, resPagos, resProm] = await Promise.all([
        apiRequest("/finanzas/contexto"),
        apiRequest("/finanzas/pagos").catch(() => ({ pagos: [] })),
        apiRequest("/promesas-pago").catch(() => ({ promesas: [] })),
      ]);

      setContexto({
        metodos_pago: resCtx.metodos_pago || [],
        conceptos_cobro: resCtx.conceptos_cobro || [],
        clientes_filtro: resCtx.clientes_filtro || [],
      });
      setHistorialPagos(resPagos.pagos || []);
      setListaPromesas(resProm.promesas || resProm.data || []);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setCargandoInicial(false);
    }
  }, []);

  useEffect(() => {
    cargarDatosBase();
  }, [cargarDatosBase]);

  const cargarEstadoCuenta = useCallback(async (clienteId) => {
    if (!clienteId) return;
    setCargandoCuenta(true);
    try {
      const res = await apiRequest(`/finanzas/estado-cuenta/${clienteId}`);
      setEstadoCuenta(res);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setCargandoCuenta(false);
    }
  }, []);

  // =========================================================
  // FILTROS Y PAGINACIÓN DE CLIENTES
  // =========================================================
  const filtrosCobranza = useFiltrosCobranza(contexto.clientes_filtro);

  const opcionesFiltro = useMemo(() => {
    const lugaresMap = new Map();
    const paquetesMap = new Map();

    for (const c of contexto.clientes_filtro) {
      const lugar = extraerUbicacionRealCliente(c);
      if (lugar) {
        lugaresMap.set(lugar, (lugaresMap.get(lugar) || 0) + 1);
      }

      for (const paq of extraerPaquetesActivosCliente(c)) {
        paquetesMap.set(paq, (paquetesMap.get(paq) || 0) + 1);
      }
    }

    return {
      lugares: Array.from(lugaresMap.entries()).sort((a, b) => b[1] - a[1]),
      paquetes: Array.from(paquetesMap.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [contexto.clientes_filtro]);

  const paginacionClientes = usePaginacion(
    filtrosCobranza.clientesFiltrados,
    CLIENTES_POR_PAGINA,
    [
      filtrosCobranza.busquedaCliente,
      filtrosCobranza.lugaresSeleccionados,
      filtrosCobranza.estadosSeleccionados,
      filtrosCobranza.tiposServicioSeleccionados,
      filtrosCobranza.paquetesSeleccionados,
      filtrosCobranza.soloConAdeudo,
      filtrosCobranza.soloMultiplesServicios,
      filtrosCobranza.soloConPromesa,
      filtrosCobranza.soloConTelefono,
    ]
  );

  const seleccionarCliente = async (cli) => {
    setClienteSeleccionado(cli);
    setMostrarListaClientes(false);
    await cargarEstadoCuenta(cli.id);
  };

  // =========================================================
  // DATOS DERIVADOS DEL ESTADO DE CUENTA
  // =========================================================
  const cargosExigibles = useMemo(() => {
    const lista = estadoCuenta?.cargos || [];
    return lista.filter((c) =>
      ["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado)
    );
  }, [estadoCuenta]);

  const saldoExigibleCliente = Number(
    estadoCuenta?.resumen?.saldo_total_exigible ??
      estadoCuenta?.resumen?.saldo_total ??
      0
  );

  const telefonoClienteActivo = extraerTelefonoCliente(
    estadoCuenta?.cliente || clienteSeleccionado
  );

  const cargosFiltrados = useMemo(() => {
    const lista = estadoCuenta?.cargos || [];
    const terminos = busquedaCargo.trim().toLowerCase().split(/\s+/).filter(Boolean);

    return lista.filter((c) => {
      if (filtroEstadoCargo === "EXIGIBLES") {
        if (!["PENDIENTE", "PARCIAL", "VENCIDO"].includes(c.estado)) return false;
      } else if (filtroEstadoCargo !== "TODOS" && c.estado !== filtroEstadoCargo) {
        return false;
      }

      if (!terminos.length) return true;
      const texto = [
        c.id,
        c.folio,
        c.concepto_nombre,
        c.periodo,
        c.estado,
        formatoFechaLegible(c.fecha_vencimiento),
        ...variantesMonto(c.saldo_pendiente),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => texto.includes(t));
    });
  }, [estadoCuenta, filtroEstadoCargo, busquedaCargo]);

  const pagosFiltrados = useMemo(() => {
    const terminos = busquedaPago.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return historialPagos.filter((p) => {
      if (filtroEstadoPago !== "TODOS" && p.estado !== filtroEstadoPago) {
        return false;
      }
      if (!terminos.length) return true;
      const texto = [
        p.folio,
        p.cliente_nombre,
        p.codigo_cliente,
        p.cajero_nombre,
        p.estado,
        formatoFechaLegible(p.fecha_pago),
        p.observaciones,
        ...variantesMonto(p.total),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => texto.includes(t));
    });
  }, [historialPagos, busquedaPago, filtroEstadoPago]);

  const promesasFiltradas = useMemo(() => {
    const terminos = busquedaPromesa.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return listaPromesas.filter((p) => {
      if (filtroEstadoPromesa !== "TODOS" && p.estado !== filtroEstadoPromesa) {
        return false;
      }
      if (!terminos.length) return true;
      const texto = [
        p.id,
        `#${p.id}`,
        p.servicio_id,
        p.estado,
        formatoFechaLegible(p.fecha_limite),
        p.motivo,
        ...variantesMonto(p.monto_comprometido),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return terminos.every((t) => texto.includes(t));
    });
  }, [listaPromesas, busquedaPromesa, filtroEstadoPromesa]);

  // =========================================================
  // HANDLERS MODAL COBRO
  // =========================================================
  const abrirModalCobro = () => {
    if (!cargosExigibles.length) return;
    const seleccionInicial = {};
    let totalInit = 0;

    for (const c of cargosExigibles) {
      const saldo = Number(c.saldo_pendiente || 0);
      if (saldo > 0) {
        seleccionInicial[c.id] = saldo.toFixed(2);
        totalInit += saldo;
      }
    }

    const metodoEfectivo =
      contexto.metodos_pago.find((m) =>
        String(m.nombre || "").toLowerCase().includes("efectivo")
      ) || contexto.metodos_pago[0];

    setCargosSeleccionados(seleccionInicial);
    setDetallesPago([
      {
        metodo_pago_id: metodoEfectivo ? String(metodoEfectivo.id) : "",
        monto: totalInit.toFixed(2),
        referencia: "",
      },
    ]);
    setObservacionesPago("");
    setErrorModalCobro("");
    setModalCobroAbierto(true);
  };

  const totalSeleccionadoCobro = useMemo(
    () =>
      Object.values(cargosSeleccionados).reduce(
        (acc, v) => acc + Number(v || 0),
        0
      ),
    [cargosSeleccionados]
  );

  const totalMetodosCobro = useMemo(
    () => detallesPago.reduce((acc, d) => acc + Number(d.monto || 0), 0),
    [detallesPago]
  );

  const diferenciaCobro = totalMetodosCobro - totalSeleccionadoCobro;

  const handleToggleCargo = (cargo) => {
    setCargosSeleccionados((prev) => {
      const copia = { ...prev };
      if (copia[cargo.id] !== undefined) {
        delete copia[cargo.id];
      } else {
        copia[cargo.id] = Number(cargo.saldo_pendiente).toFixed(2);
      }
      return copia;
    });
  };

  const handleActualizarMontoCargo = (cargo, valor) => {
    setCargosSeleccionados((prev) => ({
      ...prev,
      [cargo.id]: valor,
    }));
  };

  const handleIgualarMonto = () => {
    setDetallesPago((prev) => {
      if (!prev.length) return prev;
      const copia = [...prev];
      const sumaOtros = copia
        .slice(1)
        .reduce((acc, d) => acc + Number(d.monto || 0), 0);
      const restante = Math.max(0, totalSeleccionadoCobro - sumaOtros);
      copia[0] = { ...copia[0], monto: restante.toFixed(2) };
      return copia;
    });
  };

  const handleConfirmarCobro = async (e) => {
    e.preventDefault();
    setErrorModalCobro("");

    const aplicaciones = Object.entries(cargosSeleccionados)
      .map(([cargoId, monto]) => ({
        cargo_id: Number(cargoId),
        monto_aplicado: Number(monto),
      }))
      .filter((a) => a.monto_aplicado > 0);

    if (!aplicaciones.length) {
      setErrorModalCobro("Selecciona al menos un cargo con monto mayor a $0.");
      return;
    }

    if (totalMetodosCobro + 0.009 < totalSeleccionadoCobro) {
      setErrorModalCobro("El monto recibido es menor al total de cargos seleccionados.");
      return;
    }

    setProcesandoPago(true);
    try {
      const res = await apiRequest("/finanzas/pagos", {
        method: "POST",
        body: JSON.stringify({
          cliente_id: clienteSeleccionado.id,
          aplicaciones,
          detalles: detallesPago.map((d) => ({
            metodo_pago_id: Number(d.metodo_pago_id),
            monto: Number(d.monto),
            referencia: d.referencia?.trim() || null,
          })),
          observaciones: observacionesPago.trim() || null,
        }),
      });

      setModalCobroAbierto(false);
      setMensajeGlobal({
        tipo: "success",
        texto:
          res.mensaje ||
          `Cobro registrado correctamente (${res.recibo?.folio || res.folio || "OK"})`,
      });
      await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarDatosBase();
    } catch (err) {
      setErrorModalCobro(err.message);
    } finally {
      setProcesandoPago(false);
    }
  };

  // =========================================================
  // HANDLERS MODAL PROMESA
  // =========================================================
  const abrirModalPromesa = () => {
    const servicios = estadoCuenta?.servicios || [];
    const primerServicio = servicios[0];
    const primerCargo = cargosExigibles[0];
    const montoBase = primerCargo
      ? Number(primerCargo.saldo_pendiente)
      : cargosExigibles.reduce((a, c) => a + Number(c.saldo_pendiente || 0), 0);

    setPorcentajeAbono(0);
    setErrorModalPromesa("");
    setFormPromesa({
      servicio_id: primerServicio ? String(primerServicio.id) : "",
      cargo_id: primerCargo ? String(primerCargo.id) : "",
      fecha_limite: fechaHoyMasDias(5),
      monto_comprometido: montoBase > 0 ? montoBase.toFixed(2) : "",
      abono_inicial: "0",
      motivo: "",
    });
    setModalPromesaAbierto(true);
  };

  const handleAplicarPorcentajePromesa = (pct) => {
    setPorcentajeAbono(pct);
    const total = Number(formPromesa.monto_comprometido || 0);
    setFormPromesa((prev) => ({
      ...prev,
      abono_inicial: ((total * pct) / 100).toFixed(2),
    }));
  };

  const handleGuardarPromesa = async (e) => {
    e.preventDefault();
    setErrorModalPromesa("");
    setProcesandoPromesa(true);

    try {
      const res = await apiRequest("/promesas-pago", {
        method: "POST",
        body: JSON.stringify({
          servicio_id: Number(formPromesa.servicio_id),
          cargo_id: formPromesa.cargo_id ? Number(formPromesa.cargo_id) : null,
          fecha_limite: formPromesa.fecha_limite,
          monto_comprometido: Number(formPromesa.monto_comprometido),
          abono_inicial: Number(formPromesa.abono_inicial || 0),
          motivo: formPromesa.motivo.trim(),
        }),
      });

      setModalPromesaAbierto(false);
      setMensajeGlobal({
        tipo: "success",
        texto: res.mensaje || "Promesa de pago registrada",
      });
      await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarDatosBase();
    } catch (err) {
      setErrorModalPromesa(err.message);
    } finally {
      setProcesandoPromesa(false);
    }
  };

  const handleAccionPromesa = async (promesaId, accion) => {
    try {
      const res = await apiRequest(`/promesas-pago/${promesaId}/${accion}`, {
        method: "PATCH",
        body: JSON.stringify({
          motivo_rechazo:
            accion === "rechazar" ? "Rechazada desde panel financiero" : undefined,
          motivo_cancelacion:
            accion === "cancelar" ? "Cancelada desde panel financiero" : undefined,
        }),
      });
      setMensajeGlobal({
        tipo: "success",
        texto: res.mensaje || `Promesa actualizada (${accion})`,
      });
      await cargarDatosBase();
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    }
  };

  // =========================================================
  // HANDLERS CARGOS EXTRAS, MENSUALIDADES Y REVERSOS
  // =========================================================
  const abrirModalCargoExtra = () => {
    const servicios = estadoCuenta?.servicios || [];
    const conceptoExtra =
      contexto.conceptos_cobro.find(
        (c) => !String(c.codigo || "").toUpperCase().includes("MENSUAL")
      ) || contexto.conceptos_cobro[0];

    setErrorModalCargo("");
    setFormCargo({
      servicio_id: servicios.length === 1 ? String(servicios[0].id) : "",
      concepto_cobro_id: conceptoExtra ? String(conceptoExtra.id) : "",
      periodo: periodoActualISO(),
      fecha_vencimiento: fechaHoyMasDias(5),
      subtotal: "",
      descuento: "0",
      impuestos: "0",
    });
    setModalCargoAbierto(true);
  };

  const handleGuardarCargoExtra = async (e) => {
    e.preventDefault();
    if (!clienteSeleccionado) return;
    setGuardandoCargo(true);
    setErrorModalCargo("");

    try {
      const res = await apiRequest("/finanzas/cargos", {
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
      setMensajeGlobal({ tipo: "success", texto: res.mensaje || "Cargo registrado" });
      await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarDatosBase();
    } catch (err) {
      setErrorModalCargo(err.message);
    } finally {
      setGuardandoCargo(false);
    }
  };

  const handleGenerarMensualidades = async (e) => {
    e.preventDefault();
    setGenerandoMensualidades(true);
    try {
      const res = await apiRequest("/finanzas/cargos/generar-mensualidades", {
        method: "POST",
        body: JSON.stringify({ periodo: periodoGenerar }),
      });
      setModalMensualidadesAbierto(false);
      setMensajeGlobal({
        tipo: "success",
        texto: res.mensaje || "Mensualidades generadas correctamente",
      });
      await cargarDatosBase();
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setGenerandoMensualidades(false);
    }
  };

  const confirmarReversoPago = async () => {
    if (!pagoAReversar) return;
    if (!motivoReverso.trim()) {
      setMensajeGlobal({ tipo: "error", texto: "Indica el motivo del reverso." });
      return;
    }
    setProcesandoReverso(true);
    try {
      const res = await apiRequest(`/finanzas/pagos/${pagoAReversar.id}/reversar`, {
        method: "POST",
        body: JSON.stringify({ motivo: motivoReverso.trim() }),
      });
      setPagoAReversar(null);
      setMotivoReverso("");
      setMensajeGlobal({ tipo: "success", texto: res.mensaje || "Pago reversado" });
      await cargarDatosBase();
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setProcesandoReverso(false);
    }
  };

  const confirmarCancelarCargo = async () => {
    if (!cargoACancelar) return;
    setProcesandoCancelacion(true);
    try {
      const res = await apiRequest(`/finanzas/cargos/${cargoACancelar.id}/cancelar`, {
        method: "PATCH",
        body: JSON.stringify({ motivo: "Cancelado desde panel financiero" }),
      });
      setCargoACancelar(null);
      setMensajeGlobal({ tipo: "success", texto: res.mensaje || "Cargo cancelado" });
      if (clienteSeleccionado) await cargarEstadoCuenta(clienteSeleccionado.id);
      await cargarDatosBase();
    } catch (err) {
      setMensajeGlobal({ tipo: "error", texto: err.message });
    } finally {
      setProcesandoCancelacion(false);
    }
  };

  const toggleEnArray = (lista, setter, valor) => {
    setMostrarListaClientes(true);
    setter(
      lista.includes(valor)
        ? lista.filter((v) => v !== valor)
        : [...lista, valor]
    );
  };

  // =========================================================
  // RENDER
  // =========================================================
  return (
    <div className="finanzas-wrap">
      {mensajeGlobal?.texto && (
        <div
          className={
            mensajeGlobal.tipo === "error"
              ? "saga-form-error"
              : "saga-form-success"
          }
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{mensajeGlobal.texto}</span>
          <button
            type="button"
            className="saga-btn-close"
            onClick={() => setMensajeGlobal(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* Navegación superior */}
      <div className="finanzas-tabs">
        <div className="finanzas-tabs-izq">
          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "cobranza" ? "active" : ""}`}
            onClick={() => setTabActiva("cobranza")}
          >
            Cobranza y Estado de Cuenta
          </button>
          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "pagos" ? "active" : ""}`}
            onClick={() => setTabActiva("pagos")}
          >
            Historial de Pagos ({historialPagos.length})
          </button>
          <button
            type="button"
            className={`finanzas-tab ${tabActiva === "promesas" ? "active" : ""}`}
            onClick={() => setTabActiva("promesas")}
          >
            Promesas de Pago ({listaPromesas.length})
          </button>
        </div>

        {puedeCrearCargo && (
          <button
            type="button"
            className="saga-btn saga-btn-primary"
            onClick={() => setModalMensualidadesAbierto(true)}
          >
            Generar Mensualidades
          </button>
        )}
      </div>

      {/* ===================================================== */}
      {/* TAB 1: COBRANZA Y ESTADO DE CUENTA                     */}
      {/* ===================================================== */}
      {tabActiva === "cobranza" && (
        <>
          <div className="saga-card finanzas-buscador-box">
            <div className="finanzas-seccion-header">
              <h3 className="finanzas-seccion-titulo">
                Buscador de Clientes ({filtrosCobranza.clientesFiltrados.length} de{" "}
                {contexto.clientes_filtro.length})
              </h3>
              <div className="finanzas-acciones-grupo">
                {clienteSeleccionado && (
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary finanzas-btn-sm"
                    onClick={() => setMostrarListaClientes((v) => !v)}
                  >
                    {mostrarListaClientes ? "Ocultar lista" : "Mostrar lista"}
                  </button>
                )}
                {filtrosCobranza.hayFiltrosActivos && (
                  <button
                    type="button"
                    className="saga-btn saga-btn-secondary finanzas-btn-sm"
                    onClick={() => {
                      filtrosCobranza.limpiarTodosLosFiltros();
                      setMostrarListaClientes(true);
                    }}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>

            <div className="saga-search">
              <i className="fas fa-search saga-text-muted" />
              <input
                type="text"
                placeholder="Buscar por nombre, teléfono, folio (CLI-...), plan activo, colonia o saldo..."
                value={filtrosCobranza.busquedaCliente}
                onFocus={() => setMostrarListaClientes(true)}
                onChange={(e) => {
                  setMostrarListaClientes(true);
                  filtrosCobranza.setBusquedaCliente(e.target.value);
                }}
              />
            </div>

            {/* Panel multi-filtro de checkboxes */}
            <div className="finanzas-filtros-grid">
              {/* Columna 1: Estado y Condición */}
              <div className="finanzas-filtros-col">
                <div className="finanzas-filtros-titulo">Estado y Condición</div>
                <div className="finanzas-filtro-lista">
                  {["ACTIVO", "SUSPENDIDO", "BAJA"].map((est) => (
                    <label key={est} className="finanzas-filtro-opcion">
                      <span className="finanzas-filtro-izq">
                        <input
                          type="checkbox"
                          checked={filtrosCobranza.estadosSeleccionados.includes(est)}
                          onChange={() =>
                            toggleEnArray(
                              filtrosCobranza.estadosSeleccionados,
                              filtrosCobranza.setEstadosSeleccionados,
                              est
                            )
                          }
                        />
                        <span>{est}</span>
                      </span>
                    </label>
                  ))}
                  <label className="finanzas-filtro-opcion">
                    <span className="finanzas-filtro-izq">
                      <input
                        type="checkbox"
                        checked={filtrosCobranza.soloConAdeudo}
                        onChange={(e) => {
                          setMostrarListaClientes(true);
                          filtrosCobranza.setSoloConAdeudo(e.target.checked);
                        }}
                      />
                      <span>Con saldo pendiente</span>
                    </span>
                  </label>
                  <label className="finanzas-filtro-opcion">
                    <span className="finanzas-filtro-izq">
                      <input
                        type="checkbox"
                        checked={filtrosCobranza.soloConTelefono}
                        onChange={(e) => {
                          setMostrarListaClientes(true);
                          filtrosCobranza.setSoloConTelefono(e.target.checked);
                        }}
                      />
                      <span>Con teléfono / WhatsApp</span>
                    </span>
                  </label>
                  <label className="finanzas-filtro-opcion">
                    <span className="finanzas-filtro-izq">
                      <input
                        type="checkbox"
                        checked={filtrosCobranza.soloMultiplesServicios}
                        onChange={(e) => {
                          setMostrarListaClientes(true);
                          filtrosCobranza.setSoloMultiplesServicios(e.target.checked);
                        }}
                      />
                      <span>2 o más servicios</span>
                    </span>
                  </label>
                  <label className="finanzas-filtro-opcion">
                    <span className="finanzas-filtro-izq">
                      <input
                        type="checkbox"
                        checked={filtrosCobranza.soloConPromesa}
                        onChange={(e) => {
                          setMostrarListaClientes(true);
                          filtrosCobranza.setSoloConPromesa(e.target.checked);
                        }}
                      />
                      <span>Con promesa activa</span>
                    </span>
                  </label>
                </div>
              </div>

              {/* Columna 2: Tipo de Servicio */}
              <div className="finanzas-filtros-col">
                <div className="finanzas-filtros-titulo">
                  Tipo de Servicio ({filtrosCobranza.tiposServicioSeleccionados.length})
                </div>
                <div className="finanzas-filtro-lista">
                  {[
                    { id: "INTERNET", label: "Internet" },
                    { id: "TELEVISION", label: "Televisión" },
                    { id: "COMBO", label: "Internet + Televisión" },
                  ].map((tipo) => (
                    <label key={tipo.id} className="finanzas-filtro-opcion">
                      <span className="finanzas-filtro-izq">
                        <input
                          type="checkbox"
                          checked={filtrosCobranza.tiposServicioSeleccionados.includes(
                            tipo.id
                          )}
                          onChange={() =>
                            toggleEnArray(
                              filtrosCobranza.tiposServicioSeleccionados,
                              filtrosCobranza.setTiposServicioSeleccionados,
                              tipo.id
                            )
                          }
                        />
                        <span>{tipo.label}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Columna 3: Planes y Precios Activos */}
              <div className="finanzas-filtros-col">
                <div className="finanzas-filtros-titulo">
                  Planes Activos ({filtrosCobranza.paquetesSeleccionados.length})
                </div>
                <div className="finanzas-filtro-lista">
                  {opcionesFiltro.paquetes.length === 0 ? (
                    <div className="finanzas-filtro-vacio">
                      Sin planes activos registrados
                    </div>
                  ) : (
                    opcionesFiltro.paquetes.map(([paq, total]) => (
                      <label key={paq} className="finanzas-filtro-opcion">
                        <span className="finanzas-filtro-izq">
                          <input
                            type="checkbox"
                            checked={filtrosCobranza.paquetesSeleccionados.includes(
                              paq
                            )}
                            onChange={() =>
                              toggleEnArray(
                                filtrosCobranza.paquetesSeleccionados,
                                filtrosCobranza.setPaquetesSeleccionados,
                                paq
                              )
                            }
                          />
                          <span>{paq}</span>
                        </span>
                        <span className="saga-text-muted">({total})</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Columna 4: Zona / Colonia (solo si existen registros reales) */}
              {opcionesFiltro.lugares.length > 0 && (
                <div className="finanzas-filtros-col">
                  <div className="finanzas-filtros-titulo">
                    Zona / Colonia ({filtrosCobranza.lugaresSeleccionados.length})
                  </div>
                  <div className="finanzas-filtro-lista">
                    {opcionesFiltro.lugares.map(([lugar, total]) => (
                      <label key={lugar} className="finanzas-filtro-opcion">
                        <span className="finanzas-filtro-izq">
                          <input
                            type="checkbox"
                            checked={filtrosCobranza.lugaresSeleccionados.includes(
                              lugar
                            )}
                            onChange={() =>
                              toggleEnArray(
                                filtrosCobranza.lugaresSeleccionados,
                                filtrosCobranza.setLugaresSeleccionados,
                                lugar
                              )
                            }
                          />
                          <span>{lugar}</span>
                        </span>
                        <span className="saga-text-muted">({total})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Resultados paginados */}
            {mostrarListaClientes && (
              <div className="finanzas-resultados-dropdown">
                {paginacionClientes.itemsPaginados.length === 0 ? (
                  <div className="finanzas-resultados-vacio">
                    Sin clientes coincidentes con los filtros aplicados.
                  </div>
                ) : (
                  <>
                    {paginacionClientes.itemsPaginados.map((cli) => {
                      const telCli = extraerTelefonoCliente(cli);
                      const ubiCli = extraerUbicacionRealCliente(cli);
                      const paquetesActivos = extraerPaquetesActivosCliente(cli);
                      const cantServicios = Math.max(
                        Number(cli.total_servicios || 0),
                        Number(cli.servicios_activos || 0),
                        paquetesActivos.length
                      );

                      return (
                        <button
                          key={cli.id}
                          type="button"
                          className="finanzas-cliente-item"
                          onClick={() => seleccionarCliente(cli)}
                        >
                          <div className="finanzas-cliente-info">
                            <div className="finanzas-cliente-nombre-fila">
                              <span className="saga-table-primary">
                                {obtenerNombreCliente(cli)}
                              </span>
                              {cantServicios >= 2 && (
                                <span className="finanzas-chip-multi">
                                  {cantServicios} servicios
                                </span>
                              )}
                            </div>
                            <div className="saga-table-secondary">
                              {cli.folio || `ID #${cli.id}`} • {cli.estado}
                              {ubiCli ? ` • ${ubiCli}` : ""}
                              {telCli ? ` • Tel: ${telCli}` : ""}
                            </div>
                            {paquetesActivos.length > 0 && (
                              <div className="finanzas-cliente-paquetes">
                                Plan(es) activo(s): {paquetesActivos.join(" + ")}
                              </div>
                            )}
                          </div>
                          <div className="finanzas-cliente-montos">
                            <div
                              className={
                                Number(cli.saldo_pendiente || 0) > 0
                                  ? "saga-text-danger finanzas-saldo-monto"
                                  : "saga-text-success finanzas-saldo-monto"
                              }
                            >
                              {formatoMoneda(cli.saldo_pendiente)}
                            </div>
                            <div className="saga-table-secondary">
                              Mensualidad: {formatoMoneda(cli.costo_mensual)}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {paginacionClientes.totalPaginas > 1 && (
                      <div className="finanzas-paginacion-bar">
                        <span className="saga-table-secondary">
                          Página {paginacionClientes.paginaActual} de{" "}
                          {paginacionClientes.totalPaginas} (
                          {paginacionClientes.totalItems} clientes)
                        </span>
                        <div className="finanzas-acciones-grupo">
                          <button
                            type="button"
                            className="saga-btn saga-btn-secondary finanzas-btn-sm"
                            disabled={paginacionClientes.paginaActual <= 1}
                            onClick={() =>
                              paginacionClientes.setPaginaActual(
                                paginacionClientes.paginaActual - 1
                              )
                            }
                          >
                            Anterior
                          </button>
                          <button
                            type="button"
                            className="saga-btn saga-btn-secondary finanzas-btn-sm"
                            disabled={
                              paginacionClientes.paginaActual >=
                              paginacionClientes.totalPaginas
                            }
                            onClick={() =>
                              paginacionClientes.setPaginaActual(
                                paginacionClientes.paginaActual + 1
                              )
                            }
                          >
                            Siguiente
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Estado de cuenta del cliente seleccionado */}
          {cargandoCuenta ? (
            <div className="saga-card finanzas-cargando-box">
              Cargando estado de cuenta...
            </div>
          ) : (
            clienteSeleccionado &&
            estadoCuenta && (
              <>
                <div className="finanzas-kpi-grid">
                  <div className="saga-card finanzas-kpi">
                    <span className="finanzas-kpi-label">CLIENTE ACTIVO</span>
                    <span className="finanzas-kpi-value finanzas-kpi-nombre">
                      {obtenerNombreCliente(clienteSeleccionado)}
                    </span>
                    <span className="saga-table-secondary">
                      {clienteSeleccionado.folio || `ID #${clienteSeleccionado.id}`} •{" "}
                      {clienteSeleccionado.estado}
                      {telefonoClienteActivo ? ` • Tel: ${telefonoClienteActivo}` : ""}
                    </span>
                    {(estadoCuenta.servicios || []).length > 0 && (
                      <span className="finanzas-kpi-servicios">
                        Servicios:{" "}
                        {estadoCuenta.servicios
                          .map(
                            (s) =>
                              `${s.plan_nombre || "Servicio"} (${
                                s.tipo_servicio_nombre || s.estado_codigo
                              })`
                          )
                          .join(" + ")}
                      </span>
                    )}
                  </div>

                  <div className="saga-card finanzas-kpi">
                    <span className="finanzas-kpi-label">SALDO EXIGIBLE</span>
                    <span
                      className={`finanzas-kpi-value ${
                        saldoExigibleCliente > 0
                          ? "saga-text-danger"
                          : "saga-text-success"
                      }`}
                    >
                      {formatoMoneda(saldoExigibleCliente)}
                    </span>
                    <span className="saga-table-secondary">
                      {cargosExigibles.length} cargo(s) pendiente(s)
                    </span>
                  </div>

                  <div className="saga-card finanzas-kpi">
                    <span className="finanzas-kpi-label">ACCIONES RÁPIDAS</span>
                    <div className="finanzas-acciones-grupo">
                      {puedeCobrar && (
                        <button
                          type="button"
                          className="saga-btn saga-btn-success"
                          disabled={!cargosExigibles.length}
                          onClick={abrirModalCobro}
                        >
                          Registrar Cobro
                        </button>
                      )}
                      {puedeCrearPromesa && (
                        <button
                          type="button"
                          className="saga-btn saga-btn-secondary"
                          disabled={!cargosExigibles.length}
                          onClick={abrirModalPromesa}
                        >
                          Promesa Pago
                        </button>
                      )}
                      {puedeCrearCargo && (
                        <button
                          type="button"
                          className="saga-btn saga-btn-primary"
                          onClick={abrirModalCargoExtra}
                        >
                          + Cargo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tabla de cargos */}
                <div className="saga-card finanzas-tabla-card">
                  <div className="finanzas-seccion-header">
                    <h4 className="finanzas-seccion-titulo">
                      Cargos del Cliente ({cargosFiltrados.length})
                    </h4>
                    <div className="finanzas-acciones-grupo">
                      <input
                        type="text"
                        className="saga-input finanzas-input-filtro"
                        placeholder="Filtrar cargos..."
                        value={busquedaCargo}
                        onChange={(e) => setBusquedaCargo(e.target.value)}
                      />
                      <select
                        className="saga-select finanzas-select-filtro"
                        value={filtroEstadoCargo}
                        onChange={(e) => setFiltroEstadoCargo(e.target.value)}
                      >
                        <option value="EXIGIBLES">Por cobrar</option>
                        <option value="TODOS">Todos</option>
                        <option value="PENDIENTE">Pendientes</option>
                        <option value="PARCIAL">Parciales</option>
                        <option value="VENCIDO">Vencidos</option>
                        <option value="PAGADO">Pagados</option>
                        <option value="CANCELADO">Cancelados</option>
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
                          <th className="saga-table-right">Saldo</th>
                          <th>Estado</th>
                          {puedeCancelarCargo && <th>Acciones</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {cargosFiltrados.length === 0 ? (
                          <tr>
                            <td
                              colSpan={puedeCancelarCargo ? 8 : 7}
                              className="saga-table-empty"
                            >
                              Sin cargos para el filtro seleccionado.
                            </td>
                          </tr>
                        ) : (
                          cargosFiltrados.map((c) => (
                            <tr key={c.id}>
                              <td className="saga-table-primary">
                                {c.folio || `#${c.id}`}
                              </td>
                              <td>{c.concepto_nombre}</td>
                              <td>{c.periodo || "—"}</td>
                              <td>{formatoFechaLegible(c.fecha_vencimiento)}</td>
                              <td className="saga-table-right">
                                {formatoMoneda(c.total)}
                              </td>
                              <td className="saga-table-right saga-table-primary">
                                {formatoMoneda(c.saldo_pendiente)}
                              </td>
                              <td>
                                <span
                                  className={`saga-badge ${badgeEstadoCargo(
                                    c.estado
                                  )}`}
                                >
                                  {c.estado}
                                </span>
                              </td>
                              {puedeCancelarCargo && (
                                <td>
                                  {c.estado === "PENDIENTE" &&
                                    Number(c.saldo_pendiente) === Number(c.total) && (
                                      <button
                                        type="button"
                                        className="saga-btn saga-btn-danger finanzas-btn-xs"
                                        onClick={() => setCargoACancelar(c)}
                                      >
                                        Cancelar
                                      </button>
                                    )}
                                </td>
                              )}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )
          )}
        </>
      )}

      {/* ===================================================== */}
      {/* TAB 2: HISTORIAL DE PAGOS                             */}
      {/* ===================================================== */}
      {tabActiva === "pagos" && (
        <div className="saga-card finanzas-tabla-card">
          <div className="finanzas-seccion-header">
            <h3 className="finanzas-seccion-titulo">
              Historial de Recibos ({pagosFiltrados.length})
            </h3>
            <div className="finanzas-acciones-grupo">
              <input
                type="text"
                className="saga-input finanzas-input-filtro"
                placeholder="Buscar folio, cliente, monto..."
                value={busquedaPago}
                onChange={(e) => setBusquedaPago(e.target.value)}
              />
              <select
                className="saga-select finanzas-select-filtro"
                value={filtroEstadoPago}
                onChange={(e) => setFiltroEstadoPago(e.target.value)}
              >
                <option value="TODOS">Todos</option>
                <option value="CONFIRMADO">Confirmados</option>
                <option value="REVERSADO">Reversados</option>
              </select>
            </div>
          </div>

          <div className="saga-table-container">
            <table className="saga-table">
              <thead>
                <tr>
                  <th>Folio</th>
                  <th>Cliente</th>
                  <th>Fecha</th>
                  <th className="saga-table-right">Total</th>
                  <th>Cajero</th>
                  <th>Estado</th>
                  {puedeReversar && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {cargandoInicial ? (
                  <tr>
                    <td
                      colSpan={puedeReversar ? 7 : 6}
                      className="saga-table-empty"
                    >
                      Cargando pagos...
                    </td>
                  </tr>
                ) : pagosFiltrados.length === 0 ? (
                  <tr>
                    <td
                      colSpan={puedeReversar ? 7 : 6}
                      className="saga-table-empty"
                    >
                      Sin pagos registrados.
                    </td>
                  </tr>
                ) : (
                  pagosFiltrados.map((p) => (
                    <tr key={p.id}>
                      <td className="saga-table-primary">{p.folio}</td>
                      <td>{p.cliente_nombre || `Cliente #${p.cliente_id}`}</td>
                      <td>{formatoFechaLegible(p.fecha_pago)}</td>
                      <td className="saga-table-right saga-table-primary">
                        {formatoMoneda(p.total)}
                      </td>
                      <td>{p.cajero_nombre || "—"}</td>
                      <td>
                        <span
                          className={`saga-badge ${
                            p.estado === "CONFIRMADO"
                              ? "saga-badge-success"
                              : "saga-badge-danger"
                          }`}
                        >
                          {p.estado}
                        </span>
                      </td>
                      {puedeReversar && (
                        <td>
                          {p.estado === "CONFIRMADO" && (
                            <button
                              type="button"
                              className="saga-btn saga-btn-danger finanzas-btn-xs"
                              onClick={() => {
                                setMotivoReverso("");
                                setPagoAReversar(p);
                              }}
                            >
                              Reversar
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* TAB 3: PROMESAS DE PAGO                               */}
      {/* ===================================================== */}
      {tabActiva === "promesas" && (
        <div className="saga-card finanzas-tabla-card">
          <div className="finanzas-seccion-header">
            <h3 className="finanzas-seccion-titulo">
              Promesas de Pago ({promesasFiltradas.length})
            </h3>
            <div className="finanzas-acciones-grupo">
              <input
                type="text"
                className="saga-input finanzas-input-filtro"
                placeholder="Buscar por servicio, motivo, monto..."
                value={busquedaPromesa}
                onChange={(e) => setBusquedaPromesa(e.target.value)}
              />
              <select
                className="saga-select finanzas-select-filtro"
                value={filtroEstadoPromesa}
                onChange={(e) => setFiltroEstadoPromesa(e.target.value)}
              >
                <option value="TODOS">Todos</option>
                <option value="PENDIENTE">Pendientes</option>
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
                  <th>Servicio</th>
                  <th>Fecha Límite</th>
                  <th className="saga-table-right">Monto</th>
                  <th>Motivo</th>
                  <th>Estado</th>
                  {puedeAutorizarPromesa && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {promesasFiltradas.length === 0 ? (
                  <tr>
                    <td
                      colSpan={puedeAutorizarPromesa ? 7 : 6}
                      className="saga-table-empty"
                    >
                      Sin promesas registradas.
                    </td>
                  </tr>
                ) : (
                  promesasFiltradas.map((pr) => (
                    <tr key={pr.id}>
                      <td className="saga-table-primary">#{pr.id}</td>
                      <td>Servicio #{pr.servicio_id}</td>
                      <td>{formatoFechaLegible(pr.fecha_limite)}</td>
                      <td className="saga-table-right">
                        {formatoMoneda(pr.monto_comprometido)}
                      </td>
                      <td>{pr.motivo || "—"}</td>
                      <td>
                        <span
                          className={`saga-badge ${badgeEstadoPromesa(pr.estado)}`}
                        >
                          {pr.estado}
                        </span>
                      </td>
                      {puedeAutorizarPromesa && (
                        <td>
                          {pr.estado === "PENDIENTE" && (
                            <div className="saga-table-actions">
                              <button
                                type="button"
                                className="saga-btn saga-btn-success finanzas-btn-xs"
                                onClick={() =>
                                  handleAccionPromesa(pr.id, "autorizar")
                                }
                              >
                                Autorizar
                              </button>
                              <button
                                type="button"
                                className="saga-btn saga-btn-danger finanzas-btn-xs"
                                onClick={() =>
                                  handleAccionPromesa(pr.id, "rechazar")
                                }
                              >
                                Rechazar
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* MODALES                                               */}
      {/* ===================================================== */}
      <ModalCobro
        abierto={modalCobroAbierto}
        onCerrar={() => setModalCobroAbierto(false)}
        nombreCliente={obtenerNombreCliente(clienteSeleccionado)}
        coloniaVerificada={extraerUbicacionRealCliente(clienteSeleccionado)}
        telefonoVerificado={telefonoClienteActivo}
        errorModalCobro={errorModalCobro}
        cargosExigibles={cargosExigibles}
        cargosSeleccionados={cargosSeleccionados}
        onToggleCargo={handleToggleCargo}
        onActualizarMontoCargo={handleActualizarMontoCargo}
        totalSeleccionadoCobro={totalSeleccionadoCobro}
        detallesPago={detallesPago}
        metodosPago={contexto.metodos_pago}
        onIgualarMonto={handleIgualarMonto}
        onAgregarFilaMetodo={() =>
          setDetallesPago((prev) => [
            ...prev,
            { metodo_pago_id: "", monto: "", referencia: "" },
          ])
        }
        onActualizarDetalleMetodo={(idx, campo, valor) =>
          setDetallesPago((prev) =>
            prev.map((d, i) => (i === idx ? { ...d, [campo]: valor } : d))
          )
        }
        onEliminarDetalleMetodo={(idx) =>
          setDetallesPago((prev) => prev.filter((_, i) => i !== idx))
        }
        diferenciaCobro={diferenciaCobro}
        totalMetodosCobro={totalMetodosCobro}
        observacionesPago={observacionesPago}
        onChangeObservaciones={setObservacionesPago}
        onReiniciar={abrirModalCobro}
        procesandoPago={procesandoPago}
        onConfirmar={handleConfirmarCobro}
      />

      <ModalPromesa
        abierto={modalPromesaAbierto}
        onCerrar={() => setModalPromesaAbierto(false)}
        servicios={estadoCuenta?.servicios || []}
        cargosExigibles={cargosExigibles}
        formPromesa={formPromesa}
        setFormPromesa={setFormPromesa}
        porcentajeAbono={porcentajeAbono}
        onAplicarPorcentaje={handleAplicarPorcentajePromesa}
        errorModal={errorModalPromesa}
        procesando={procesandoPromesa}
        onSubmit={handleGuardarPromesa}
      />

      {/* Modal: Nuevo Cargo Extra */}
      {modalCargoAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-md">
            <div className="saga-modal-header">
              <h3 className="saga-modal-title">Registrar Cargo Extra</h3>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalCargoAbierto(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleGuardarCargoExtra}>
              <div className="saga-modal-body">
                {errorModalCargo && (
                  <div className="saga-form-error finanzas-mb-12">
                    {errorModalCargo}
                  </div>
                )}
                <div className="saga-form-row">
                  <div className="saga-form-group">
                    <label>Concepto *</label>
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
                      <option value="">Selecciona...</option>
                      {contexto.conceptos_cobro.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="saga-form-group">
                    <label>Servicio (opcional)</label>
                    <select
                      className="saga-select"
                      value={formCargo.servicio_id}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, servicio_id: e.target.value })
                      }
                    >
                      <option value="">General del cliente</option>
                      {(estadoCuenta?.servicios || []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo_servicio || s.folio} —{" "}
                          {s.plan_nombre || s.nombre_servicio || "Servicio"}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="saga-form-grid-3">
                  <div className="saga-form-group">
                    <label>Periodo (YYYY-MM)</label>
                    <input
                      type="text"
                      className="saga-input"
                      value={formCargo.periodo}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, periodo: e.target.value })
                      }
                    />
                  </div>
                  <div className="saga-form-group">
                    <label>Vencimiento *</label>
                    <input
                      type="date"
                      className="saga-input"
                      min={hoyISO()}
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
                  <div className="saga-form-group">
                    <label>Subtotal *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      className="saga-input"
                      value={formCargo.subtotal}
                      onChange={(e) =>
                        setFormCargo({ ...formCargo, subtotal: e.target.value })
                      }
                      required
                    />
                  </div>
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
                  {guardandoCargo ? "Guardando..." : "Guardar Cargo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Generar Mensualidades */}
      {modalMensualidadesAbierto && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <h3 className="saga-modal-title">Generar Mensualidades</h3>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setModalMensualidadesAbierto(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleGenerarMensualidades}>
              <div className="saga-modal-body">
                <div className="saga-form-info finanzas-mb-12">
                  Genera de forma idempotente los cargos mensuales de los
                  servicios activos sin duplicar periodos existentes.
                </div>
                <div className="saga-form-group finanzas-mb-0">
                  <label>Periodo (YYYY-MM) *</label>
                  <input
                    type="month"
                    className="saga-input"
                    value={periodoGenerar}
                    onChange={(e) => setPeriodoGenerar(e.target.value)}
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
                  {generandoMensualidades ? "Generando..." : "Generar Lote"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación: Reverso de Pago */}
      {pagoAReversar && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <h3 className="saga-modal-title">
                Reversar Recibo {pagoAReversar.folio || ""}
              </h3>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setPagoAReversar(null)}
              >
                ×
              </button>
            </div>
            <div className="saga-modal-body">
              <div className="saga-form-warning finanzas-mb-12">
                Esta acción devolverá el saldo pendiente a los cargos cubiertos
                y registrará el movimiento en auditoría.
              </div>
              <div className="saga-form-group finanzas-mb-0">
                <label>Motivo obligatorio del reverso *</label>
                <input
                  type="text"
                  className="saga-input"
                  placeholder="Ej. Error de captura en monto o método"
                  value={motivoReverso}
                  onChange={(e) => setMotivoReverso(e.target.value)}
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
              <button
                type="button"
                className="saga-btn saga-btn-danger"
                disabled={procesandoReverso}
                onClick={confirmarReversoPago}
              >
                {procesandoReverso ? "Procesando..." : "Confirmar Reverso"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmación: Cancelar Cargo */}
      {cargoACancelar && (
        <div className="saga-modal-overlay">
          <div className="saga-modal saga-modal-sm">
            <div className="saga-modal-header">
              <h3 className="saga-modal-title">
                Cancelar Cargo {cargoACancelar.folio || ""}
              </h3>
              <button
                type="button"
                className="saga-btn-close"
                onClick={() => setCargoACancelar(null)}
              >
                ×
              </button>
            </div>
            <div className="saga-modal-body">
              <p className="finanzas-modal-texto">
                ¿Deseas cancelar el cargo{" "}
                <strong>"{cargoACancelar.concepto_nombre || ""}"</strong> por{" "}
                <strong>{formatoMoneda(cargoACancelar.total)}</strong>?
              </p>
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
                type="button"
                className="saga-btn saga-btn-danger"
                disabled={procesandoCancelacion}
                onClick={confirmarCancelarCargo}
              >
                {procesandoCancelacion ? "Cancelando..." : "Sí, cancelar cargo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}