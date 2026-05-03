import { useEffect, useState } from 'react';

function App() {
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    fetch('http://localhost:3000')
      .then(res => res.text())
      .then(data => setMensaje(data))
      .catch(err => console.error(err));
  }, []);

  return (
    <div style={{ padding: '20px' }}>
      <h1>Mi proyecto</h1>
      <p>Respuesta del backend:</p>
      <strong>{mensaje}</strong>
    </div>
  );
}

export default App;