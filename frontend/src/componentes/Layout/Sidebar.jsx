
/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useState } from "react";
import "./Sidebar.css";
import LogoutConfirm from "./LogoutConfirm.jsx";

function Sidebar({
  abierto,
  onLogout,
  onNavigate,
  paginaActual,
}) {
  const [submenuAbierto, setSubmenuAbierto] =
    useState("");

  const [confirmarSalida, setConfirmarSalida] =
    useState(false);

  // ==========================================
  // IDENTIFICAR GRUPO DE LA PÁGINA
  // ==========================================
  const grupoDePagina = (pagina) => {
    if (
      ["usuarios", "roles-permisos", "sesiones"].includes(
        pagina
      )
    ) {
      return "usuarios";
    }

    if (pagina === "configuracion-empresa") {
      return "configuracion";
    }

    return pagina;
  };

  // ==========================================
  // CONTROL DE SUBMENÚS
  // ==========================================
  const gruposConSubmenu = [
    "clientes",
    "finanzas",
    "usuarios",
    "empleados",
    "inventario",
    "planes",
  ];

  useEffect(() => {
    const grupo = grupoDePagina(paginaActual);

    setSubmenuAbierto(
      gruposConSubmenu.includes(grupo)
        ? grupo
        : ""
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paginaActual]);

  const navegar = (pagina) => {
    const grupo = grupoDePagina(pagina);

    // Mantener abierto el grupo correspondiente.
    setSubmenuAbierto(
      gruposConSubmenu.includes(grupo)
        ? grupo
        : ""
    );

    onNavigate(pagina);
  };

  const alternar = (nombre) => {
    setSubmenuAbierto((actual) =>
      actual === nombre ? "" : nombre
    );
  };

  // ==========================================
  // USUARIO Y PERMISOS
  // ==========================================
  let usuario = {};

  try {
    usuario = JSON.parse(
      sessionStorage.getItem("saga_usuario") || "{}"
    );
  } catch {
    // Sesión no disponible.
  }

  const permisos = Array.isArray(usuario.permisos)
    ? usuario.permisos
    : [];

  const roles = Array.isArray(usuario.roles)
    ? usuario.roles
    : [];

  const esAdministrador = roles.some((rol) =>
    ["ADMINISTRADOR", "SUPERADMIN"].includes(
      typeof rol === "string"
        ? rol
        : rol?.codigo
    )
  );

  const tiene = (...claves) =>
    claves.some((clave) => permisos.includes(clave));

  // ==========================================
  // MENÚ PRINCIPAL DE SAGA V3
  // ==========================================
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
      visible: tiene(
        "clientes.ver",
        "clientes.crear",
        "clientes.editar"
      ),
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
        "promesas.crear"
      ),
      sub: "Gestión financiera",
      subIcono: "fa-receipt",
    },

    // ======================================
    // NUEVO MÓDULO: CORTES MASIVOS
    // ======================================
    {
      grupo: "PRINCIPAL",
      pagina: "cortes-masivos",
      titulo: "Cortes masivos",
      icono: "fa-scissors",
      visible: tiene("cortes.simular"),
    },

    // ======================================
    // ADMINISTRACIÓN DE USUARIOS
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "usuarios",
      titulo: "Usuarios",
      icono: "fa-user-shield",
      visible:
        tiene(
          "usuarios.ver",
          "usuarios.crear",
          "usuarios.editar",
          "usuarios.estado",
          "usuarios.password",
          "usuarios.eliminar",
          "roles.administrar"
        ) || esAdministrador,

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
            "usuarios.eliminar"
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

    // ======================================
    // EMPLEADOS
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "empleados",
      titulo: "Empleados",
      icono: "fa-hard-hat",
      visible: esAdministrador,
      sub: "Gestión de empleados",
      subIcono: "fa-list",
    },

    // ======================================
    // INVENTARIO
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "inventario",
      titulo: "Inventario",
      icono: "fa-boxes-stacked",
      visible: tiene(
        "inventario.ver",
        "inventario.modificar"
      ),
      sub: "Gestión de inventario",
      subIcono: "fa-box",
    },

    // ======================================
    // PLANES
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "planes",
      titulo: "Planes",
      icono: "fa-wifi",
      visible: esAdministrador,
      sub: "Gestión de planes",
      subIcono: "fa-list",
    },

    // ======================================
    // PLANTILLAS
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "plantillas",
      titulo: "Plantillas",
      icono: "fa-file-alt",
      visible: esAdministrador,
    },

    // ======================================
    // CONFIGURACIÓN DEL SISTEMA
    // ======================================
    {
      grupo: "ADMINISTRACIÓN",
      pagina: "configuracion",
      titulo: "Configuración del Sistema",
      icono: "fa-cog",
      visible: tiene("configuracion.ver"),

      opciones: [
        {
          pagina: "configuracion-empresa",
          titulo: "Datos de la Empresa",
          icono: "fa-building",
          visible: tiene("configuracion.ver"),
        },
      ],
    },
  ];

  // ==========================================
  // RENDERIZAR MENÚ LATERAL
  // ==========================================
  let ultimoGrupo = "";

  return (
    <>
      <aside
        className={`sidebar ${abierto ? "open" : ""}`}
      >
        {/* LOGOTIPO */}
        <button
          type="button"
          className="sidebar-logo"
          onClick={() => navegar("dashboard")}
          title="Ir al dashboard"
        >
          <h2>S.A.G.A</h2>
          <span>Sistema de administración</span>
        </button>

        {/* MENÚ */}
        <nav className="sidebar-menu">
          {menu
            .filter((item) => item.visible)
            .map((item) => {
              const encabezado =
                ultimoGrupo !== item.grupo;

              ultimoGrupo = item.grupo;

              const expandido =
                submenuAbierto === item.pagina;

              const activo =
                paginaActual === item.pagina ||
                (
                  item.opciones &&
                  item.opciones.some(
                    (opcion) =>
                      opcion.pagina === paginaActual
                  )
                );

              const tieneSubmenu = Boolean(
                item.sub || item.opciones
              );

              return (
                <div key={item.pagina}>
                  {/* ENCABEZADO DE GRUPO */}
                  {encabezado && (
                    <p className="menu-title">
                      {item.grupo}
                    </p>
                  )}

                  <div className="menu-group">
                    {/* BOTÓN PRINCIPAL */}
                    <button
                      type="button"
                      className={
                        `menu-item menu-toggle ${
                          expandido || activo
                            ? "active"
                            : ""
                        }`
                      }
                      onClick={() =>
                        tieneSubmenu
                          ? alternar(item.pagina)
                          : navegar(item.pagina)
                      }
                      aria-expanded={
                        tieneSubmenu
                          ? expandido
                          : undefined
                      }
                    >
                      <i
                        className={`fas ${item.icono}`}
                      />

                      <span>{item.titulo}</span>

                      {tieneSubmenu && (
                        <i
                          className={
                            `fas fa-chevron-down submenu-arrow ${
                              expandido
                                ? "rotated"
                                : ""
                            }`
                          }
                        />
                      )}
                    </button>

                    {/* SUBMENÚ */}
                    {tieneSubmenu && expandido && (
                      <div className="submenu">
                        {item.opciones ? (
                          item.opciones
                            .filter(
                              (opcion) => opcion.visible
                            )
                            .map((opcion) => (
                              <button
                                key={opcion.pagina}
                                type="button"
                                className={
                                  `submenu-item ${
                                    paginaActual ===
                                    opcion.pagina
                                      ? "active"
                                      : ""
                                  }`
                                }
                                onClick={() =>
                                  navegar(opcion.pagina)
                                }
                              >
                                <i
                                  className={
                                    `fas ${opcion.icono}`
                                  }
                                />

                                <span>
                                  {opcion.titulo}
                                </span>
                              </button>
                            ))
                        ) : (
                          <button
                            type="button"
                            className={
                              `submenu-item ${
                                paginaActual ===
                                item.pagina
                                  ? "active"
                                  : ""
                              }`
                            }
                            onClick={() =>
                              navegar(item.pagina)
                            }
                          >
                            <i
                              className={
                                `fas ${item.subIcono}`
                              }
                            />

                            <span>
                              {item.sub}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
        </nav>

        {/* CERRAR SESIÓN */}
        <div className="sidebar-footer">
          <button
            type="button"
            className="logout-button"
            onClick={() =>
              setConfirmarSalida(true)
            }
          >
            <i className="fas fa-sign-out-alt" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* CONFIRMACIÓN DE CIERRE DE SESIÓN */}
      <LogoutConfirm
        abierto={confirmarSalida}
        onCancelar={() =>
          setConfirmarSalida(false)
        }
        onConfirmar={() => {
          setConfirmarSalida(false);
          onLogout?.();
        }}
      />
    </>
  );
}

export default Sidebar;
