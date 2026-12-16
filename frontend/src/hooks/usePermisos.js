import { useCallback, useMemo } from "react";

export function esUsuarioSuperadmin(usuario) {
  if (!usuario || typeof usuario !== "object") return false;

  const directo = String(
    usuario.rol_codigo || usuario.rol || usuario.role || ""
  )
    .trim()
    .toUpperCase();
  if (directo === "SUPERADMIN") return true;

  if (typeof usuario.roles === "string") {
    return usuario.roles
      .split(",")
      .map((r) => r.trim().toUpperCase())
      .includes("SUPERADMIN");
  }

  if (Array.isArray(usuario.roles)) {
    return usuario.roles.some((rol) => {
      const codigo =
        typeof rol === "string"
          ? rol
          : rol?.codigo || rol?.nombre || rol?.rol || "";
      return String(codigo).trim().toUpperCase() === "SUPERADMIN";
    });
  }

  return false;
}

export function usePermisos() {
  const usuario = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
    } catch {
      return {};
    }
  }, []);

  const esSuperadmin = useMemo(() => esUsuarioSuperadmin(usuario), [usuario]);

  const esAdmin = useMemo(() => {
    if (esSuperadmin) return true;
    const roles = Array.isArray(usuario.roles) ? usuario.roles : [];
    const rolUnico = String(usuario.rol || usuario.role || "").toUpperCase();
    if (["ADMIN", "ADMINISTRADOR", "SUPERADMIN"].includes(rolUnico)) return true;

    return roles.some((r) =>
      ["ADMIN", "ADMINISTRADOR", "SUPERADMIN"].includes(
        String(typeof r === "string" ? r : r?.codigo || "").toUpperCase()
      )
    );
  }, [esSuperadmin, usuario]);

  const puede = useCallback(
    (permiso) => {
      if (esAdmin) return true;
      const permisos = Array.isArray(usuario.permisos) ? usuario.permisos : [];
      return permisos.includes(permiso);
    },
    [esAdmin, usuario]
  );

  return { usuario, esAdmin, esSuperadmin, puede };
}