import { useCallback, useState } from "react";
import { ejecutarValidacion } from "../../utils/validadores.js";

export function useFormSaga(valoresIniciales) {
  const [valores, setValores] = useState(valoresIniciales);
  const [errores, setErrores] = useState({});

  const setCampo = useCallback((campo, valor) => {
    setValores((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => {
      if (!prev[campo]) return prev;
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  }, []);

  const validar = useCallback((esquema) => {
    const { valido, errores: nuevosErrores } = ejecutarValidacion(esquema);
    setErrores(nuevosErrores);
    return valido;
  }, []);

  const resetForm = useCallback(
    (nuevosValores = valoresIniciales) => {
      setValores(nuevosValores);
      setErrores({});
    },
    [valoresIniciales]
  );

  return {
    valores,
    setValores,
    errores,
    setErrores,
    setCampo,
    validar,
    resetForm,
  };
}