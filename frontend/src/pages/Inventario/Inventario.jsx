import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";
import { usePermisos } from "../../hooks/comunes/usePermisos.js";
import { useFormSaga } from "../../hooks/comunes/useFormSaga.js";
import {
  validarCodigo,
  validarEnteroNoNegativo,
  validarLongitud,
  validarMontoPositivo,
  validarRequerido,
} from "../../utils/validadores.js";
import { formatoFechaHora, formatoMoneda } from "../../utils/formatters.js";

const FORM_INICIAL = {
  codigo: "",
  nombre: "",
  categoria: "ONU_ONT",
  marca: "",
  modelo: "",
  numero_serie: "",
  stock_actual: "1",
  stock_minimo: "2",
  costo_unitario: "0",
  ubicacion_almacen: "Almacén principal",
};

function Inventario() {
  const { puede } = usePermisos();
  const puedeModificar = puede("inventario.modificar");

  const [items, setItems] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");
  const [estadoFiltro, setEstadoFiltro] = useState("TODOS");
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const {
    valores: formItem,
    errores: erroresForm,
    setErrores: setErroresForm,
    setCampo,
    validar,
    resetForm,
  } = useFormSaga(FORM_INICIAL);

  const cargarDatos = useCallback(async ({ limpiarMensaje = true } = {}) => {
    setCargando(true);
    if (limpiarMensaje) setMensaje(null);

    try {
      const [dataItems, dataMov] = await Promise.all([
        apiRequest("/inventario/items"),
        apiRequest("/inventario/movimientos"),
      ]);
      setItems(dataItems.items || []);
      setMovimientos(dataMov.movimientos || []);
    } catch (err) {
      setMensaje({ tipo: "error", texto: err.message });
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarDatos({ limpiarMensaje: true });
  }, [cargarDatos]);

  const resumenKpi = useMemo(() => {
    let unidades = 0;
    let alertaStock = 0;
    let valorTotal = 0;

    for (const it of items) {
      const stock = Number(it.stock_actual || 0);
      const min = Number(it.stock_minimo || 0);
      const costo = Number(it.costo_unitario || 0);
      unidades += stock;
      valorTotal += stock * costo;
      if (stock <= min) alertaStock += 1;
    }

    return {
      totalSkus: items.length,
      unidades,
      alertaStock,
      valorTotal,
    };
  }, [items]);

  const itemsFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter((it) => {
      if (categoriaFiltro !== "TODAS" && it.categoria !== categoriaFiltro) {
        return false;
      }
      if (estadoFiltro !== "TODOS" && it.estado !== estadoFiltro) {
        return false;
      }
      if (!q) return true;
      return (
        String(it.codigo || "").toLowerCase().includes(q) ||
        String(it.nombre || "").toLowerCase().includes(q) ||
        String(it.numero_serie || "").toLowerCase().includes(q) ||
        String(it.marca || "").toLowerCase().includes(q) ||
        String(it.modelo || "").toLowerCase().includes(q) ||
        String(it.ubicacion_almacen || "").toLowerCase().includes(q)
      );
    });
  }, [items, busqueda, categoriaFiltro, estadoFiltro]);

  const handleCrearItem = async (e) => {
    e.preventDefault();
    if (!puedeModificar) return;
    setMensaje(null);

    const esValido = validar({
      codigo: [validarCodigo(formItem.codigo)],
      nombre: [
        validarRequerido(formItem.nombre, "El nombre"),
        validarLongitud(formItem.nombre, {
          min: 3,
          max: 150,
          etiqueta: "El nombre",
        }),
      ],
      stock_actual: [
        validarEnteroNoNegativo(formItem.stock_actual, {
          etiqueta: "El stock inicial",
        }),
      ],
      stock_minimo: [
        validarEnteroNoNegativo(formItem.stock_minimo, {
          requerido: false,
          etiqueta: "El stock mínimo",
        }),
      ],
      costo_unitario: [
        validarMontoPositivo(formItem.costo_unitario, {
          permitirCero: true,
          requerido: false,
          etiqueta: "El costo unitario",
        }),
      ],
    });

    if (!esValido) return;

    setGuardando(true);
    try {
      const res = await apiRequest("/inventario/items", {
        method: "POST",
        body: JSON.stringify({
          ...formItem,
          stock_actual: Number(formItem.stock_actual),
          stock_minimo: Number(formItem.stock_minimo),
          costo_unitario: Number(formItem.costo_unitario),
        }),
      });
      resetForm(FORM_INICIAL);
      await cargarDatos({ limpiarMensaje: false });
      setMensaje({
        tipo: "success",
        texto: res.mensaje || "Artículo registrado en inventario",
      });
    } catch (err) {
      if (err.data?.errores) {
        setErroresForm(err.data.errores);
      }
      setMensaje({ tipo: "error", texto: err.message });
    } finally {
      setGuardando(false);
    }
  };

  const handleMovimientoRapido = async (itemId, tipo_movimiento) => {
    if (!puedeModificar) return;
    setMensaje(null);

    try {
      const res = await apiRequest(`/inventario/items/${itemId}/movimientos`, {
        method: "POST",
        body: JSON.stringify({
          tipo_movimiento,
          cantidad: 1,
          motivo:
            tipo_movimiento === "ASIGNACION_CLIENTE"
              ? "Asignación rápida desde panel"
              : "Entrada rápida desde panel",
        }),
      });
      await cargarDatos({ limpiarMensaje: false });
      setMensaje({
        tipo: "success",
        texto: res.mensaje || "Movimiento de inventario registrado",
      });
    } catch (err) {
      setMensaje({ tipo: "error", texto: err.message });
    }
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {mensaje && (
        <div
          className={
            mensaje.tipo === "error" ? "saga-form-error" : "saga-form-success"
          }
        >
          {mensaje.texto}
        </div>
      )}

      {/* KPIs de Resumen */}
      <div className="saga-kpi-strip">
        <div className="saga-card" style={{ padding: "14px 16px" }}>
          <div className="saga-text-muted" style={{ fontSize: 11, fontWeight: 800 }}>
            ARTÍCULOS REGISTRADOS
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {resumenKpi.totalSkus}
          </div>
        </div>
        <div className="saga-card" style={{ padding: "14px 16px" }}>
          <div className="saga-text-muted" style={{ fontSize: 11, fontWeight: 800 }}>
            UNIDADES EN STOCK
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {resumenKpi.unidades}
          </div>
        </div>
        <div className="saga-card" style={{ padding: "14px 16px" }}>
          <div className="saga-text-muted" style={{ fontSize: 11, fontWeight: 800 }}>
            STOCK BAJO / AGOTADO
          </div>
          <div
            className={resumenKpi.alertaStock > 0 ? "saga-text-danger" : ""}
            style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}
          >
            {resumenKpi.alertaStock}
          </div>
        </div>
        <div className="saga-card" style={{ padding: "14px 16px" }}>
          <div className="saga-text-muted" style={{ fontSize: 11, fontWeight: 800 }}>
            VALOR EN ALMACÉN
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {formatoMoneda(resumenKpi.valorTotal)}
          </div>
        </div>
      </div>

      {/* Formulario de Alta */}
      {puedeModificar && (
        <div className="saga-card" style={{ padding: 18 }}>
          <div className="saga-section-header">
            <div>
              <h3 className="saga-section-title">Registrar Equipo / Material</h3>
              <p className="saga-section-subtitle">
                Alta de equipos ONU, routers, antenas o consumibles de instalación
              </p>
            </div>
          </div>

          <form onSubmit={handleCrearItem} noValidate>
            <div className="saga-form-grid-3">
              <div className="saga-form-group">
                <label>Código *</label>
                <input
                  type="text"
                  className={`saga-input ${erroresForm.codigo ? "is-invalid" : ""}`}
                  placeholder="Ej. ONU-001"
                  value={formItem.codigo}
                  onChange={(e) => setCampo("codigo", e.target.value)}
                />
                {erroresForm.codigo && (
                  <span className="saga-field-error">{erroresForm.codigo}</span>
                )}
              </div>
              <div className="saga-form-group">
                <label>Nombre / Descripción *</label>
                <input
                  type="text"
                  className={`saga-input ${erroresForm.nombre ? "is-invalid" : ""}`}
                  placeholder="Ej. ONU GPON XPON Dual Band"
                  value={formItem.nombre}
                  onChange={(e) => setCampo("nombre", e.target.value)}
                />
                {erroresForm.nombre && (
                  <span className="saga-field-error">{erroresForm.nombre}</span>
                )}
              </div>
              <div className="saga-form-group">
                <label>Categoría</label>
                <select
                  className="saga-select"
                  value={formItem.categoria}
                  onChange={(e) => setCampo("categoria", e.target.value)}
                >
                  <option value="ONU_ONT">ONU / ONT</option>
                  <option value="ROUTER">Router</option>
                  <option value="ANTENA">Antena</option>
                  <option value="CABLE_FIBRA">Cable / Fibra</option>
                  <option value="HERRAMIENTA">Herramienta</option>
                  <option value="OTRO">Otro</option>
                </select>
              </div>
            </div>

            <div className="saga-form-grid-3">
              <div className="saga-form-group">
                <label>Marca</label>
                <input
                  type="text"
                  className="saga-input"
                  placeholder="Ej. Huawei, TP-Link, Ubiquiti"
                  value={formItem.marca}
                  onChange={(e) => setCampo("marca", e.target.value)}
                />
              </div>
              <div className="saga-form-group">
                <label>Modelo</label>
                <input
                  type="text"
                  className="saga-input"
                  placeholder="Ej. HG8145V5"
                  value={formItem.modelo}
                  onChange={(e) => setCampo("modelo", e.target.value)}
                />
              </div>
              <div className="saga-form-group">
                <label>Número de serie</label>
                <input
                  type="text"
                  className={`saga-input ${
                    erroresForm.numero_serie ? "is-invalid" : ""
                  }`}
                  placeholder="Opcional en consumibles"
                  value={formItem.numero_serie}
                  onChange={(e) => setCampo("numero_serie", e.target.value)}
                />
                {erroresForm.numero_serie && (
                  <span className="saga-field-error">
                    {erroresForm.numero_serie}
                  </span>
                )}
              </div>
            </div>

            <div className="saga-form-grid-4">
              <div className="saga-form-group">
                <label>Stock inicial *</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className={`saga-input ${
                    erroresForm.stock_actual ? "is-invalid" : ""
                  }`}
                  value={formItem.stock_actual}
                  onChange={(e) => setCampo("stock_actual", e.target.value)}
                />
                {erroresForm.stock_actual && (
                  <span className="saga-field-error">
                    {erroresForm.stock_actual}
                  </span>
                )}
              </div>
              <div className="saga-form-group">
                <label>Stock mínimo alerta</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className={`saga-input ${
                    erroresForm.stock_minimo ? "is-invalid" : ""
                  }`}
                  value={formItem.stock_minimo}
                  onChange={(e) => setCampo("stock_minimo", e.target.value)}
                />
                {erroresForm.stock_minimo && (
                  <span className="saga-field-error">
                    {erroresForm.stock_minimo}
                  </span>
                )}
              </div>
              <div className="saga-form-group">
                <label>Costo unitario</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className={`saga-input ${
                    erroresForm.costo_unitario ? "is-invalid" : ""
                  }`}
                  value={formItem.costo_unitario}
                  onChange={(e) => setCampo("costo_unitario", e.target.value)}
                />
                {erroresForm.costo_unitario && (
                  <span className="saga-field-error">
                    {erroresForm.costo_unitario}
                  </span>
                )}
              </div>
              <div className="saga-form-group">
                <label>Ubicación / Almacén</label>
                <input
                  type="text"
                  className="saga-input"
                  value={formItem.ubicacion_almacen}
                  onChange={(e) => setCampo("ubicacion_almacen", e.target.value)}
                />
              </div>
            </div>

            <div className="saga-form-actions">
              <button
                type="button"
                className="saga-btn saga-btn-secondary"
                onClick={() => resetForm(FORM_INICIAL)}
                disabled={guardando}
              >
                Limpiar
              </button>
              <button
                type="submit"
                className="saga-btn saga-btn-primary"
                disabled={guardando}
              >
                {guardando ? "Guardando..." : "Agregar al inventario"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barra de Filtros */}
      <div className="saga-card" style={{ padding: 16 }}>
        <div className="saga-form-grid-3">
          <div className="saga-search">
            <i className="fas fa-search saga-text-muted" />
            <input
              type="text"
              placeholder="Buscar por código, nombre, marca, modelo o serie..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <select
            className="saga-select"
            value={categoriaFiltro}
            onChange={(e) => setCategoriaFiltro(e.target.value)}
          >
            <option value="TODAS">Todas las categorías</option>
            <option value="ONU_ONT">ONU / ONT</option>
            <option value="ROUTER">Router</option>
            <option value="ANTENA">Antena</option>
            <option value="CABLE_FIBRA">Cable / Fibra</option>
            <option value="HERRAMIENTA">Herramienta</option>
            <option value="OTRO">Otro</option>
          </select>
          <select
            className="saga-select"
            value={estadoFiltro}
            onChange={(e) => setEstadoFiltro(e.target.value)}
          >
            <option value="TODOS">Todos los estados</option>
            <option value="DISPONIBLE">Disponible</option>
            <option value="ASIGNADO">Asignado / Agotado</option>
            <option value="DANADO">Dañado</option>
            <option value="BAJA">Baja</option>
          </select>
        </div>
      </div>

      {/* Tabla de Existencias */}
      <div className="saga-table-container">
        <table className="saga-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Artículo</th>
              <th>Marca / Modelo</th>
              <th>Categoría</th>
              <th>Serie</th>
              <th>Ubicación</th>
              <th className="saga-table-right">Stock</th>
              <th className="saga-table-right">Costo</th>
              <th>Estado</th>
              {puedeModificar && <th>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={puedeModificar ? 10 : 9} className="saga-table-empty">
                  Cargando inventario...
                </td>
              </tr>
            ) : itemsFiltrados.length === 0 ? (
              <tr>
                <td colSpan={puedeModificar ? 10 : 9} className="saga-table-empty">
                  Sin artículos registrados.
                </td>
              </tr>
            ) : (
              itemsFiltrados.map((it) => (
                <tr key={it.id}>
                  <td className="saga-table-primary">{it.codigo}</td>
                  <td>{it.nombre}</td>
                  <td>
                    {[it.marca, it.modelo].filter(Boolean).join(" ") || "—"}
                  </td>
                  <td>{it.categoria}</td>
                  <td>{it.numero_serie || "—"}</td>
                  <td>{it.ubicacion_almacen || "—"}</td>
                  <td className="saga-table-right saga-table-primary">
                    {it.stock_actual}
                  </td>
                  <td className="saga-table-right">
                    {formatoMoneda(it.costo_unitario)}
                  </td>
                  <td>
                    <span
                      className={`saga-badge ${
                        it.stock_actual <= it.stock_minimo
                          ? "saga-badge-warning"
                          : "saga-badge-success"
                      }`}
                    >
                      {it.estado}
                    </span>
                  </td>
                  {puedeModificar && (
                    <td>
                      <div className="saga-table-actions">
                        <button
                          type="button"
                          className="saga-btn saga-btn-secondary"
                          style={{ minHeight: 30, padding: "2px 8px" }}
                          onClick={() => handleMovimientoRapido(it.id, "ENTRADA")}
                        >
                          +1 Entrada
                        </button>
                        <button
                          type="button"
                          className="saga-btn saga-btn-secondary"
                          style={{ minHeight: 30, padding: "2px 8px" }}
                          disabled={it.stock_actual <= 0}
                          onClick={() =>
                            handleMovimientoRapido(it.id, "ASIGNACION_CLIENTE")
                          }
                        >
                          -1 Asignar
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Bitácora de Movimientos */}
      <div className="saga-card" style={{ padding: 16 }}>
        <div className="saga-section-header">
          <h4 className="saga-section-title">
            Últimos movimientos ({movimientos.length})
          </h4>
        </div>
        <div className="saga-table-container">
          <table className="saga-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Artículo</th>
                <th>Tipo</th>
                <th className="saga-table-right">Cantidad</th>
                <th>Motivo</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="saga-table-empty">
                    Sin movimientos registrados.
                  </td>
                </tr>
              ) : (
                movimientos.slice(0, 15).map((m) => (
                  <tr key={m.id}>
                    <td>{formatoFechaHora(m.created_at || m.fecha_movimiento)}</td>
                    <td className="saga-table-primary">
                      {m.item_codigo} — {m.item_nombre}
                    </td>
                    <td>{m.tipo_movimiento}</td>
                    <td className="saga-table-right">{m.cantidad}</td>
                    <td>{m.motivo || "—"}</td>
                    <td>{m.registrado_por_nombre || "Sistema"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Inventario;