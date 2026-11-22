import { useEffect, useMemo, useState } from "react";
import { API_URL } from "../../servicios/api.js";
import "./RolesPermisos.css";
function RolesPermisos({ onCambiosPendientes }) {
    const [roles, setRoles] = useState([]);
    const [rolSeleccionado, setRolSeleccionado] =
        useState("");
    const [todosPermisos, setTodosPermisos] =
        useState([]);
    const [
        permisosSeleccionados,
        setPermisosSeleccionados
    ] = useState([]);
    const [
        permisosOriginales,
        setPermisosOriginales
    ] = useState([]);
    const [busqueda, setBusqueda] =
        useState("");
    const [cargando, setCargando] =
        useState(true);
    const [error, setError] =
        useState("");
    const [
        cargandoPermisos,
        setCargandoPermisos
    ] = useState(false);
    const [
        errorPermisos,
        setErrorPermisos
    ] = useState("");
    const [guardando, setGuardando] =
        useState(false);
    const [mensaje, setMensaje] =
        useState("");
    const [
        errorGuardado,
        setErrorGuardado
    ] = useState("");
    // ==========================================
    // OCULTAR MENSAJE DE ÉXITO
    // AUTOMÁTICAMENTE
    // ==========================================
    useEffect(() => {
        if (!mensaje) {
            return;
        }
        const temporizador = setTimeout(() => {
            setMensaje("");
        }, 3000);
        return () => {
            clearTimeout(temporizador);
        };
    }, [mensaje]);
    // ==========================================
    // CARGAR ROLES Y TODOS LOS PERMISOS
    // ==========================================
    useEffect(() => {
        const cargarDatos = async () => {
            try {
                setCargando(true);
                setError("");
                const token =
                    sessionStorage.getItem(
                        "saga_token"
                    );
                // ======================================
                // CARGAR ROLES
                // ======================================
                const respuestaRoles =
                    await fetch(
                        `${API_URL}/roles`,
                        {
                            method: "GET",
                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );
                const datosRoles =
                    await respuestaRoles.json();
                if (!respuestaRoles.ok) {
                    throw new Error(
                        datosRoles.mensaje ||
                        "No fue posible obtener los roles"
                    );
                }
                setRoles(
                    datosRoles.roles || []
                );
                // ======================================
                // CARGAR PERMISOS
                // ======================================
                const respuestaPermisos =
                    await fetch(
                        `${API_URL}/roles/permisos`,
                        {
                            method: "GET",
                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );
                const datosPermisos =
                    await respuestaPermisos.json();
                if (!respuestaPermisos.ok) {
                    throw new Error(
                        datosPermisos.mensaje ||
                        "No fue posible obtener los permisos"
                    );
                }
                setTodosPermisos(
                    datosPermisos.permisos || []
                );
            } catch (error) {
                console.error(
                    "Error cargando roles y permisos:",
                    error
                );
                setError(
                    error.message
                );
            } finally {
                setCargando(false);
            }
        };
        cargarDatos();
    }, []);
    // ==========================================
    // CARGAR PERMISOS DE UN ROL
    // ==========================================
    const cargarPermisosRol =
        async (rolId) => {
            if (!rolId) {
                return;
            }
            try {
                setCargandoPermisos(true);
                setErrorPermisos("");
                const token =
                    sessionStorage.getItem(
                        "saga_token"
                    );
                const respuesta =
                    await fetch(
                        `${API_URL}/roles/${rolId}/permisos`,
                        {
                            method: "GET",
                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No fue posible obtener los permisos del rol"
                    );
                }
                const ids =
                    (datos.permisos || []).map(
                        (permiso) =>
                            Number(permiso.id)
                    );
                setPermisosSeleccionados(
                    ids
                );
                setPermisosOriginales(
                    ids
                );
            } catch (error) {
                console.error(
                    "Error cargando permisos:",
                    error
                );
                setErrorPermisos(
                    error.message
                );
            } finally {
                setCargandoPermisos(false);
            }
        };
    // ==========================================
    // SELECCIONAR ROL
    // ==========================================
    const manejarSeleccionRol =
        async (e) => {
            const nuevoRolId =
                e.target.value;
            // ======================================
            // SI HAY CAMBIOS SIN GUARDAR
            // PEDIR CONFIRMACIÓN
            // ======================================
            if (
                hayCambios &&
                nuevoRolId !== rolSeleccionado
            ) {
                const confirmar =
                    window.confirm(
                        "Tienes cambios sin guardar.\n\n" +
                        "Si cambias de rol, estos cambios se perderán.\n\n" +
                        "¿Deseas descartarlos y continuar?"
                    );
                if (!confirmar) {
                    // El select permanece
                    // visualmente en el rol actual.
                    return;
                }
            }
            setRolSeleccionado(
                nuevoRolId
            );
            setPermisosSeleccionados(
                []
            );
            setPermisosOriginales(
                []
            );
            setBusqueda("");
            setMensaje("");
            setErrorGuardado("");
            setErrorPermisos("");
            if (!nuevoRolId) {
                return;
            }
            await cargarPermisosRol(
                nuevoRolId
            );
        };
    // ==========================================
    // COMPROBAR SI ESTÁ ASIGNADO
    // ==========================================
    const tienePermiso = (id) => {
        return permisosSeleccionados.includes(
            Number(id)
        );
    };
    // ==========================================
    // PERMISO RESERVADO
    // ==========================================
    const esReservado = (permiso) => {
        return (
            permiso.codigo ===
            "roles.administrar"
        );
    };
    // ==========================================
    // MARCAR / DESMARCAR
    // ==========================================
    const cambiarPermiso =
        (permiso) => {
            if (
                guardando ||
                esReservado(permiso)
            ) {
                return;
            }
            const id =
                Number(
                    permiso.id
                );
            setMensaje("");
            setErrorGuardado("");
            setPermisosSeleccionados(
                (actuales) => {
                    if (
                        actuales.includes(id)
                    ) {
                        return actuales.filter(
                            (permisoId) =>
                                permisoId !== id
                        );
                    }
                    return [
                        ...actuales,
                        id
                    ];
                }
            );
        };
    // ==========================================
    // NORMALIZAR LISTA
    // ==========================================
    const normalizar = (lista) => {
        return [...lista]
            .map(Number)
            .sort(
                (a, b) =>
                    a - b
            )
            .join(",");
    };
    // ==========================================
    // DETECTAR CAMBIOS
    // ==========================================
    const hayCambios =
        normalizar(
            permisosSeleccionados
        ) !==
        normalizar(
            permisosOriginales
        );
    // ==========================================
    // INFORMAR AL DASHBOARD SI EXISTEN
    // CAMBIOS SIN GUARDAR
    // ==========================================
    useEffect(() => {

        if (typeof onCambiosPendientes === "function") {
            onCambiosPendientes(hayCambios);
        }

    }, [hayCambios, onCambiosPendientes]);
    // ==========================================
// LIMPIAR ESTADO GLOBAL AL SALIR
// ==========================================
useEffect(() => {

    return () => {

        if (typeof onCambiosPendientes === "function") {
            onCambiosPendientes(false);
        }

    };

}, [onCambiosPendientes]);  
    // ==========================================
    // CANCELAR CAMBIOS
    // ==========================================
    const cancelarCambios = () => {
        if (guardando) {
            return;
        }
        setPermisosSeleccionados(
            [
                ...permisosOriginales
            ]
        );
        setMensaje("");
        setErrorGuardado("");
    };
    // ==========================================
    // GUARDAR CAMBIOS
    // ==========================================
    const guardarCambios =
        async () => {
            if (
                !rolSeleccionado ||
                !hayCambios ||
                guardando
            ) {
                return;
            }
            try {
                // IMPORTANTE:
                // No hacemos scrollTo,
                // no recargamos la página
                // y no cambiamos de rol.
                setGuardando(true);
                setMensaje("");
                setErrorGuardado("");
                const token =
                    sessionStorage.getItem(
                        "saga_token"
                    );
                // ======================================
                // LOCALIZAR PERMISO RESERVADO
                // ======================================
                const reservado =
                    todosPermisos.find(
                        (permiso) =>
                            permiso.codigo ===
                            "roles.administrar"
                    );
                // ======================================
                // NUNCA ENVIAR roles.administrar
                // ======================================
                const permisosEnviar =
                    permisosSeleccionados.filter(
                        (id) =>
                            !reservado ||
                            Number(id) !==
                            Number(
                                reservado.id
                            )
                    );
                const respuesta =
                    await fetch(
                        `${API_URL}/roles/${rolSeleccionado}/permisos`,
                        {
                            method: "PUT",
                            headers: {
                                "Content-Type":
                                    "application/json",
                                Authorization:
                                    `Bearer ${token}`
                            },
                            body:
                                JSON.stringify({
                                    permisos:
                                        permisosEnviar
                                })
                        }
                    );
                const datos =
                    await respuesta.json();
                if (!respuesta.ok) {
                    throw new Error(
                        datos.mensaje ||
                        "No fue posible guardar los permisos"
                    );
                }
                // ======================================
                // ACTUALIZAR ESTADO LOCAL
                // ======================================
                setPermisosSeleccionados(
                    [
                        ...permisosEnviar
                    ]
                );
                setPermisosOriginales(
                    [
                        ...permisosEnviar
                    ]
                );
                // ======================================
                // MENSAJE VISIBLE EN BARRA INFERIOR
                // ======================================
                setMensaje(
                    "Cambios guardados correctamente"
                );
            } catch (error) {
                console.error(
                    "Error guardando permisos:",
                    error
                );
                setErrorGuardado(
                    error.message
                );
            } finally {
                setGuardando(false);
            }
        };
    // ==========================================
    // FILTRAR, AGRUPAR Y ORDENAR
    // ==========================================
    const permisosPorModulo =
        useMemo(() => {
            const texto =
                busqueda
                    .trim()
                    .toLowerCase();
            // ======================================
            // ORDEN LÓGICO
            // ======================================
            const prioridades = {
                // Consultar
                ver: 10,
                // Crear
                crear: 20,
                generar: 21,
                registrar: 22,
                // Modificar
                editar: 30,
                modificar: 31,
                gestionar: 32,
                administrar: 33,
                asignar: 34,
                // Estado
                estado: 40,
                suspender: 41,
                reactivar: 42,
                // Acciones adicionales
                password: 50,
                enviar: 51,
                masivas: 52,
                vender: 53,
                // Reportes
                financieros: 60,
                inventario: 61,
                exportar: 62,
                // Acciones delicadas
                reversar: 90,
                cancelar: 91,
                eliminar: 99
            };
            // ======================================
            // OBTENER ACCIÓN
            // usuarios.editar -> editar
            // ======================================
            const obtenerAccion =
                (codigo = "") => {
                    const partes =
                        codigo.split(".");
                    return partes[
                        partes.length - 1
                    ];
                };
            // ======================================
            // FILTRAR POR BUSCADOR
            // ======================================
            const permisosFiltrados =
                todosPermisos.filter(
                    (permiso) => {
                        if (!texto) {
                            return true;
                        }
                        const codigo =
                            String(
                                permiso.codigo ||
                                ""
                            ).toLowerCase();
                        const descripcion =
                            String(
                                permiso.descripcion ||
                                ""
                            ).toLowerCase();
                        const modulo =
                            String(
                                permiso.modulo ||
                                ""
                            ).toLowerCase();
                        return (
                            codigo.includes(
                                texto
                            ) ||
                            descripcion.includes(
                                texto
                            ) ||
                            modulo.includes(
                                texto
                            )
                        );
                    }
                );
            // ======================================
            // AGRUPAR POR MÓDULO
            // ======================================
            const grupos = {};
            permisosFiltrados.forEach(
                (permiso) => {
                    const modulo =
                        permiso.modulo ||
                        "Otros";
                    if (!grupos[modulo]) {
                        grupos[modulo] =
                            [];
                    }
                    grupos[modulo].push(
                        permiso
                    );
                }
            );
            // ======================================
            // ORDENAR PERMISOS DE CADA MÓDULO
            // ======================================
            Object.keys(
                grupos
            ).forEach(
                (modulo) => {
                    grupos[modulo].sort(
                        (a, b) => {
                            const accionA =
                                obtenerAccion(
                                    a.codigo
                                );
                            const accionB =
                                obtenerAccion(
                                    b.codigo
                                );
                            const prioridadA =
                                prioridades[
                                accionA
                                ] ?? 70;
                            const prioridadB =
                                prioridades[
                                accionB
                                ] ?? 70;
                            if (
                                prioridadA !==
                                prioridadB
                            ) {
                                return (
                                    prioridadA -
                                    prioridadB
                                );
                            }
                            return String(
                                a.descripcion ||
                                a.codigo ||
                                ""
                            ).localeCompare(
                                String(
                                    b.descripcion ||
                                    b.codigo ||
                                    ""
                                ),
                                "es"
                            );
                        }
                    );
                }
            );
            return grupos;
        }, [
            todosPermisos,
            busqueda
        ]);
    // ==========================================
    // TOTAL VISIBLE
    // ==========================================
    const totalVisibles =
        Object.values(
            permisosPorModulo ||
            {}
        ).reduce(
            (
                total,
                permisos
            ) =>
                total +
                permisos.length,
            0
        );
    // ==========================================
    // ROL ACTUAL
    // ==========================================
    const rolActual =
        roles.find(
            (rol) =>
                String(rol.id) ===
                String(
                    rolSeleccionado
                )
        );
    return (
        <div className="roles-permisos-page">
            {/* ======================================
                ENCABEZADO
            ====================================== */}
            <div className="roles-permisos-header">
                <h1>
                    Roles y permisos
                </h1>
                <p>
                    Administra los permisos asignados
                    a cada rol del sistema.
                </p>
            </div>
            {/* ======================================
                CONTENEDOR PRINCIPAL
            ====================================== */}
            <div className="roles-permisos-contenedor">
                {/* ==================================
                    BARRA SUPERIOR
                ================================== */}
                <div className="roles-permisos-superior">
                    <div className="roles-permisos-selector">
                        <label htmlFor="rol">
                            Rol del sistema
                        </label>
                        {cargando ? (
                            <p>
                                Cargando roles...
                            </p>
                        ) : error ? (
                            <div className="roles-permisos-error">
                                {error}
                            </div>
                        ) : (
                            <select
                                className="saga-select"
                                id="rol"
                                value={rolSeleccionado}
                                onChange={manejarSeleccionRol}
                                disabled={guardando}
                            >
                                <option value="">
                                    Selecciona un rol
                                </option>
                                {roles.map(
                                    (rol) => (
                                        <option
                                            key={rol.id}
                                            value={rol.id}
                                        >
                                            {rol.nombre}
                                        </option>
                                    )
                                )}
                            </select>
                        )}
                    </div>
                    {/* RESUMEN */}
                    {rolSeleccionado && (
                        <div className="roles-permisos-resumen">
                            <strong>
                                {
                                    permisosSeleccionados
                                        .length
                                }
                            </strong>
                            <span>
                                de{" "}
                                {todosPermisos.length}{" "}
                                permisos
                            </span>
                        </div>
                    )}
                </div>
                {/* ==================================
                    SIN ROL SELECCIONADO
                ================================== */}
                {!cargando &&
                    !error &&
                    !rolSeleccionado && (
                        <div className="roles-permisos-vacio roles-permisos-vacio-interno">
                            <i className="fas fa-user-lock"></i>
                            <h3>
                                Selecciona un rol
                            </h3>
                            <p>
                                Selecciona el rol que deseas
                                consultar o administrar.
                            </p>
                        </div>
                    )}
                {/* ==================================
                    CARGANDO PERMISOS
                ================================== */}
                {rolSeleccionado &&
                    cargandoPermisos && (
                        <div className="roles-permisos-vacio roles-permisos-vacio-interno">
                            <i className="fas fa-spinner fa-spin"></i>
                            <h3>
                                Cargando permisos
                            </h3>
                            <p>
                                Consultando permisos...
                            </p>
                        </div>
                    )}
                {/* ==================================
                    ERROR AL CARGAR PERMISOS
                ================================== */}
                {rolSeleccionado &&
                    !cargandoPermisos &&
                    errorPermisos && (
                        <div className="roles-permisos-error roles-permisos-mensaje">
                            {errorPermisos}
                        </div>
                    )}
                {/* ==================================
                    EDITOR DE PERMISOS
                ================================== */}
                {rolSeleccionado &&
                    !cargandoPermisos &&
                    !errorPermisos && (
                        <div className="roles-permisos-editor">
                            {/* ==========================
                            CABECERA DEL EDITOR
                        ========================== */}
                            <div className="roles-permisos-editor-header">
                                <div>
                                    <h2>
                                        Permisos de{" "}
                                        {
                                            rolActual?.nombre ||
                                            "rol"
                                        }
                                    </h2>
                                    <p>
                                        Marca o desmarca los permisos
                                        que deseas asignar.
                                    </p>
                                </div>
                                {/* BUSCADOR */}
                                <div className="roles-permisos-buscador saga-search">
                                    <i className="fas fa-search"></i>
                                    <input
                                        className="saga-input"
                                        type="text"
                                        value={busqueda}
                                        onChange={
                                            (e) =>
                                                setBusqueda(
                                                    e.target.value
                                                )
                                        }
                                        placeholder="Buscar permiso..."
                                        disabled={guardando}
                                    />
                                    {busqueda && (
                                        <button
                                            type="button"
                                            onClick={
                                                () =>
                                                    setBusqueda("")
                                            }
                                            title="Limpiar búsqueda"
                                            disabled={guardando}
                                        >
                                            <i className="fas fa-times"></i>
                                        </button>
                                    )}
                                </div>
                            </div>
                            {/* ==================================
                            ERROR AL GUARDAR
                            El error sí permanece aquí porque
                            puede necesitar más espacio para
                            mostrar el mensaje completo.
                        ================================== */}
                            {errorGuardado && (
                                <div className="roles-permisos-error roles-permisos-mensaje">
                                    <i className="fas fa-exclamation-circle"></i>
                                    {" "}
                                    {errorGuardado}
                                </div>
                            )}
                            {/* ==================================
                            LISTA DE PERMISOS
                        ================================== */}
                            <div className="roles-permisos-scroll">
                                {totalVisibles === 0 ? (
                                    <div className="roles-permisos-sin-resultados">
                                        <i className="fas fa-search"></i>
                                        <strong>
                                            Sin resultados
                                        </strong>
                                        <span>
                                            No encontramos permisos
                                            con esa búsqueda.
                                        </span>
                                    </div>
                                ) : (
                                    Object.entries(
                                        permisosPorModulo
                                    ).map(
                                        ([modulo, permisos]) => (
                                            <section
                                                className="roles-permisos-modulo"
                                                key={modulo}
                                            >
                                                {/* ======================
                                                CABECERA DEL MÓDULO
                                            ====================== */}
                                                <div className="roles-permisos-modulo-header">
                                                    <h3>
                                                        {modulo}
                                                    </h3>
                                                    <span>
                                                        {
                                                            permisos.filter(
                                                                (permiso) =>
                                                                    tienePermiso(
                                                                        permiso.id
                                                                    )
                                                            ).length
                                                        }
                                                        /
                                                        {
                                                            permisos.length
                                                        }
                                                    </span>
                                                </div>
                                                {/* ======================
                                                PERMISOS DEL MÓDULO
                                            ====================== */}
                                                <div className="roles-permisos-lista">
                                                    {permisos.map(
                                                        (permiso) => {
                                                            const asignado =
                                                                tienePermiso(
                                                                    permiso.id
                                                                );
                                                            const reservado =
                                                                esReservado(
                                                                    permiso
                                                                );
                                                            return (
                                                                <label
                                                                    key={
                                                                        permiso.id
                                                                    }
                                                                    className={
                                                                        `roles-permisos-item ${asignado
                                                                            ? "asignado"
                                                                            : ""
                                                                        } ${reservado
                                                                            ? "reservado"
                                                                            : ""
                                                                        }`
                                                                    }
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={
                                                                            asignado
                                                                        }
                                                                        disabled={
                                                                            reservado ||
                                                                            guardando
                                                                        }
                                                                        onChange={
                                                                            () =>
                                                                                cambiarPermiso(
                                                                                    permiso
                                                                                )
                                                                        }
                                                                    />
                                                                    <div className="roles-permisos-item-info">
                                                                        <strong>
                                                                            {
                                                                                permiso.descripcion ||
                                                                                permiso.codigo
                                                                            }
                                                                            {reservado && (
                                                                                <span className="roles-permisos-bloqueado">
                                                                                    <i className="fas fa-lock"></i>
                                                                                    {" "}
                                                                                    Reservado
                                                                                </span>
                                                                            )}
                                                                        </strong>
                                                                        <span>
                                                                            {
                                                                                permiso.codigo
                                                                            }
                                                                        </span>
                                                                    </div>
                                                                </label>
                                                            );
                                                        }
                                                    )}
                                                </div>
                                            </section>
                                        )
                                    )
                                )}
                            </div>
                            {/* ==================================
                            BARRA DE ACCIONES
                        ================================== */}
                            <div className="roles-permisos-acciones">
                                {/* ==============================
                                ESTADO
                            ============================== */}
                                <div
                                    className={
                                        `roles-permisos-cambios ${hayCambios
                                            ? "pendiente"
                                            : ""
                                        }`
                                    }
                                >
                                    {/* GUARDANDO */}
                                    {guardando ? (
                                        <>
                                            <i className="fas fa-spinner fa-spin"></i>
                                            Guardando cambios...
                                        </>
                                    ) : mensaje ? (
                                        /* GUARDADO CORRECTAMENTE */
                                        <>
                                            <i className="fas fa-check-circle"></i>
                                            {mensaje}
                                        </>
                                    ) : hayCambios ? (
                                        /* CAMBIOS PENDIENTES */
                                        <>
                                            <i className="fas fa-circle"></i>
                                            Cambios sin guardar
                                        </>
                                    ) : (
                                        /* SIN CAMBIOS */
                                        <>
                                            <i className="fas fa-check"></i>
                                            Sin cambios pendientes
                                        </>
                                    )}
                                </div>
                                {/* ==============================
                                BOTONES
                            ============================== */}
                                <div className="roles-permisos-botones">
                                    {/* CANCELAR */}
                                    <button
                                        type="button"
                                        className="roles-permisos-btn-cancelar saga-btn saga-btn-secondary"
                                        onClick={cancelarCambios}
                                        disabled={
                                            !hayCambios ||
                                            guardando
                                        }
                                    >
                                        Cancelar
                                    </button>
                                    {/* GUARDAR */}
                                    <button
                                        type="button"
                                        className="roles-permisos-btn-guardar saga-btn saga-btn-primary"
                                        onClick={guardarCambios}
                                        disabled={
                                            !hayCambios ||
                                            guardando
                                        }
                                    >
                                        {guardando ? (
                                            <>
                                                <i className="fas fa-spinner fa-spin"></i>
                                                Guardando...
                                            </>
                                        ) : (
                                            <>
                                                <i className="fas fa-save"></i>
                                                Guardar cambios
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
            </div>
        </div>
    );
}
export default RolesPermisos;