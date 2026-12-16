/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import "./Sidebar.css";
import LogoutConfirm from "./LogoutConfirm.jsx";

const ROLES_SUPERADMIN = ["SUPERADMIN"];
const ROLES_ADMIN = ["ADMIN", "ADMINISTRADOR", "SUPERADMIN"];
const GRUPOS_CON_SUBMENU = [
  "clientes",
  "finanzas",
  "usuarios",
  "empleados",
  "inventario",
  "planes",
];

function grupoDePagina(pagina) {
  if (["usuarios", "roles-permisos", "sesiones"].includes(pagina)) {
    return "usuarios";
  }
  return pagina;
}

function Sidebar({ abierto, onLogout, onNavigate, paginaActual }) {
  const [submenuAbierto, setSubmenuAbierto] = useState("");
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  useEffect(() => {
    const grupo = grupoDePagina(paginaActual);
    setSubmenuAbierto(GRUPOS_CON_SUBMENU.includes(grupo) ? grupo : "");
  }, [paginaActual]);

  const navegar = (pagina) => {
    const grupo = grupoDePagina(pagina);
    setSubmenuAbierto(GRUPOS_CON_SUBMENU.includes(grupo) ? grupo : "");
    onNavigate(pagina);
  };

  const alternar = (nombre) => {
    setSubmenuAbierto((actual) => (actual === nombre ? "" : nombre));
  };

  let usuario = {};
  try {
    usuario = JSON.parse(sessionStorage.getItem("saga_usuario") || "{}");
  } catch {
    // Sesión no disponible.
  }

  const permisos = Array.isArray(usuario.permisos) ? usuario.permisos : [];
  const roles = Array.isArray(usuario.roles) ? usuario.roles : [];

  const rolCodigo = (rol) =>
    String(typeof rol === "string" ? rol : rol?.codigo || "").toUpperCase();

  const esSuperadmin = roles.some((rol) =>
    ROLES_SUPERADMIN.includes(rolCodigo(rol)),
  );
  const esAdministrador = roles.some((rol) =>
    ROLES_ADMIN.includes(rolCodigo(rol)),
  );

  const tiene = (...claves) =>
    esSuperadmin || claves.some((clave) => permisos.includes(clave));

  const menu = [
    {
      grupo: "PRINCIPAL",
      pagina: "dashboard",
      titulo: "Dashboard",
      icono: "fa-chart-pie",
      visible: true,
    },
    {
      grupo: "PRINCIPAL",
      pagina: "clientes",
      titulo: "Clientes",
      icono: "fa-users",
      visible: tiene("clientes.ver", "clientes.crear", "clientes.editar"),
      sub: "Consultar clientes",
      subIcono: "fa-list",
    },
    {
      grupo: "PRINCIPAL",
      pagina: "finanzas",
      titulo: "Finanzas",
      icono: "fa-money-bill-wave",
      visible: tiene(
        "pagos.ver",
        "pagos.registrar",
        "pagos.reversar",
        "cargos.ver",
        "cargos.crear",
        "cargos.cancelar",
        "promesas.crear",
      ),
      sub: "Gestión financiera",
      subIcono: "fa-receipt",
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "usuarios",
      titulo: "Usuarios",
      icono: "fa-user-shield",
      visible: tiene(
        "usuarios.ver",
        "usuarios.crear",
        "usuarios.editar",
        "usuarios.estado",
        "usuarios.password",
        "usuarios.eliminar",
        "roles.administrar",
      ),
      opciones: [
        {
          pagina: "usuarios",
          titulo: "Administración de usuarios",
          icono: "fa-user-shield",
          visible: tiene(
            "usuarios.ver",
            "usuarios.crear",
            "usuarios.editar",
            "usuarios.estado",
            "usuarios.password",
            "usuarios.eliminar",
          ),
        },
        {
          pagina: "roles-permisos",
          titulo: "Roles y permisos",
          icono: "fa-user-lock",
          visible: tiene("roles.administrar"),
        },
        {
          pagina: "sesiones",
          titulo: "Control de sesiones",
          icono: "fa-shield-halved",
          visible: esAdministrador,
        },
      ],
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "empleados",
      titulo: "Empleados",
      icono: "fa-hard-hat",
      visible: esAdministrador,
      sub: "Gestión de empleados",
      subIcono: "fa-list",
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "inventario",
      titulo: "Inventario",
      icono: "fa-boxes-stacked",
      visible: tiene("inventario.ver", "inventario.modificar"),
      sub: "Gestión de inventario",
      subIcono: "fa-box",
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "planes",
      titulo: "Planes",
      icono: "fa-wifi",
      visible: tiene(
        "planes.ver",
        "planes.crear",
        "planes.editar",
        "planes.estado",
      ),
      sub: "Gestión de planes",
      subIcono: "fa-list",
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "plantillas",
      titulo: "Plantillas",
      icono: "fa-file-alt",
      visible: esAdministrador,
    },
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "configuracion-empresa",
      titulo: "Configuración del Sistema",
      icono: "fa-cog",
      visible: tiene("configuracion.ver"),
    },
  ];

  let ultimoGrupo = "";

  return (
    <>
      <aside className={`sidebar ${abierto ? "open" : ""}`}>
        <button
          type="button"
          className="sidebar-logo"
          onClick={() => navegar("dashboard")}
          title="Ir al dashboard"
        >
          <h2>S.A.G.A</h2>
          <span>Sistema de administración</span>
        </button>

        <nav className="sidebar-menu">
          {menu
            .filter((item) => item.visible)
            .map((item) => {
              const encabezado = ultimoGrupo !== item.grupo;
              ultimoGrupo = item.grupo;

              const expandido = submenuAbierto === item.pagina;
              const activo =
                paginaActual === item.pagina ||
                (item.opciones &&
                  item.opciones.some(
                    (opcion) => opcion.pagina === paginaActual,
                  ));
              const tieneSubmenu = Boolean(item.sub || item.opciones);

              return (
                <div key={item.pagina}>
                  {encabezado && <p className="menu-title">{item.grupo}</p>}

                  <div className="menu-group">
                    <button
                      type="button"
                      className={`menu-item menu-toggle ${
                        expandido || activo ? "active" : ""
                      }`}
                      onClick={() =>
                        tieneSubmenu
                          ? alternar(item.pagina)
                          : navegar(item.pagina)
                      }
                      aria-expanded={tieneSubmenu ? expandido : undefined}
                    >
                      <i className={`fas ${item.icono}`} />
                      <span>{item.titulo}</span>
                      {tieneSubmenu && (
                        <i
                          className={`fas fa-chevron-down submenu-arrow ${
                            expandido ? "rotated" : ""
                          }`}
                        />
                      )}
                    </button>

                    {tieneSubmenu && expandido && (
                      <div className="submenu">
                        {item.opciones ? (
                          item.opciones
                            .filter((opcion) => opcion.visible)
                            .map((opcion) => (
                              <button
                                key={opcion.pagina}
                                type="button"
                                className={`submenu-item ${
                                  paginaActual === opcion.pagina ? "active" : ""
                                }`}
                                onClick={() => navegar(opcion.pagina)}
                              >
                                <i className={`fas ${opcion.icono}`} />
                                <span>{opcion.titulo}</span>
                              </button>
                            ))
                        ) : (
                          <button
                            type="button"
                            className={`submenu-item ${
                              paginaActual === item.pagina ? "active" : ""
                            }`}
                            onClick={() => navegar(item.pagina)}
                          >
                            <i className={`fas ${item.subIcono}`} />
                            <span>{item.sub}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="logout-button"
            onClick={() => setConfirmarSalida(true)}
          >
            <i className="fas fa-sign-out-alt" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      <LogoutConfirm
        abierto={confirmarSalida}
        onCancelar={() => setConfirmarSalida(false)}
        onConfirmar={() => {
          setConfirmarSalida(false);
          onLogout?.();
        }}
      />
    </>
  );
}

export default Sidebar;