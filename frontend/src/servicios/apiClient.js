import { API_URL } from "./api.js";

const baseApi = String(API_URL || "").replace(/\/+$/, "");
export const PREFIJO_API = baseApi.endsWith("/api") ? baseApi : `${baseApi}/api`;

function obtenerTokenSesion() {
  return (
    sessionStorage.getItem("saga_token") ||
    localStorage.getItem("saga_token") ||
    ""
  );
}

export async function apiRequest(ruta, opciones = {}) {
  const token = obtenerTokenSesion();
  const { headers: headersExtra, body, ...restoOpciones } = opciones;
  const esFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const headers = {
    ...(esFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headersExtra || {}),
  };

  const rutaNormalizada = ruta.startsWith("/") ? ruta : `/${ruta}`;
  const res = await fetch(`${PREFIJO_API}${rutaNormalizada}`, {
    credentials: "include",
    ...restoOpciones,
    headers,
    body,
  });

  const contentType = res.headers.get("content-type") || "";
  const texto = await res.text();

  let data = null;
  if (contentType.includes("application/json") && texto) {
    try {
      data = JSON.parse(texto);
    } catch {
      throw new Error(`JSON inválido desde ${rutaNormalizada} (HTTP ${res.status})`);
    }
  } else if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al consultar ${rutaNormalizada}`);
  }

  if (!res.ok || data?.ok === false) {
    const error = new Error(data?.mensaje || `Error HTTP ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data ?? {};
}