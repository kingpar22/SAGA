import { useCallback, useMemo } from "react";

export function usePermisos() {
  const usuario = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
    } catch {
      return {};
    }
  }, []);

  const esAdmin = useMemo(() => {
    const roles = Array.isArray(usuario.roles) ? usuario.roles : [];
    const rolUnico = String(usuario.rol || usuario.role || "").toUpperCase();
    if (["ADMIN", "ADMINISTRADOR", "SUPERADMIN"].includes(rolUnico)) return true;

    return roles.some((r) =>
      ["ADMIN", "ADMINISTRADOR", "SUPERADMIN"].includes(
        String(typeof r === "string" ? r : r?.codigo || "").toUpperCase()
      )
    );
  }, [usuario]);

  const puede = useCallback(
    (permiso) => {
      if (esAdmin) return true;
      const permisos = Array.isArray(usuario.permisos) ? usuario.permisos : [];
      return permisos.includes(permiso);
    },
    [esAdmin, usuario]
  );

  return { usuario, esAdmin, puede };
}