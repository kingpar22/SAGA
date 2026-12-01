/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useMemo, useState } from "react";
import { API_URL } from "../../servicios/api.js";

function formatoMoneda(valor) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2,
  }).format(Number(valor || 0));
}

function Inventario() {
  const [items, setItems] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const [formItem, setFormItem] = useState({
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
  });

  const fetchApi = useCallback(async (ruta, opciones = {}) => {
    const token = sessionStorage.getItem("saga_token");
    const res = await fetch(`${API_URL}${ruta}`, {
      credentials: "include",
      ...opciones,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opciones.headers || {}),
      },
    });

    const contentType = res.headers.get("content-type") || "";
    const texto = await res.text();

    // eslint-disable-next-line no-useless-assignment
    let data = null;
    if (contentType.includes("application/json") && texto) {
      try {
        data = JSON.parse(texto);
      } catch {
        throw new Error(`JSON inválido recibido desde ${res.url} (HTTP ${res.status})`);
      }
    } else if (!res.ok) {
      throw new Error(
        `Error HTTP ${res.status} al consultar ${ruta} (respuesta no JSON)`
      );
    } else {
      throw new Error(
        `Respuesta inesperada no JSON desde ${ruta}. Verifica API_URL y la ruta del backend.`
      );
    }

    if (!res.ok || data?.ok === false) {
      throw new Error(data?.mensaje || `Error HTTP ${res.status} en inventario`);
    }

    return data;
  }, []);

  const cargarDatos = useCallback(
    async ({ limpiarMensaje = true } = {}) => {
      setCargando(true);
      if (limpiarMensaje) {
        setMensaje(null);
      }
      try {
        const [dataItems, dataMov] = await Promise.all([
          fetchApi("/inventario/items"),
          fetchApi("/inventario/movimientos"),
        ]);
        setItems(dataItems.items || []);
        setMovimientos(dataMov.movimientos || []);
      } catch (err) {
        setMensaje({ tipo: "error", texto: err.message });
      } finally {
        setCargando(false);
      }
    },
    [fetchApi]
  );

  useEffect(() => {
    cargarDatos({ limpiarMensaje: true });
  }, [cargarDatos]);

  const itemsFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter((it) => {
      if (categoriaFiltro !== "TODAS" && it.categoria !== categoriaFiltro) {
        return false;
      }
      if (!q) return true;
      return (
        String(it.codigo || "").toLowerCase().includes(q) ||
        String(it.nombre || "").toLowerCase().includes(q) ||
        String(it.numero_serie || "").toLowerCase().includes(q) ||
        String(it.marca || "").toLowerCase().includes(q)
      );
    });
  }, [items, busqueda, categoriaFiltro]);

  const handleCrearItem = async (e) => {
    e.preventDefault();
    setMensaje(null);
    try {
      const res = await fetchApi("/inventario/items", {
        method: "POST",
        body: JSON.stringify({
          ...formItem,
          stock_actual: Number(formItem.stock_actual),
          stock_minimo: Number(formItem.stock_minimo),
          costo_unitario: Number(formItem.costo_unitario),
        }),
      });
      setFormItem({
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
      });
      await cargarDatos({ limpiarMensaje: false });
      setMensaje({
        tipo: "success",
        texto: res.mensaje || "Artículo registrado en inventario",
      });
    } catch (err) {
      setMensaje({ tipo: "error", texto: err.message });
    }
  };

  const handleMovimientoRapido = async (itemId, tipo_movimiento) => {
    setMensaje(null);
    try {
      const res = await fetchApi(`/inventario/items/${itemId}/movimientos`, {
        method: "POST",
        body: JSON.stringify({
          tipo_movimiento,
          cantidad: 1,
          motivo:
            tipo_movimiento === "ASIGNACION_CLIENTE"
              ? "Asignación rápida desde panel"
              : "Entrada/devolución rápida desde panel",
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

      <div className="saga-card" style={{ padding: 16 }}>
        <h3 className="saga-modal-title" style={{ marginBottom: 12 }}>
          Registrar Equipo / Material
        </h3>
        <form onSubmit={handleCrearItem}>
          <div className="saga-form-row">
            <div className="saga-form-group">
              <label>Código</label>
              <input
                type="text"
                className="saga-input"
                placeholder="Ej. ONU-001"
                value={formItem.codigo}
                onChange={(e) => setFormItem({ ...formItem, codigo: e.target.value })}
                required
              />
            </div>
            <div className="saga-form-group">
              <label>Nombre / Descripción</label>
              <input
                type="text"
                className="saga-input"
                placeholder="Ej. ONU GPON XPON Dual Band"
                value={formItem.nombre}
                onChange={(e) => setFormItem({ ...formItem, nombre: e.target.value })}
                required
              />
            </div>
            <div className="saga-form-group">
              <label>Categoría</label>
              <select
                className="saga-select"
                value={formItem.categoria}
                onChange={(e) =>
                  setFormItem({ ...formItem, categoria: e.target.value })
                }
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

          <div className="saga-form-row">
            <div className="saga-form-group">
              <label>Número de serie</label>
              <input
                type="text"
                className="saga-input"
                value={formItem.numero_serie}
                onChange={(e) =>
                  setFormItem({ ...formItem, numero_serie: e.target.value })
                }
              />
            </div>
            <div className="saga-form-group">
              <label>Stock inicial</label>
              <input
                type="number"
                min="0"
                className="saga-input"
                value={formItem.stock_actual}
                onChange={(e) =>
                  setFormItem({ ...formItem, stock_actual: e.target.value })
                }
                required
              />
            </div>
            <div className="saga-form-group">
              <label>Costo unitario</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="saga-input"
                value={formItem.costo_unitario}
                onChange={(e) =>
                  setFormItem({ ...formItem, costo_unitario: e.target.value })
                }
              />
            </div>
          </div>

          <button type="submit" className="saga-btn saga-btn-primary">
            Agregar al inventario
          </button>
        </form>
      </div>

      <div className="saga-card" style={{ padding: 16 }}>
        <div className="saga-form-row">
          <div className="saga-search">
            <i className="fas fa-search saga-text-muted" />
            <input
              type="text"
              placeholder="Buscar por código, nombre o serie..."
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
        </div>
      </div>

      <div className="saga-table-container">
        <table className="saga-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Artículo</th>
              <th>Categoría</th>
              <th>Serie</th>
              <th className="saga-table-right">Stock</th>
              <th className="saga-table-right">Costo</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={8} className="saga-table-empty">
                  Cargando inventario...
                </td>
              </tr>
            ) : itemsFiltrados.length === 0 ? (
              <tr>
                <td colSpan={8} className="saga-table-empty">
                  Sin artículos registrados.
                </td>
              </tr>
            ) : (
              itemsFiltrados.map((it) => (
                <tr key={it.id}>
                  <td className="saga-table-primary">{it.codigo}</td>
                  <td>{it.nombre}</td>
                  <td>{it.categoria}</td>
                  <td>{it.numero_serie || "—"}</td>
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
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="saga-card" style={{ padding: 16 }}>
        <h4 className="saga-modal-title" style={{ marginBottom: 10 }}>
          Últimos movimientos ({movimientos.length})
        </h4>
        <div className="saga-table-container">
          <table className="saga-table">
            <thead>
              <tr>
                <th>Artículo</th>
                <th>Tipo</th>
                <th className="saga-table-right">Cantidad</th>
                <th>Motivo</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {movimientos.slice(0, 15).map((m) => (
                <tr key={m.id}>
                  <td className="saga-table-primary">
                    {m.item_codigo} — {m.item_nombre}
                  </td>
                  <td>{m.tipo_movimiento}</td>
                  <td className="saga-table-right">{m.cantidad}</td>
                  <td>{m.motivo || "—"}</td>
                  <td>{m.registrado_por_nombre || "Sistema"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Inventario;
