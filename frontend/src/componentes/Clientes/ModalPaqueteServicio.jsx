/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { apiRequest } from "../../servicios/apiClient";

export default function ModalPaqueteServicio({
  abierto,
  cliente,
  servicio,
  catalogos,
  onClose,
  onGuardado,
}) {
  const [planInternetId, setPlanInternetId] = useState("");
  const [paqueteTvId, setPaqueteTvId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto || !servicio) return;
    const planes = catalogos?.planes || [];
    const paquetesTv = catalogos?.paquetes_tv || [];
    setPlanInternetId(servicio.plan_internet_id || planes[0]?.id || "");
    setPaqueteTvId(servicio.paquete_tv_id || paquetesTv[0]?.id || "");
    setMotivo("");
    setError("");
    setGuardando(false);
  }, [abierto, servicio, catalogos]);

  if (!abierto || !cliente || !servicio) return null;

  const esInternet = servicio.tipo_codigo === "INTERNET";
  const esTv = servicio.tipo_codigo === "TELEVISION";
  const planes = catalogos?.planes || [];
  const paquetesTv = catalogos?.paquetes_tv || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (esInternet && !planInternetId) {
      setError("Selecciona un plan de Internet.");
      return;
    }
    if (esTv && !paqueteTvId) {
      setError("Selecciona un paquete de televisión.");
      return;
    }

    try {
      setGuardando(true);
      setError("");

      const datos = await apiRequest(
        `/clientes/${cliente.id}/servicios/${servicio.id}/paquete`,
        {
          method: "PATCH",
          body: JSON.stringify({
            plan_internet_id: esInternet ? Number(planInternetId) : undefined,
            paquete_tv_id: esTv ? Number(paqueteTvId) : undefined,
            motivo: motivo.trim(),
          }),
        }
      );

      if (typeof onGuardado === "function") {
        await onGuardado(datos.mensaje || "Paquete actualizado correctamente");
      }
      onClose?.();
    } catch (err) {
      setError(err.message || "No se pudo actualizar el paquete del servicio");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && !guardando && onClose?.()}
    >
      <div className="saga-modal clientes-modal">
        <div className="saga-modal-header">
          <div>
            <h2>Cambiar paquete del servicio</h2>
            <p>
              {servicio.folio} · {cliente.nombres || cliente.nombre || ""}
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
              <div className="saga-form-group clientes-span-2">
                <span>Paquete actual</span>
                <strong>
                  {esInternet
                    ? servicio.plan_nombre || "Sin plan"
                    : servicio.paquete_tv_nombre || "Sin paquete"}
                </strong>
              </div>

              {esInternet ? (
                <label className="saga-form-group clientes-span-2">
                  <span>Nuevo plan de Internet *</span>
                  <select
                    className="saga-select"
                    value={planInternetId}
                    onChange={(e) => setPlanInternetId(e.target.value)}
                    disabled={guardando}
                    required
                  >
                    <option value="">Selecciona un plan</option>
                    {planes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} · {p.velocidad_bajada_mbps}/{p.velocidad_subida_mbps} Mbps · $
                        {Number(p.precio).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="saga-form-group clientes-span-2">
                  <span>Nuevo paquete de televisión *</span>
                  <select
                    className="saga-select"
                    value={paqueteTvId}
                    onChange={(e) => setPaqueteTvId(e.target.value)}
                    disabled={guardando}
                    required
                  >
                    <option value="">Selecciona un paquete</option>
                    {paquetesTv.map((ptv) => (
                      <option key={ptv.id} value={ptv.id}>
                        {ptv.nombre} · ${Number(ptv.precio).toFixed(2)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="saga-form-group clientes-span-2">
                <span>Motivo del cambio</span>
                <textarea
                  className="saga-textarea"
                  rows="2"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  disabled={guardando}
                  placeholder="Opcional: upgrade de velocidad, ajuste comercial..."
                />
              </label>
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
                  <i className="fas fa-save"></i>Guardar paquete
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}