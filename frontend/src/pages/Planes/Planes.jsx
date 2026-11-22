import { useEffect, useMemo, useState } from "react";
import "./Planes.css";
import { API_URL } from "../../servicios/api.js";

const estadoInicial = {
    nombre: "",
    velocidad_bajada_mbps: "",
    velocidad_subida_mbps: "",
    precio: "",
    descripcion: ""
};

export default function Planes() {
    const [planes, setPlanes] = useState([]);
    const [busqueda, setBusqueda] = useState("");
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState("");
    const [errorModal, setErrorModal] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [modal, setModal] = useState(null);
    const [planActual, setPlanActual] = useState(null);
    const [form, setForm] = useState(estadoInicial);
    const [planConfirmacion, setPlanConfirmacion] = useState(null);

    const usuario = (() => {
        try { return JSON.parse(sessionStorage.getItem("saga_usuario") || "{}"); }
        catch { return {}; }
    })();

    const permisos = Array.isArray(usuario?.permisos) ? usuario.permisos : [];
    const esSuperadmin =
        String(usuario?.rol || usuario?.rol_codigo || "").toUpperCase() === "SUPERADMIN" ||
        (Array.isArray(usuario?.roles) &&
            usuario.roles.some((r) =>
                String(typeof r === "string" ? r : r?.codigo || r?.nombre || "").toUpperCase() === "SUPERADMIN"
            ));

    const puede = (permiso) =>
        esSuperadmin || permisos.includes(permiso) || permisos.includes("roles.administrar");

    const token = () => sessionStorage.getItem("saga_token");

    const api = async (ruta, opciones = {}) => {
        const respuesta = await fetch(`${API_URL}${ruta}`, {
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token()}`,
                ...(opciones.headers || {})
            }
        });

        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok || datos.ok === false) {
            throw new Error(datos.mensaje || "No se pudo completar la operación");
        }
        return datos;
    };

    const cargarPlanes = async () => {
        try {
            setCargando(true);
            setError("");
            const datos = await api("/planes");
            setPlanes(datos.planes || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        if (puede("planes.ver")) cargarPlanes();
        else setCargando(false);
    }, []);

    useEffect(() => {
        if (!mensaje) return;
        const t = setTimeout(() => setMensaje(""), 3500);
        return () => clearTimeout(t);
    }, [mensaje]);

    const filtrados = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return planes;
        return planes.filter((p) =>
            [p.codigo, p.nombre, p.descripcion]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q))
        );
    }, [planes, busqueda]);

    const resumen = useMemo(() => ({
        total: planes.length,
        activos: planes.filter((p) => Number(p.activo) === 1).length,
        inactivos: planes.filter((p) => Number(p.activo) !== 1).length
    }), [planes]);

    const abrirNuevo = () => {
        setForm(estadoInicial);
        setPlanActual(null);
        setErrorModal("");
        setModal("form");
    };

    const abrirEditar = (plan) => {
        setPlanActual(plan);
        setForm({
            nombre: plan.nombre || "",
            velocidad_bajada_mbps: plan.velocidad_bajada_mbps ?? "",
            velocidad_subida_mbps: plan.velocidad_subida_mbps ?? "",
            precio: plan.precio ?? "",
            descripcion: plan.descripcion || ""
        });
        setErrorModal("");
        setModal("form");
    };

    const abrirVer = (plan) => {
        setPlanActual(plan);
        setModal("ver");
    };

    const cambiar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

    const guardar = async (e) => {
        e.preventDefault();
        try {
            setGuardando(true);
            setErrorModal("");

            const ruta = planActual ? `/planes/${planActual.id}` : "/planes";
            const metodo = planActual ? "PUT" : "POST";
            const datos = await api(ruta, {
                method: metodo,
                body: JSON.stringify(form)
            });

            setMensaje(datos.mensaje);
            setModal(null);
            await cargarPlanes();
        } catch (err) {
            setErrorModal(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = async (plan) => {
        const nuevo = Number(plan.activo) === 1 ? 0 : 1;
        try {
            setGuardando(true);
            setError("");
            const datos = await api(`/planes/${plan.id}/estado`, {
                method: "PATCH",
                body: JSON.stringify({ activo: nuevo })
            });
            setMensaje(datos.mensaje);
            setPlanConfirmacion(null);
            await cargarPlanes();
        } catch (err) {
            setError(err.message);
        } finally {
            setGuardando(false);
        }
    };

    const dinero = (v) =>
        Number(v || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });

    const fecha = (v) => {
        if (!v) return "Sin límite";
        const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
        return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es-MX");
    };

    if (!puede("planes.ver")) {
        return (
            <div className="planes-page">
                <div className="planes-sin-permiso">
                    <i className="fas fa-lock"></i>
                    <h2>Acceso restringido</h2>
                    <p>No tienes permiso para consultar los planes.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="planes-page">
            <div className="planes-heading">
                <div>
                    <h1>Gestión de planes</h1>
                    <p>Administra los planes de Internet disponibles en SAGA.</p>
                </div>
                {puede("planes.crear") && (
                    <button className="saga-btn saga-btn-primary" onClick={abrirNuevo}>
                        <i className="fas fa-plus"></i> Agregar plan
                    </button>
                )}
            </div>

            {mensaje && <div className="planes-alert planes-alert-ok">{mensaje}</div>}
            {error && <div className="planes-alert planes-alert-error">{error}</div>}

            <div className="planes-stats">
                <div className="planes-stat">
                    <div className="planes-stat-icon total"><i className="fas fa-wifi"></i></div>
                    <div><span>Total de planes</span><strong>{resumen.total}</strong></div>
                </div>
                <div className="planes-stat">
                    <div className="planes-stat-icon activo"><i className="fas fa-circle-check"></i></div>
                    <div><span>Planes activos</span><strong>{resumen.activos}</strong></div>
                </div>
                <div className="planes-stat">
                    <div className="planes-stat-icon inactivo"><i className="fas fa-circle-xmark"></i></div>
                    <div><span>Planes inactivos</span><strong>{resumen.inactivos}</strong></div>
                </div>
            </div>

            <section className="planes-card planes-buscador">
                <div className="planes-card-title">
                    <i className="fas fa-magnifying-glass"></i>
                    <div><h2>Buscar planes</h2><p>Localiza por código, nombre o descripción.</p></div>
                </div>
                <div className="planes-search">
                    <i className="fas fa-magnifying-glass"></i>
                    <input
                        className="saga-input"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        placeholder="Buscar por código, nombre o descripción..."
                    />
                </div>
            </section>

            <section className="planes-card">
                <div className="planes-list-head">
                    <div><h2>Listado de planes</h2><p>{filtrados.length} plan(es) encontrado(s)</p></div>
                </div>

                <div className="planes-table-wrap">
                    <table className="planes-table">
                        <thead>
                            <tr>
                                <th>Código</th><th>Plan</th><th>Bajada</th><th>Subida</th>
                                <th>Precio</th><th>Vigencia</th><th>Estado</th><th>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {cargando ? (
                                <tr><td colSpan="8" className="planes-empty">Cargando planes...</td></tr>
                            ) : filtrados.length === 0 ? (
                                <tr><td colSpan="8" className="planes-empty">No se encontraron planes.</td></tr>
                            ) : filtrados.map((p) => (
                                <tr key={p.id}>
                                    <td><span className="planes-code">{p.codigo}</span></td>
                                    <td><strong>{p.nombre}</strong><small>{p.descripcion || "Sin descripción"}</small></td>
                                    <td>{Number(p.velocidad_bajada_mbps)} Mbps</td>
                                    <td>{Number(p.velocidad_subida_mbps)} Mbps</td>
                                    <td><strong>{dinero(p.precio)}</strong></td>
                                    <td>
                                        <span className="planes-vigencia">
                                            {p.vigente_desde || p.vigente_hasta
                                                ? `${fecha(p.vigente_desde)} — ${fecha(p.vigente_hasta)}`
                                                : "Sin límite"}
                                        </span>
                                    </td>
                                    <td>
                                        <span className={`planes-status ${Number(p.activo) === 1 ? "on" : "off"}`}>
                                            {Number(p.activo) === 1 ? "Activo" : "Inactivo"}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="planes-actions">
                                            <button className="planes-action ver" title="Ver" onClick={() => abrirVer(p)}>
                                                <i className="fas fa-eye"></i>
                                            </button>
                                            {puede("planes.editar") && (
                                                <button className="planes-action editar" title="Editar" onClick={() => abrirEditar(p)}>
                                                    <i className="fas fa-pen"></i>
                                                </button>
                                            )}
                                            {puede("planes.estado") && (
                                                <button
                                                    className={`planes-action ${Number(p.activo) === 1 ? "desactivar" : "activar"}`}
                                                    title={Number(p.activo) === 1 ? "Inactivar" : "Activar"}
                                                    onClick={() => setPlanConfirmacion(p)}
                                                >
                                                    <i className={`fas ${Number(p.activo) === 1 ? "fa-ban" : "fa-check"}`}></i>
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {modal === "form" && (
                <div className="saga-modal-overlay">
                    <div className="saga-modal saga-modal-lg planes-modal">
                        <div className="saga-modal-header">
                            <div>
                                <h2>{planActual ? "Editar plan" : "Agregar plan"}</h2>
                            </div>
                            <button className="saga-btn-close" type="button" onClick={() => !guardando && setModal(null)}>
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <form onSubmit={guardar}>
                            <div className="saga-modal-body">
                                {errorModal && <div className="planes-alert planes-alert-error">{errorModal}</div>}
                                <div className="planes-form-grid">
                                    <label className="saga-form-group">
                                        <span>Nombre *</span>
                                        <input className="saga-input" value={form.nombre}
                                            onChange={(e) => cambiar("nombre", e.target.value)}
                                            maxLength="150" required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Velocidad de bajada (Mbps) *</span>
                                        <input className="saga-input" type="number" min="0.01" step="0.01"
                                            value={form.velocidad_bajada_mbps}
                                            onChange={(e) => cambiar("velocidad_bajada_mbps", e.target.value)} required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Velocidad de subida (Mbps) *</span>
                                        <input className="saga-input" type="number" min="0.01" step="0.01"
                                            value={form.velocidad_subida_mbps}
                                            onChange={(e) => cambiar("velocidad_subida_mbps", e.target.value)} required />
                                    </label>
                                    <label className="saga-form-group">
                                        <span>Precio mensual *</span>
                                        <input className="saga-input" type="number" min="0" step="0.01"
                                            value={form.precio}
                                            onChange={(e) => cambiar("precio", e.target.value)} required />
                                    </label>
                                    <label className="saga-form-group planes-span-2">
                                        <span>Descripción</span>
                                        <textarea className="saga-textarea" rows="4" maxLength="500"
                                            value={form.descripcion}
                                            onChange={(e) => cambiar("descripcion", e.target.value)}
                                            placeholder="Descripción opcional del plan" />
                                    </label>
                                </div>
                            </div>
                            <div className="saga-modal-footer">
                                <button type="button" className="saga-btn saga-btn-secondary"
                                    onClick={() => setModal(null)} disabled={guardando}>Cancelar</button>
                                <button type="submit" className="saga-btn saga-btn-primary" disabled={guardando}>
                                    {guardando ? "Guardando..." : planActual ? "Guardar cambios" : "Crear plan"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {planConfirmacion && (
                <div className="saga-modal-overlay">
                    <div className="saga-modal planes-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="planes-confirm-titulo">
                        <div className="saga-modal-header">
                            <h2 id="planes-confirm-titulo">{Number(planConfirmacion.activo) === 1 ? "Inactivar plan" : "Activar plan"}</h2>
                            <button type="button" className="saga-btn-close" disabled={guardando} onClick={() => setPlanConfirmacion(null)} aria-label="Cerrar"><i className="fas fa-times"></i></button>
                        </div>
                        <div className="saga-modal-body">
                            <p>¿Deseas {Number(planConfirmacion.activo) === 1 ? "inactivar" : "activar"} el plan <strong>{planConfirmacion.nombre}</strong>?</p>
                        </div>
                        <div className="saga-modal-footer">
                            <button type="button" className="saga-btn saga-btn-secondary" disabled={guardando} onClick={() => setPlanConfirmacion(null)}>Cancelar</button>
                            <button type="button" className={`saga-btn ${Number(planConfirmacion.activo) === 1 ? "planes-btn-inactivar" : "planes-btn-activar"}`} disabled={guardando} onClick={() => cambiarEstado(planConfirmacion)}>
                                {guardando ? "Procesando..." : Number(planConfirmacion.activo) === 1 ? "Inactivar plan" : "Activar plan"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {modal === "ver" && planActual && (
                <div className="saga-modal-overlay">
                    <div className="saga-modal planes-modal-ver">
                        <div className="saga-modal-header">
                            <div><h2>{planActual.nombre}</h2><p>{planActual.codigo}</p></div>
                            <button className="saga-btn-close" type="button" onClick={() => setModal(null)}>
                                <i className="fas fa-times"></i>
                            </button>
                        </div>
                        <div className="saga-modal-body">
                            <div className="planes-detail-grid">
                                <div><span>Bajada</span><strong>{Number(planActual.velocidad_bajada_mbps)} Mbps</strong></div>
                                <div><span>Subida</span><strong>{Number(planActual.velocidad_subida_mbps)} Mbps</strong></div>
                                <div><span>Precio</span><strong>{dinero(planActual.precio)}</strong></div>
                                <div><span>Estado</span><strong>{Number(planActual.activo) === 1 ? "Activo" : "Inactivo"}</strong></div>
                                <div><span>Vigente desde</span><strong>{fecha(planActual.vigente_desde)}</strong></div>
                                <div><span>Vigente hasta</span><strong>{fecha(planActual.vigente_hasta)}</strong></div>
                                <div className="planes-span-2"><span>Descripción</span><strong>{planActual.descripcion || "Sin descripción"}</strong></div>
                            </div>
                        </div>
                        <div className="saga-modal-footer">
                            <button className="saga-btn saga-btn-secondary" onClick={() => setModal(null)}>Cerrar</button>
                            {puede("planes.editar") && (
                                <button className="saga-btn saga-btn-primary" onClick={() => abrirEditar(planActual)}>Editar plan</button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
