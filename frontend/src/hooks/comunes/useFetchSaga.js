/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";

export function useFetchSaga(ruta, { inmediato = true, inicial = null } = {}) {
  const [data, setData] = useState(inicial);
  const [cargando, setCargando] = useState(Boolean(inmediato));
  const [error, setError] = useState(null);

  const ejecutar = useCallback(
    async (rutaOverride = ruta, opciones = {}) => {
      setCargando(true);
      setError(null);
      try {
        const res = await apiRequest(rutaOverride, opciones);
        setData(res);
        return res;
      } catch (err) {
        setError(err.message || "Error al consultar datos");
        throw err;
      } finally {
        setCargando(false);
      }
    },
    [ruta]
  );

  useEffect(() => {
    if (inmediato && ruta) {
      ejecutar(ruta).catch(() => {});
    }
  }, [inmediato, ruta, ejecutar]);

  return { data, setData, cargando, error, setError, recargar: ejecutar };
}