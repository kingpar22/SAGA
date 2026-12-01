export default function SagaAlert({
  tipo = "info",
  mensaje,
  onClose,
  style,
}) {
  if (!mensaje) return null;

  const clases = {
    error: "saga-form-error",
    success: "saga-form-success",
    warning: "saga-form-warning",
    info: "saga-form-info",
  };

  return (
    <div
      className={clases[tipo] || "saga-form-info"}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        ...style,
      }}
      role="alert"
    >
      <span>{mensaje}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar mensaje"
          style={{
            background: "transparent",
            border: "none",
            color: "inherit",
            fontSize: 16,
            fontWeight: 800,
            cursor: "pointer",
            lineHeight: 1,
            padding: "2px 6px",
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}