/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import Sidebar from "../../componentes/Layout/Sidebar";
import Topbar from "../../componentes/Layout/Topbar";
import StatCard from "../../componentes/dashboard/StatCard.jsx";
import { API_URL } from "../../servicios/api.js";
import Clientes from "../Clientes/Clientes";
import Finanzas from "../Finanzas/Finanzas";
import Inventario from "../Inventario/Inventario";
import Plantillas from "../Plantillas/Plantillas";
import Usuarios from "../Usuarios/Usuarios";
import RolesPermisos from "../RolesPermisos/RolesPermisos";
import Planes from "../Planes/Planes";
import Empleados from "../Empleados/Empleados";
import Sesiones from "../Sesiones/Sesiones";
import ConfiguracionGeneral from "../Configuracion/ConfiguracionGeneral";
import "./Dashboard.css";

const ROLES_ADMIN = ["ADMIN", "ADMINISTRADOR", "SUPERADMIN"];

function formatoMoneda(valor) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(Number(valor || 0));
}

function Dashboard({ onLogout, usuario }) {
  const permisos = Array.isArray(usuario?.permisos) ? usuario.permisos : [];
  const roles = Array.isArray(usuario?.roles) ? usuario.roles : [];

  const tienePermiso = (...claves) =>
    claves.some((clave) => permisos.includes(clave));

  const esAdministrador = roles.some((rol) =>
    ROLES_ADMIN.includes(typeof rol === "string" ? rol : rol?.codigo),
  );

  const puedeAcceder = (pagina) => {
    switch (pagina) {
      case "usuarios":
        return tienePermiso("usuarios.ver") || esAdministrador;
      case "roles":
      case "roles-permisos":
        return tienePermiso("roles.administrar") || esAdministrador;
      case "sesiones":
        return esAdministrador;
      case "clientes":
        return (
          tienePermiso("clientes.ver", "clientes.crear", "clientes.editar") ||
          esAdministrador
        );
      case "finanzas":
        return (
          tienePermiso(
            "pagos.ver",
            "pagos.registrar",
            "pagos.reversar",
            "cargos.ver",
            "cargos.crear",
            "cargos.cancelar",
            "promesas.crear",
          ) || esAdministrador
        );
      case "inventario":
        return (
          tienePermiso("inventario.ver", "inventario.modificar") || esAdministrador
        );
      case "configuracion-empresa":
        return tienePermiso("configuracion.ver") || esAdministrador;
      case "empleados":
      case "planes":
        return tienePermiso("cortes.simular") || esAdministrador;
      case "plantillas":
        return esAdministrador;
      default:
        return pagina === "dashboard";
    }
  };

  const [menuAbierto, setMenuAbierto] = useState(false);
  const [paginaActual, setPaginaActual] = useState("dashboard");
  const paginaVisible = puedeAcceder(paginaActual) ? paginaActual : "dashboard";

  const [hayCambiosSinGuardar, setHayCambiosSinGuardar] = useState(false);
  const [modalCambiosAbierto, setModalCambiosAbierto] = useState(false);
  const [accionPendiente, setAccionPendiente] = useState(null);

  const [kpis, setKpis] = useState(null);
  const [cargandoKpis, setCargandoKpis] = useState(false);

  useEffect(() => {
    if (paginaActual !== paginaVisible) {
      setPaginaActual("dashboard");
      setMenuAbierto(false);
      setHayCambiosSinGuardar(false);
      setModalCambiosAbierto(false);
      setAccionPendiente(null);
    }
  }, [paginaActual, paginaVisible]);

  useEffect(() => {
    if (paginaVisible !== "dashboard") return;
    const token = sessionStorage.getItem("saga_token");
    if (!token) return;

    let cancelado = false;
    setCargandoKpis(true);

    const baseApi = String(API_URL || "").replace(/\/+$/, "");
    const prefijo = baseApi.endsWith("/api") ? baseApi : `${baseApi}/api`;

    fetch(`${prefijo}/finanzas/resumen-dashboard`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelado && data?.ok) {
          setKpis(data.kpis);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          console.error("Error cargando KPIs del dashboard:", err);
        }
      })
      .finally(() => {
        if (!cancelado) setCargandoKpis(false);
      });

    return () => {
      cancelado = true;
    };
  }, [paginaVisible]);

  useEffect(() => {
    const protegerSalidaNavegador = (e) => {
      if (!hayCambiosSinGuardar) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", protegerSalidaNavegador);
    return () => {
      window.removeEventListener("beforeunload", protegerSalidaNavegador);
    };
  }, [hayCambiosSinGuardar]);

  const solicitarSalida = (accion) => {
    if (!hayCambiosSinGuardar) {
      accion();
      return;
    }
    setAccionPendiente(() => accion);
    setModalCambiosAbierto(true);
  };

  const seguirEditando = () => {
    setModalCambiosAbierto(false);
    setAccionPendiente(null);
  };

  const descartarYContinuar = () => {
    const accion = accionPendiente;
    setHayCambiosSinGuardar(false);
    setModalCambiosAbierto(false);
    setAccionPendiente(null);
    if (typeof accion === "function") {
      accion();
    }
  };

  const navegar = (pagina) => {
    if (!puedeAcceder(pagina)) return;
    if (pagina === paginaActual) {
      setMenuAbierto(false);
      return;
    }
    solicitarSalida(() => {
      setPaginaActual(pagina);
      setMenuAbierto(false);
    });
  };

  const manejarCerrarSesion = () => {
    solicitarSalida(async () => {
      setMenuAbierto(false);
      await onLogout();
    });
  };

  const nombreUsuario =
    usuario?.nombre || usuario?.username || "Administrador";

  return (
    <div className="dashboard-layout">
      <Sidebar
        abierto={menuAbierto}
        onLogout={manejarCerrarSesion}
        onNavigate={navegar}
        paginaActual={paginaVisible}
      />

      {menuAbierto && (
        <div
          className="sidebar-overlay"
          onClick={() => setMenuAbierto(false)}
        ></div>
      )}

      <div className="dashboard-main">
        <Topbar
          abrirMenu={() => setMenuAbierto(true)}
          paginaActual={paginaVisible}
          onLogout={manejarCerrarSesion}
        />

        <main className="dashboard-content">
          {paginaVisible === "clientes" ? (
            <Clientes />
          ) : paginaVisible === "finanzas" ? (
            <Finanzas />
          ) : paginaVisible === "inventario" ? (
            <Inventario />
          ) : paginaVisible === "plantillas" ? (
            <Plantillas />
          ) : paginaVisible === "usuarios" ? (
            <Usuarios />
          ) : paginaVisible === "roles-permisos" ||
            paginaVisible === "roles" ? (
            <RolesPermisos onCambiosPendientes={setHayCambiosSinGuardar} />
          ) : paginaVisible === "planes" ? (
            <Planes />
          ) : paginaVisible === "sesiones" ? (
            <Sesiones />
          ) : paginaVisible === "empleados" ? (
            <Empleados />
          ) : paginaVisible === "configuracion-empresa" ? (
            <ConfiguracionGeneral
              usuario={usuario}
              onCambiosPendientes={setHayCambiosSinGuardar}
            />
          ) : (
            <>
              <section className="dashboard-welcome">
                <div>
                  <span>Panel principal</span>
                  <h2>¡Bienvenido, {nombreUsuario}!</h2>
                  <p>
                    Consulta y administra la información de S.A.G.A. desde un
                    solo lugar.
                  </p>
                </div>
                <i className="fas fa-chart-line"></i>
              </section>
              <section className="stats-grid">
                <StatCard
                  titulo="Clientes activos"
                  valor={
                    cargandoKpis && !kpis
                      ? "..."
                      : String(kpis?.clientes_activos ?? 0)
                  }
                  descripcion={
                    kpis
                      ? `De ${kpis.total_clientes} registrados (${kpis.clientes_suspendidos} suspendidos)`
                      : "Clientes registrados"
                  }
                  icono="fas fa-users"
                />
                <StatCard
                  titulo="Cobros de hoy"
                  valor={
                    cargandoKpis && !kpis
                      ? "..."
                      : String(kpis?.pagos_hoy ?? 0)
                  }
                  descripcion={
                    kpis
                      ? `${kpis.promesas_vigentes} promesa(s) vigente(s)`
                      : "Pagos confirmados hoy"
                  }
                  icono="fas fa-money-bill-wave"
                />
                <StatCard
                  titulo="Ingresos de hoy"
                  valor={
                    cargandoKpis && !kpis
                      ? "..."
                      : formatoMoneda(kpis?.total_cobrado_hoy)
                  }
                  descripcion="Recaudado en el día"
                  icono="fas fa-chart-line"
                />
                <StatCard
                  titulo="Saldo exigible"
                  valor={
                    cargandoKpis && !kpis
                      ? "..."
                      : formatoMoneda(kpis?.saldo_exigible_total)
                  }
                  descripcion={
                    kpis
                      ? `${kpis.cargos_vencidos} cargo(s) vencido(s)`
                      : "Cargos por cobrar"
                  }
                  icono="fas fa-triangle-exclamation"
                />
              </section>
            </>
          )}
        </main>
      </div>

      {modalCambiosAbierto && (
        <div className="cambios-modal-overlay" role="presentation">
          <div
            className="cambios-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cambios-modal-titulo"
          >
            <div className="cambios-modal-icono">
              <i className="fas fa-triangle-exclamation"></i>
            </div>
            <div className="cambios-modal-contenido">
              <h2 id="cambios-modal-titulo">Cambios sin guardar</h2>
              <p>Tienes cambios que todavía no has guardado.</p>
              <span>
                Si sales de esta sección, los cambios realizados se perderán.
              </span>
            </div>
            <div className="cambios-modal-acciones">
              <button
                type="button"
                className="cambios-modal-seguir"
                onClick={seguirEditando}
              >
                Seguir editando
              </button>
              <button
                type="button"
                className="cambios-modal-descartar"
                onClick={descartarYContinuar}
              >
                <i className="fas fa-arrow-right-from-bracket"></i>
                Descartar y salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;