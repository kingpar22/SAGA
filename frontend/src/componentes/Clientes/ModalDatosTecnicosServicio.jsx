/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";

const TECNICOS_INICIAL = {
  tecnologia: "INALAMBRICO",
  ip_asignada: "",
  mac_cliente: "",
  perfil_red: "",
  router_mikrotik_id: "",
  nodo_id: "",
  sector_id: "",
  puerto_nap_id: "",
  vlan_id: "",
  medio_conexion: "ETHERNET",
  modo_entrega: "UNICAST",
  puerto_cliente: "",
  servidor_xtream_id: "",
};

export default function ModalDatosTecnicosServicio({
  abierto,
  cliente,
  servicio,
  catalogosRed,
  onClose,
  onGuardado,
}) {
  const [form, setForm] = useState(TECNICOS_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto || !servicio) return;
    setForm({
      tecnologia: servicio.tecnologia || "INALAMBRICO",
      ip_asignada: servicio.ip_asignada || "",
      mac_cliente: servicio.mac_cliente || "",
      perfil_red: servicio.perfil_red || "",
      router_mikrotik_id:
        (servicio.tipo_codigo === "INTERNET"
          ? servicio.si_router_mikrotik_id
          : servicio.stv_router_mikrotik_id) ?? "",
      nodo_id: servicio.nodo_id ?? "",
      sector_id: servicio.sector_id ?? "",
      puerto_nap_id: servicio.puerto_nap_id ?? "",
      vlan_id:
        (servicio.tipo_codigo === "INTERNET"
          ? servicio.si_vlan_id
          : servicio.stv_vlan_id) ?? "",
      medio_conexion: servicio.medio_conexion || "ETHERNET",
      modo_entrega: servicio.modo_entrega || "UNICAST",
      puerto_cliente: servicio.puerto_cliente || "",
      servidor_xtream_id: servicio.stv_servidor_xtream_id ?? "",
    });
    setError("");
    setGuardando(false);
  }, [abierto, servicio]);

  if (!abierto || !cliente || !servicio) return null;

  const esInternet = servicio.tipo_codigo === "INTERNET";
  const routers = catalogosRed?.routers || [];
  const nodos = catalogosRed?.nodos || [];
  const sectores = catalogosRed?.sectores || [];
  const naps = catalogosRed?.naps || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setGuardando(true);
      setError("");

      const payload = esInternet
        ? {
            tecnologia: form.tecnologia,
            ip_asignada: form.ip_asignada,
            mac_cliente: form.mac_cliente,
            perfil_red: form.perfil_red,
            router_mikrotik_id: form.router_mikrotik_id,
            nodo_id: form.nodo_id,
            sector_id: form.sector_id,
            puerto_nap_id: form.puerto_nap_id,
            vlan_id: form.vlan_id,
          }
        : {
            medio_conexion: form.medio_conexion,
            modo_entrega: form.modo_entrega,
            puerto_cliente: form.puerto_cliente,
            servidor_xtream_id: form.servidor_xtream_id,
            router_mikrotik_id: form.router_mikrotik_id,
            vlan_id: form.vlan_id,
          };

      const datos = await apiRequest(
        `/clientes/${cliente.id}/servicios/${servicio.id}/tecnicos`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      if (typeof onGuardado === "function") {
        await onGuardado(datos.mensaje || "Datos técnicos actualizados");
      }
      onClose?.();
    } catch (err) {
      setError(err.message || "No se pudieron guardar los datos técnicos");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) =>
        e.target === e.currentTarget && !guardando && onClose?.()
      }
    >
      <div className="saga-modal saga-modal-lg clientes-modal">
        <div className="saga-modal-header">
          <div>
            <h2>Datos técnicos del servicio</h2>
            <p>
              {servicio.folio} · {servicio.tipo_nombre}
            </p>
          </div>
          <button
            type="button"
            className="saga-btn-close"
            disabled={guardando}
            onClick={() => onClose?.()}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="saga-modal-body clientes-form">
            {error && (
              <div className="clientes-error">
                <i className="fas fa-circle-exclamation"></i>
                {error}
              </div>
            )}

            <div className="clientes-form-grid">
              {esInternet ? (
                <>
                  <label className="saga-form-group">
                    <span>Tecnología</span>
                    <select
                      className="saga-select"
                      value={form.tecnologia}
                      onChange={(e) =>
                        setForm({ ...form, tecnologia: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="INALAMBRICO">INALAMBRICO</option>
                      <option value="FIBRA">FIBRA</option>
                      <option value="ETHERNET">ETHERNET</option>
                      <option value="OTRA">OTRA</option>
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>IP asignada</span>
                    <input
                      className="saga-input"
                      value={form.ip_asignada}
                      onChange={(e) =>
                        setForm({ ...form, ip_asignada: e.target.value })
                      }
                      placeholder="Ej. 10.10.20.15"
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>MAC cliente</span>
                    <input
                      className="saga-input"
                      value={form.mac_cliente}
                      onChange={(e) =>
                        setForm({ ...form, mac_cliente: e.target.value })
                      }
                      placeholder="Ej. AA:BB:CC:DD:EE:FF"
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Perfil de red</span>
                    <input
                      className="saga-input"
                      value={form.perfil_red}
                      onChange={(e) =>
                        setForm({ ...form, perfil_red: e.target.value })
                      }
                      placeholder="Ej. plan-300m"
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Router MikroTik</span>
                    <select
                      className="saga-select"
                      value={form.router_mikrotik_id}
                      onChange={(e) =>
                        setForm({ ...form, router_mikrotik_id: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="">Sin asignar</option>
                      {routers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo} · {r.nombre} ({r.estado})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>Nodo</span>
                    <select
                      className="saga-select"
                      value={form.nodo_id}
                      onChange={(e) =>
                        setForm({ ...form, nodo_id: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="">Sin asignar</option>
                      {nodos.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.codigo} · {n.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>Sector</span>
                    <select
                      className="saga-select"
                      value={form.sector_id}
                      onChange={(e) =>
                        setForm({ ...form, sector_id: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="">Sin asignar</option>
                      {sectores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.codigo} · {s.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>NAP</span>
                    <select
                      className="saga-select"
                      value={form.puerto_nap_id}
                      onChange={(e) =>
                        setForm({ ...form, puerto_nap_id: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="">Sin asignar</option>
                      {naps.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.codigo} · {p.nombre || "NAP"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group clientes-span-2">
                    <span>ID VLAN</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="1"
                      value={form.vlan_id}
                      onChange={(e) =>
                        setForm({ ...form, vlan_id: e.target.value })
                      }
                      placeholder="Opcional"
                      disabled={guardando}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="saga-form-group">
                    <span>Medio de conexión</span>
                    <select
                      className="saga-select"
                      value={form.medio_conexion}
                      onChange={(e) =>
                        setForm({ ...form, medio_conexion: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="ETHERNET">ETHERNET</option>
                      <option value="FIBRA">FIBRA</option>
                      <option value="INALAMBRICO">INALAMBRICO</option>
                      <option value="COAXIAL">COAXIAL</option>
                      <option value="OTRO">OTRO</option>
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>Modo de entrega</span>
                    <select
                      className="saga-select"
                      value={form.modo_entrega}
                      onChange={(e) =>
                        setForm({ ...form, modo_entrega: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="UNICAST">UNICAST</option>
                      <option value="MULTICAST">MULTICAST</option>
                      <option value="MIXTO">MIXTO</option>
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>Puerto cliente</span>
                    <input
                      className="saga-input"
                      value={form.puerto_cliente}
                      onChange={(e) =>
                        setForm({ ...form, puerto_cliente: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>ID Servidor Xtream</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="1"
                      value={form.servidor_xtream_id}
                      onChange={(e) =>
                        setForm({ ...form, servidor_xtream_id: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                  <label className="saga-form-group">
                    <span>Router MikroTik</span>
                    <select
                      className="saga-select"
                      value={form.router_mikrotik_id}
                      onChange={(e) =>
                        setForm({ ...form, router_mikrotik_id: e.target.value })
                      }
                      disabled={guardando}
                    >
                      <option value="">Sin asignar</option>
                      {routers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.codigo} · {r.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="saga-form-group">
                    <span>ID VLAN</span>
                    <input
                      className="saga-input"
                      type="number"
                      min="1"
                      value={form.vlan_id}
                      onChange={(e) =>
                        setForm({ ...form, vlan_id: e.target.value })
                      }
                      disabled={guardando}
                    />
                  </label>
                </>
              )}
            </div>
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              disabled={guardando}
              onClick={() => onClose?.()}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-primary"
              disabled={guardando}
            >
              {guardando ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>Guardando...
                </>
              ) : (
                <>
                  <i className="fas fa-save"></i>Guardar datos técnicos
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}