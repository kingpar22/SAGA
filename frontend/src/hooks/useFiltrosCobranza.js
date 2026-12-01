import { useMemo, useState } from "react";

export function obtenerNombreCliente(c) {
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

function textoUbicacionCliente(c) {
  return [c.colonia, c.zona_nombre, c.localidad, c.ciudad]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function textoBusquedaCliente(c) {
  const costoNum = Number(c.costo_mensual || 0);
  const saldoNum = Number(c.saldo_pendiente || 0);
  return [
    c.id,
    c.folio,
    c.codigo_cliente,
    obtenerNombreCliente(c),
    c.plan_nombre,
    c.colonia,
    c.zona_nombre,
    c.localidad,
    c.ciudad,
    c.estado,
    costoNum > 0 ? `${costoNum} ${costoNum.toFixed(2)} $${costoNum}` : "",
    saldoNum > 0 ? `${saldoNum} ${saldoNum.toFixed(2)} $${saldoNum}` : "",
  ]
    .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
    .join(" ")
    .toLowerCase();
}

export function useFiltrosCobranza(clientesLista = []) {
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const [lugaresSeleccionados, setLugaresSeleccionados] = useState([]);
  const [estadosSeleccionados, setEstadosSeleccionados] = useState([]);
  const [costosSeleccionados, setCostosSeleccionados] = useState([]);
  const [diasCorteSeleccionados, setDiasCorteSeleccionados] = useState([]);
  const [soloConAdeudo, setSoloConAdeudo] = useState(false);
  const [soloMultiplesServicios, setSoloMultiplesServicios] = useState(false);
  const [soloConPromesa, setSoloConPromesa] = useState(false);

  const hayFiltrosActivos =
    busquedaCliente.trim() !== "" ||
    lugaresSeleccionados.length > 0 ||
    estadosSeleccionados.length > 0 ||
    costosSeleccionados.length > 0 ||
    diasCorteSeleccionados.length > 0 ||
    soloConAdeudo ||
    soloMultiplesServicios ||
    soloConPromesa;

  const clientesFiltrados = useMemo(() => {
    if (!hayFiltrosActivos) return [];

    const terminos = busquedaCliente
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return clientesLista.filter((c) => {
      if (lugaresSeleccionados.length > 0) {
        const textoUbi = textoUbicacionCliente(c);
        const coincideLugar = lugaresSeleccionados.some((clave) => {
          const limpio = clave.replace(/^col\.?\s*/i, "").trim().toLowerCase();
          return limpio && textoUbi.includes(limpio);
        });
        if (!coincideLugar) return false;
      }

      if (estadosSeleccionados.length > 0) {
        const estadoCli = String(c.estado || "").trim().toUpperCase();
        if (!estadosSeleccionados.includes(estadoCli)) return false;
      }

      if (costosSeleccionados.length > 0) {
        const costoNum = Number(c.costo_mensual || 0);
        const costoKey = costoNum > 0 ? costoNum.toFixed(2) : null;
        if (!costoKey || !costosSeleccionados.includes(costoKey)) return false;
      }

      if (diasCorteSeleccionados.length > 0) {
        const dia = Number(c.dia_corte || 0);
        if (!diasCorteSeleccionados.includes(dia)) return false;
      }

      if (soloConAdeudo && Number(c.saldo_pendiente || 0) <= 0) return false;
      if (soloMultiplesServicios && Number(c.total_servicios || 0) < 2) return false;
      if (soloConPromesa && Number(c.tiene_promesa_activa || 0) !== 1) return false;

      if (terminos.length > 0) {
        const texto = textoBusquedaCliente(c);
        if (!terminos.every((t) => texto.includes(t))) return false;
      }

      return true;
    });
  }, [
    clientesLista,
    hayFiltrosActivos,
    busquedaCliente,
    lugaresSeleccionados,
    estadosSeleccionados,
    costosSeleccionados,
    diasCorteSeleccionados,
    soloConAdeudo,
    soloMultiplesServicios,
    soloConPromesa,
  ]);

  const limpiarTodosLosFiltros = () => {
    setBusquedaCliente("");
    setLugaresSeleccionados([]);
    setEstadosSeleccionados([]);
    setCostosSeleccionados([]);
    setDiasCorteSeleccionados([]);
    setSoloConAdeudo(false);
    setSoloMultiplesServicios(false);
    setSoloConPromesa(false);
  };

  return {
    busquedaCliente,
    setBusquedaCliente,
    lugaresSeleccionados,
    setLugaresSeleccionados,
    estadosSeleccionados,
    setEstadosSeleccionados,
    costosSeleccionados,
    setCostosSeleccionados,
    diasCorteSeleccionados,
    setDiasCorteSeleccionados,
    soloConAdeudo,
    setSoloConAdeudo,
    soloMultiplesServicios,
    setSoloMultiplesServicios,
    soloConPromesa,
    setSoloConPromesa,
    hayFiltrosActivos,
    clientesFiltrados,
    limpiarTodosLosFiltros,
  };
}