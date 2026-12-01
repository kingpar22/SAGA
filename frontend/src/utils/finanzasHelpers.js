export function formatoMoneda(valor, moneda = "MXN") {
  const num = Number(valor || 0);
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: moneda,
    minimumFractionDigits: 2,
  }).format(num);
}

export function formatoFechaLegible(valor) {
  if (!valor) return "—";
  const str = String(valor);
  const soloFecha = str.includes("T") ? str.split("T")[0] : str.split(" ")[0];
  const partes = soloFecha.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return str;
}

export function periodoActualISO() {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

export function fechaHoyMasDias(dias = 5) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export function fechaHoyMasMeses(meses = 6) {
  const fecha = new Date();
  fecha.setMonth(fecha.getMonth() + meses);
  return fecha.toISOString().slice(0, 10);
}

export function variantesMonto(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num) || num <= 0) return [];
  const fijo = num.toFixed(2);
  const sinCeros = String(num);
  return [num, fijo, sinCeros, `$${fijo}`, `$${sinCeros}`];
}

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

export function detectarTipoServicioTexto(texto = "") {
  const t = String(texto || "").toLowerCase();
  const tieneTv = /\btv\b|televisi[oó]n|television|cable|catv|iptv|canales/.test(t);
  const tieneInternet = /internet|fibra|ftth|mbps|megas|\bmega\b|\bmegas\b|wifi|banda\s*ancha|datos/.test(t);

  if (tieneTv && tieneInternet) return "COMBO";
  if (tieneTv) return "TV";
  if (tieneInternet) return "INTERNET";
  return "";
}

export function badgeEstadoCargo(estado) {
  const map = {
    PAGADO: "saga-badge-success",
    VENCIDO: "saga-badge-danger",
    PARCIAL: "saga-badge-warning",
    PENDIENTE: "saga-badge-info",
    CANCELADO: "saga-badge-inactive",
  };
  return map[estado] || "saga-badge-inactive";
}

export function badgeEstadoPromesa(estado) {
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