import { useMemo, useState } from "react";

export function useFiltrosClientes(clientes = [], porPagina = 10) {
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("");
  const [plan, setPlan] = useState("");
  const [tipoPersona, setTipoPersona] = useState("");
  const [pagina, setPagina] = useState(1);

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

  return {
    busqueda,
    setBusqueda,
    estado,
    setEstado,
    plan,
    setPlan,
    tipoPersona,
    setTipoPersona,
    pagina,
    setPagina,
    planesDisponibles,
    clientesFiltrados,
    totalPaginas,
    paginaSegura,
    inicio,
    clientesPagina,
    limpiarFiltros,
  };
}