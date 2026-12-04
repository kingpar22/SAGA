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

export function normalizarDigitos(valor) {
  return String(valor || "").replace(/\D/g, "");
}

export function extraerTelefonoCliente(c) {
  if (!c || typeof c !== "object") return "";
  const candidato =
    c.telefono ||
    c.whatsapp ||
    c.telefono_principal ||
    c.telefono_contacto ||
    c.celular ||
    c.movil ||
    c.tel ||
    "";
  const str = String(candidato).trim();
  if (!str || ["null", "undefined", "n/a", "s/n", "-"].includes(str.toLowerCase())) {
    return "";
  }
  return str;
}

export function extraerUbicacionRealCliente(c) {
  if (!c || typeof c !== "object") return "";
  const candidato = c.colonia || c.zona_nombre || c.localidad || c.ciudad || "";
  const str = String(candidato).trim();
  if (
    !str ||
    ["sin zona", "sin colonia", "n/a", "null", "undefined", "-"].includes(
      str.toLowerCase()
    )
  ) {
    return "";
  }
  return str;
}

export function extraerPaquetesActivosCliente(c) {
  if (!c || typeof c !== "object") return [];
  const raw = c.paquetes_activos || "";
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  return String(raw)
    .split("|")
    .map((v) => v.trim())
    .filter(Boolean);
}

export function extraerTiposServicioCliente(c) {
  if (!c || typeof c !== "object") return [];
  const raw = String(c.tipos_servicio || "").toUpperCase();
  const paquetes = extraerPaquetesActivosCliente(c).join(" ").toUpperCase();
  const combinado = `${raw} ${paquetes}`;

  const tipos = new Set();
  if (/\bINTERNET\b|\bFIBRA\b|\bMBPS\b|\bMEGAS\b|\bWIFI\b/.test(combinado)) {
    tipos.add("INTERNET");
  }
  if (/\bTV\b|\bCATV\b|\bIPTV\b|TELEVISI[OÓ]N|CABLE/.test(combinado)) {
    tipos.add("TELEVISION");
  }
  return Array.from(tipos);
}

function textoBusquedaCliente(c) {
  const costoNum = Number(c.costo_mensual || 0);
  const saldoNum = Number(c.saldo_pendiente || 0);
  const telRaw = extraerTelefonoCliente(c);
  const telDigitos = normalizarDigitos(telRaw);
  const waDigitos = normalizarDigitos(c.whatsapp);
  const paquetes = extraerPaquetesActivosCliente(c).join(" ");
  const tipos = extraerTiposServicioCliente(c).join(" ");
  const ubi = extraerUbicacionRealCliente(c);

  return [
    c.id,
    c.folio,
    c.codigo_cliente,
    obtenerNombreCliente(c),
    paquetes,
    tipos,
    ubi,
    c.estado,
    telRaw,
    telDigitos,
    c.whatsapp,
    waDigitos,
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
  const [tiposServicioSeleccionados, setTiposServicioSeleccionados] = useState([]);
  const [paquetesSeleccionados, setPaquetesSeleccionados] = useState([]);
  const [soloConAdeudo, setSoloConAdeudo] = useState(false);
  const [soloMultiplesServicios, setSoloMultiplesServicios] = useState(false);
  const [soloConPromesa, setSoloConPromesa] = useState(false);
  const [soloConTelefono, setSoloConTelefono] = useState(false);

  const hayFiltrosActivos =
    busquedaCliente.trim() !== "" ||
    lugaresSeleccionados.length > 0 ||
    estadosSeleccionados.length > 0 ||
    tiposServicioSeleccionados.length > 0 ||
    paquetesSeleccionados.length > 0 ||
    soloConAdeudo ||
    soloMultiplesServicios ||
    soloConPromesa ||
    soloConTelefono;

  const clientesFiltrados = useMemo(() => {
    const terminos = busquedaCliente
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return clientesLista.filter((c) => {
      if (lugaresSeleccionados.length > 0) {
        const ubiCli = extraerUbicacionRealCliente(c).toLowerCase();
        if (!ubiCli) return false;
        const coincideLugar = lugaresSeleccionados.some((clave) => {
          const limpio = clave.replace(/^col\.?\s*/i, "").trim().toLowerCase();
          return limpio && ubiCli.includes(limpio);
        });
        if (!coincideLugar) return false;
      }

      if (estadosSeleccionados.length > 0) {
        const estadoCli = String(c.estado || "").trim().toUpperCase();
        const coincideEstado = estadosSeleccionados.some((est) => {
          if (est === "SUSPENDIDO") {
            return estadoCli === "SUSPENDIDO" || estadoCli === "INACTIVO";
          }
          return estadoCli === est;
        });
        if (!coincideEstado) return false;
      }

      if (tiposServicioSeleccionados.length > 0) {
        const tiposCli = extraerTiposServicioCliente(c);
        const coincideTipo = tiposServicioSeleccionados.some((tipo) => {
          if (tipo === "COMBO") {
            return tiposCli.includes("INTERNET") && tiposCli.includes("TELEVISION");
          }
          return tiposCli.includes(tipo);
        });
        if (!coincideTipo) return false;
      }

      if (paquetesSeleccionados.length > 0) {
        const paquetesCli = extraerPaquetesActivosCliente(c);
        const coincidePaquete = paquetesSeleccionados.some((paq) =>
          paquetesCli.includes(paq)
        );
        if (!coincidePaquete) return false;
      }

      if (soloConAdeudo && Number(c.saldo_pendiente || 0) <= 0) return false;

      if (soloMultiplesServicios) {
        const cantServicios = Math.max(
          Number(c.total_servicios || 0),
          Number(c.servicios_activos || 0),
          extraerPaquetesActivosCliente(c).length
        );
        if (cantServicios < 2) return false;
      }

      if (soloConPromesa && Number(c.tiene_promesa_activa || 0) !== 1) return false;

      if (soloConTelefono) {
        const tieneTel =
          normalizarDigitos(extraerTelefonoCliente(c)).length > 0 ||
          normalizarDigitos(c.whatsapp).length > 0;
        if (!tieneTel) return false;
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
    lugaresSeleccionados,
    estadosSeleccionados,
    tiposServicioSeleccionados,
    paquetesSeleccionados,
    soloConAdeudo,
    soloMultiplesServicios,
    soloConPromesa,
    soloConTelefono,
  ]);

  const limpiarTodosLosFiltros = () => {
    setBusquedaCliente("");
    setLugaresSeleccionados([]);
    setEstadosSeleccionados([]);
    setTiposServicioSeleccionados([]);
    setPaquetesSeleccionados([]);
    setSoloConAdeudo(false);
    setSoloMultiplesServicios(false);
    setSoloConPromesa(false);
    setSoloConTelefono(false);
  };

  return {
    busquedaCliente,
    setBusquedaCliente,
    lugaresSeleccionados,
    setLugaresSeleccionados,
    estadosSeleccionados,
    setEstadosSeleccionados,
    tiposServicioSeleccionados,
    setTiposServicioSeleccionados,
    paquetesSeleccionados,
    setPaquetesSeleccionados,
    soloConAdeudo,
    setSoloConAdeudo,
    soloMultiplesServicios,
    setSoloMultiplesServicios,
    soloConPromesa,
    setSoloConPromesa,
    soloConTelefono,
    setSoloConTelefono,
    hayFiltrosActivos,
    clientesFiltrados,
    limpiarTodosLosFiltros,
  };
}