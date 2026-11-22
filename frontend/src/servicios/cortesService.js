
import { API_URL } from "./api";

// ==========================================
// SAGA V3 - SIMULACIÓN DE CORTES MASIVOS
// SOLO LECTURA - SIN MIKROTIK
// ==========================================

export async function consultarSimulacionCortes({
  limite = 100,
  desplazamiento = 0,
} = {}) {
  const token = sessionStorage.getItem("saga_token");

  if (!token) {
    throw new Error(
      "No existe una sesión activa. Inicia sesión nuevamente."
    );
  }

  const parametros = new URLSearchParams({
    limite: String(limite),
    desplazamiento: String(desplazamiento),
  });

  const respuesta = await fetch(
    `${API_URL}/cortes/simulacion?${parametros.toString()}`,
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const datos = await respuesta.json().catch(() => null);

  if (respuesta.status === 401) {
    throw new Error(
      "La sesión expiró. Vuelve a iniciar sesión."
    );
  }

  if (respuesta.status === 403) {
    throw new Error(
      "No tienes permiso para consultar la simulación de cortes."
    );
  }

  if (!respuesta.ok) {
    throw new Error(
      datos?.mensaje ||
        `Error HTTP ${respuesta.status}`
    );
  }

  if (!datos?.ok) {
    throw new Error(
      datos?.mensaje ||
        "La simulación no devolvió un resultado válido."
    );
  }

  return datos;
}

