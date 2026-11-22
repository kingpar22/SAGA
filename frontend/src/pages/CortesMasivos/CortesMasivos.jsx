
import { useState } from "react";
import { consultarSimulacionCortes } from "../../servicios/cortesService";

function CortesMasivos() {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [datos, setDatos] = useState(null);
  const [filtro, setFiltro] = useState("TODOS");
  const [desplazamiento, setDesplazamiento] = useState(0);

  const LIMITE = 100;

  const ejecutarSimulacion = async (offset = 0) => {
    setCargando(true);
    setError("");

    try {
      const resultado = await consultarSimulacionCortes({
        limite: LIMITE,
        desplazamiento: offset,
      });

      setDatos(resultado);
      setDesplazamiento(offset);
    } catch (err) {
      setDatos(null);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  const resultados = datos?.resultados || [];

  const filtrados = resultados.filter((servicio) => {
    if (filtro === "CANDIDATOS") {
      return servicio.candidato_corte;
    }

    if (filtro === "EXCLUIDOS") {
      return !servicio.candidato_corte;
    }

    return true;
  });

  const dinero = (valor) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
    }).format(Number(valor || 0));

  return (
    <div style={{ padding: "20px" }}>
      <header style={{ marginBottom: "24px" }}>
        <h2>Simulación de cortes masivos</h2>

        <p>
          Consulta los servicios candidatos a suspensión
          sin ejecutar cortes reales.
        </p>
      </header>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <button
          type="button"
          disabled={cargando}
          onClick={() => ejecutarSimulacion(0)}
        >
          {cargando
            ? "Consultando..."
            : "Ejecutar simulación"}
        </button>

        <select
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
        >
          <option value="TODOS">Todos</option>
          <option value="CANDIDATOS">Candidatos</option>
          <option value="EXCLUIDOS">Excluidos</option>
        </select>
      </div>

      {error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {error}
        </p>
      )}

      {datos && (
        <>
          <section
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            <div>
              <strong>Fecha:</strong>{" "}
              {datos.fecha_evaluacion}
            </div>

            <div>
              <strong>Revisados:</strong>{" "}
              {datos.revisados}
            </div>

            <div>
              <strong>Candidatos:</strong>{" "}
              {datos.candidatos}
            </div>

            <div>
              <strong>Excluidos:</strong>{" "}
              {datos.excluidos}
            </div>
          </section>

          <p>
            <strong>Modo:</strong> SIMULACIÓN.
            No se suspenderá ningún servicio.
          </p>

          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
              }}
            >
              <thead>
                <tr>
                  <th>Servicio</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Fecha de corte</th>
                  <th>Días de gracia</th>
                  <th>Saldo</th>
                  <th>Resultado</th>
                  <th>Motivos</th>
                </tr>
              </thead>

              <tbody>
                {filtrados.map((servicio) => (
                  <tr key={servicio.servicio_id}>
                    <td>{servicio.servicio_id}</td>
                    <td>{servicio.cliente_id}</td>
                    <td>{servicio.estado_servicio}</td>
                    <td>
                      {servicio.fecha_corte_referencia ||
                        "Sin configurar"}
                    </td>
                    <td>{servicio.dias_gracia ?? "-"}</td>
                    <td>
                      {dinero(servicio.saldo_exigible)}
                    </td>
                    <td>
                      {servicio.candidato_corte
                        ? "Candidato"
                        : "Excluido"}
                    </td>
                    <td>
                      {(servicio.razones || []).join(", ")}
                    </td>
                  </tr>
                ))}

                {filtrados.length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      No hay servicios para mostrar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div
            style={{
              display: "flex",
              gap: "12px",
              marginTop: "20px",
            }}
          >
            <button
              type="button"
              disabled={cargando || desplazamiento === 0}
              onClick={() =>
                ejecutarSimulacion(
                  Math.max(0, desplazamiento - LIMITE)
                )
              }
            >
              Anterior
            </button>

            <button
              type="button"
              disabled={
                cargando ||
                datos.siguiente_desplazamiento === null
              }
              onClick={() =>
                ejecutarSimulacion(
                  datos.siguiente_desplazamiento
                )
              }
            >
              Siguiente
            </button>
          </div>

          <p>
            Los resultados corresponden únicamente
            a la página consultada, no necesariamente
            a todos los servicios registrados.
          </p>
        </>
      )}
    </div>
  );
}

export default CortesMasivos;
