/* eslint-disable react-hooks/immutability */
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import Sidebar from "../../componentes/Layout/Sidebar";
import Topbar from "../../componentes/Layout/Topbar";
import StatCard from "../../Componentes/dashboard/StatCard";
import Clientes from "../Clientes/Clientes";
import Plantillas from "../Plantillas/Plantillas";
import Usuarios from "../Usuarios/Usuarios";
import RolesPermisos from "../RolesPermisos/RolesPermisos";
import Planes from "../Planes/Planes";
import Empleados from "../Empleados/Empleados";
import Sesiones from "../Sesiones/Sesiones";
import DatosEmpresa from "../Configuracion/DatosEmpresa";
import CortesMasivos from "../CortesMasivos/CortesMasivos";
import "./Dashboard.css";
function Dashboard({ onLogout, usuario }) {
  // Las autorizaciones se calculan desde las props reactivas de App.jsx.
  const permisos = Array.isArray(usuario?.permisos) ? usuario.permisos : [];
  const roles = Array.isArray(usuario?.roles) ? usuario.roles : [];
  const tienePermiso = (...claves) =>
    claves.some((clave) => permisos.includes(clave));
  const esAdministrador = roles.some((rol) =>
    ["ADMINISTRADOR", "SUPERADMIN"].includes(
      typeof rol === "string" ? rol : rol?.codigo,
    ),
  );
  const puedeAcceder = (pagina) => {
    switch (pagina) {
      case "usuarios":
        return tienePermiso("usuarios.ver");
      case "roles":
      case "roles-permisos":
        return tienePermiso("roles.administrar");
      case "sesiones":
        return esAdministrador;
      case "clientes":
        return tienePermiso(
          "clientes.ver",
          "clientes.crear",
          "clientes.editar",
        );
      case "finanzas":
        return tienePermiso(
          "pagos.ver",
          "pagos.registrar",
          "pagos.reversar",
          "cargos.ver",
          "promesas.crear",
        );
      case "inventario":
        return tienePermiso("inventario.ver", "inventario.modificar");
      case "configuracion-empresa":
        return tienePermiso("configuracion.ver");
      case "empleados":
      case "planes":
      case "cortes-masivos":
        return tienePermiso("cortes.simular");
      case "plantillas":
        return esAdministrador;
      default:
        return pagina === "dashboard";
    }
  };

  const [menuAbierto, setMenuAbierto] = useState(false);
  const [paginaActual, setPaginaActual] = useState("dashboard");
  // La vista se desmonta en el mismo render en que se revoca el permiso.
  // No esperamos al efecto ni a una recarga del navegador.
  const paginaVisible = puedeAcceder(paginaActual) ? paginaActual : "dashboard";

  useEffect(() => {
    if (paginaActual !== paginaVisible) {
      setPaginaActual("dashboard");
      setMenuAbierto(false);
      setHayCambiosSinGuardar(false);
      setModalCambiosAbierto(false);
      setAccionPendiente(null);
    }
  }, [paginaActual, paginaVisible]);

  // ==========================================
  // CAMBIOS SIN GUARDAR
  // ==========================================
  const [hayCambiosSinGuardar, setHayCambiosSinGuardar] = useState(false);
  // ==========================================
  // MODAL DE CAMBIOS SIN GUARDAR
  // ==========================================
  const [modalCambiosAbierto, setModalCambiosAbierto] = useState(false);
  // Acción que se ejecutará si el usuario
  // decide descartar los cambios.
  const [accionPendiente, setAccionPendiente] = useState(null);
  // ==========================================
  // PROTEGER RECARGA / CIERRE DE PESTAÑA
  // ==========================================
  useEffect(() => {
    const protegerSalidaNavegador = (e) => {
      if (!hayCambiosSinGuardar) {
        return;
      }
      e.preventDefault();
      // Los navegadores muestran su propio
      // mensaje de confirmación.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", protegerSalidaNavegador);
    return () => {
      window.removeEventListener("beforeunload", protegerSalidaNavegador);
    };
  }, [hayCambiosSinGuardar]);
  // ==========================================
  // SOLICITAR UNA SALIDA
  // ==========================================
  const solicitarSalida = (accion) => {
    // Si no existen cambios,
    // ejecutamos inmediatamente.
    if (!hayCambiosSinGuardar) {
      accion();
      return;
    }
    // Guardamos temporalmente qué acción
    // quería realizar el usuario.
    setAccionPendiente(() => accion);
    setModalCambiosAbierto(true);
  };
  // ==========================================
  // SEGUIR EDITANDO
  // ==========================================
  const seguirEditando = () => {
    setModalCambiosAbierto(false);
    setAccionPendiente(null);
  };
  // ==========================================
  // DESCARTAR CAMBIOS Y CONTINUAR
  // ==========================================
  const descartarYContinuar = () => {
    const accion = accionPendiente;
    // Primero quitamos la protección global.
    setHayCambiosSinGuardar(false);
    setModalCambiosAbierto(false);
    setAccionPendiente(null);
    // Después ejecutamos la navegación
    // o el cierre de sesión pendiente.
    if (typeof accion === "function") {
      accion();
    }
  };
  // ==========================================
  // NAVEGAR ENTRE MÓDULOS
  // ==========================================
  const navegar = (pagina) => {
    if (!puedeAcceder(pagina)) return;
    // Si pulsa la página donde ya está,
    // solamente cerramos el menú móvil.
    if (pagina === paginaActual) {
      setMenuAbierto(false);
      return;
    }
    solicitarSalida(() => {
      setPaginaActual(pagina);
      setMenuAbierto(false);
    });
  };
  // ==========================================
  // CERRAR SESIÓN CON PROTECCIÓN
  // ==========================================
  const manejarCerrarSesion = () => {
    solicitarSalida(async () => {
      setMenuAbierto(false);
      await onLogout();
    });
  };
  return (
    <div className="dashboard-layout">
      {/* ======================================
                MENÚ LATERAL
            ====================================== */}
      <Sidebar
        abierto={menuAbierto}
        onLogout={manejarCerrarSesion}
        onNavigate={navegar}
        paginaActual={paginaVisible}
      />
      {/* ======================================
                OVERLAY MÓVIL
            ====================================== */}
      {menuAbierto && (
        <div
          className="sidebar-overlay"
          onClick={() => setMenuAbierto(false)}
        ></div>
      )}
      {/* ======================================
                CONTENIDO GENERAL
            ====================================== */}
      <div className="dashboard-main">
        {/* ==================================
                    TOPBAR
                ================================== */}
        <Topbar
          abrirMenu={() => setMenuAbierto(true)}
          paginaActual={paginaVisible}
          onLogout={manejarCerrarSesion}
        />
        {/* ==================================
                    CONTENIDO PRINCIPAL
                ================================== */}
        <main className="dashboard-content">
          {paginaVisible === "clientes" ? (
            <Clientes />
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
            <DatosEmpresa
              puedeEditar={tienePermiso("configuracion.empresa")}
              onCambiosPendientes={setHayCambiosSinGuardar}
            />
          ) : paginaVisible === "cortes-masivos" ? (
            <CortesMasivos />
          ) : (
            /* ==================================
                           DASHBOARD PRINCIPAL
                        ================================== */
            <>
              <section className="dashboard-welcome">
                <div>
                  <span>Panel principal</span>
                  <h2>¡Bienvenido, Administrador!</h2>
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
                  valor="218"
                  descripcion="Clientes registrados"
                  icono="fas fa-users"
                />
                <StatCard
                  titulo="Pagos del mes"
                  valor="184"
                  descripcion="Pagos registrados"
                  icono="fas fa-money-bill-wave"
                />
                <StatCard
                  titulo="Ingresos del mes"
                  valor="$42,850"
                  descripcion="Ingresos registrados"
                  icono="fas fa-chart-line"
                />
                <StatCard
                  titulo="Clientes con adeudo"
                  valor="34"
                  descripcion="Requieren seguimiento"
                  icono="fas fa-triangle-exclamation"
                />
              </section>
            </>
          )}
        </main>
      </div>
      {/* ======================================
                MODAL GLOBAL:
                CAMBIOS SIN GUARDAR
            ====================================== */}
      {modalCambiosAbierto && (
        <div className="cambios-modal-overlay" role="presentation">
          <div
            className="cambios-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cambios-modal-titulo"
          >
            {/* ICONO */}
            <div className="cambios-modal-icono">
              <i className="fas fa-triangle-exclamation"></i>
            </div>
            {/* CONTENIDO */}
            <div className="cambios-modal-contenido">
              <h2 id="cambios-modal-titulo">Cambios sin guardar</h2>
              <p>Tienes cambios que todavía no has guardado.</p>
              <span>
                Si sales de esta sección, los cambios realizados se perderán.
              </span>
            </div>
            {/* BOTONES */}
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
