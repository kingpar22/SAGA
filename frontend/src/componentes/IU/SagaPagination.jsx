export default function SagaPagination({
  paginaActual,
  totalPaginas,
  totalItems,
  tamanoPagina,
  onCambiarPagina,
}) {
  if (!totalItems || totalPaginas <= 1) return null;

  const inicio = (paginaActual - 1) * tamanoPagina + 1;
  const fin = Math.min(paginaActual * tamanoPagina, totalItems);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        padding: "10px 14px",
        borderTop: "1px solid var(--saga-border-light)",
        fontSize: 13,
      }}
    >
      <span className="saga-text-muted">
        Mostrando <strong>{inicio}</strong>–<strong>{fin}</strong> de{" "}
        <strong>{totalItems}</strong> registros
      </span>

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          className="saga-btn saga-btn-secondary"
          style={{ minHeight: 32, padding: "4px 10px" }}
          disabled={paginaActual <= 1}
          onClick={() => onCambiarPagina(paginaActual - 1)}
        >
          Anterior
        </button>
        <span style={{ fontWeight: 700 }}>
          Página {paginaActual} de {totalPaginas}
        </span>
        <button
          type="button"
          className="saga-btn saga-btn-secondary"
          style={{ minHeight: 32, padding: "4px 10px" }}
          disabled={paginaActual >= totalPaginas}
          onClick={() => onCambiarPagina(paginaActual + 1)}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}