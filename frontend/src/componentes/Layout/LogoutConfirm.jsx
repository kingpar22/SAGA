import "./LogoutConfirm.css";
export default function LogoutConfirm({ abierto, onCancelar, onConfirmar }) {
  if (!abierto) return null;
  return <div className="saga-logout-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCancelar(); }}>
    <div className="saga-logout-modal" role="dialog" aria-modal="true" aria-labelledby="saga-logout-title">
      <div className="saga-logout-symbol"><i className="fas fa-right-from-bracket" /></div>
      <h2 id="saga-logout-title">¿Cerrar sesión?</h2>
      <p>Saldrás de SAGA en este dispositivo. Para volver a entrar tendrás que iniciar sesión nuevamente.</p>
      <div className="saga-logout-actions"><button type="button" onClick={onCancelar}>Cancelar</button><button type="button" className="saga-logout-accept" onClick={onConfirmar}>Sí, cerrar sesión</button></div>
    </div>
  </div>;
}
