/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";

export function usePaginacion(items = [], tamanoPagina = 12, dependenciasReset = []) {
  const [paginaActual, setPaginaActual] = useState(1);

  useEffect(() => {
    setPaginaActual(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependenciasReset);

  const totalPaginas = Math.max(1, Math.ceil(items.length / tamanoPagina));
  const paginaSegura = Math.min(paginaActual, totalPaginas);

  const itemsPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * tamanoPagina;
    return items.slice(inicio, inicio + tamanoPagina);
  }, [items, paginaSegura, tamanoPagina]);

  return {
    paginaActual: paginaSegura,
    setPaginaActual,
    totalPaginas,
    itemsPaginados,
    totalItems: items.length,
  };
}
