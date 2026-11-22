import { useMemo, useState } from "react";
import "./Plantillas.css";

function Plantillas() {
    const [busqueda, setBusqueda] = useState("");
    const [registrosPorPagina, setRegistrosPorPagina] = useState(10);
    const [paginaActual, setPaginaActual] = useState(1);

    // Datos de prueba. Posteriormente se obtendrán desde MariaDB.
    const plantillas = [
        {
            id: 1,
            nombre: "Mensaje WhatsApp de bienvenida",
            creado: "24/07/2025 15:45",
            actualizacion: "24/07/2025 15:45",
        },
        {
            id: 2,
            nombre: "Soporte técnico",
            creado: "24/07/2025 15:45",
            actualizacion: "24/07/2025 15:45",
        },
        {
            id: 3,
            nombre: "Aviso personalizado",
            creado: "24/07/2025 15:45",
            actualizacion: "24/07/2025 15:45",
        },
        {
            id: 4,
            nombre: "Ticket de pago",
            creado: "25/07/2025 10:20",
            actualizacion: "25/07/2025 10:20",
        },
        {
            id: 5,
            nombre: "Contrato de servicio",
            creado: "26/07/2025 09:30",
            actualizacion: "27/07/2025 11:15",
        },
        {
            id: 6,
            nombre: "Orden de instalación",
            creado: "28/07/2025 12:00",
            actualizacion: "28/07/2025 12:00",
        },
        {
            id: 7,
            nombre: "Reporte de mantenimiento",
            creado: "29/07/2025 08:15",
            actualizacion: "30/07/2025 14:25",
        },
        {
            id: 8,
            nombre: "Aviso de pago pendiente",
            creado: "30/07/2025 16:40",
            actualizacion: "30/07/2025 16:40",
        },
        {
            id: 9,
            nombre: "Comprobante de pago",
            creado: "01/08/2025 10:00",
            actualizacion: "01/08/2025 10:00",
        },
        {
            id: 10,
            nombre: "Reporte de visita técnica",
            creado: "02/08/2025 13:30",
            actualizacion: "03/08/2025 09:10",
        },
        {
            id: 11,
            nombre: "Aviso de suspensión",
            creado: "04/08/2025 11:20",
            actualizacion: "04/08/2025 11:20",
        },
        {
            id: 12,
            nombre: "Solicitud de servicio",
            creado: "05/08/2025 08:45",
            actualizacion: "05/08/2025 08:45",
        },
    ];

    // Filtrar las plantillas por nombre.
    const plantillasFiltradas = useMemo(() => {
        return plantillas.filter((plantilla) =>
            plantilla.nombre.toLowerCase().includes(busqueda.toLowerCase())
        );
    }, [busqueda]);

    const totalPaginas = Math.max(
        1,
        Math.ceil(plantillasFiltradas.length / registrosPorPagina)
    );

    const indiceInicial = (paginaActual - 1) * registrosPorPagina;

    const plantillasPaginadas = plantillasFiltradas.slice(
        indiceInicial,
        indiceInicial + registrosPorPagina
    );

    const cambiarBusqueda = (valor) => {
        setBusqueda(valor);
        setPaginaActual(1);
    };

    const cambiarRegistros = (valor) => {
        setRegistrosPorPagina(Number(valor));
        setPaginaActual(1);
    };

    const limpiarFiltros = () => {
        setBusqueda("");
        setRegistrosPorPagina(10);
        setPaginaActual(1);
    };

    return (
        <div className="plantillas-page">

            {/* Encabezado */}
            <div className="plantillas-header">
                <div>
                    <span className="plantillas-etiqueta">
                        ADMINISTRACIÓN
                    </span>

                    <h2>
                        <i className="fas fa-file-alt"></i>
                        Plantillas
                    </h2>

                    <p>
                        Consulta y organiza las plantillas y documentos
                        utilizados por ZaguNet.
                    </p>
                </div>

                <button
                    type="button"
                    className="btn-nueva-plantilla"
                    title="Función pendiente"
                >
                    <i className="fas fa-plus"></i>
                    Nueva plantilla
                </button>
            </div>

            {/* Tabla */}
            <section className="plantillas-contenedor">

                {/* Barra de herramientas */}
                <div className="plantillas-toolbar">

                    <div className="plantillas-toolbar-izquierda">

                        <label className="selector-registros">
                            Mostrar

                            <select
                                value={registrosPorPagina}
                                onChange={(e) =>
                                    cambiarRegistros(e.target.value)
                                }
                            >
                                <option value={5}>5</option>
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>

                            registros
                        </label>

                        <button
                            type="button"
                            className="btn-limpiar-filtros"
                            onClick={limpiarFiltros}
                        >
                            <i className="fas fa-filter-circle-xmark"></i>
                            Limpiar filtros
                        </button>

                    </div>

                    <label className="plantillas-buscar">
                        <span>Buscar:</span>

                        <div className="plantillas-input-buscar">
                            <i className="fas fa-search"></i>

                            <input
                                type="text"
                                placeholder="Buscar plantilla..."
                                value={busqueda}
                                onChange={(e) =>
                                    cambiarBusqueda(e.target.value)
                                }
                            />
                        </div>
                    </label>

                </div>

                {/* Tabla de registros */}
                <div className="plantillas-tabla-scroll">

                    <table className="plantillas-tabla">

                        <thead>
                            <tr>
                                <th>Nombre</th>
                                <th>Creado</th>
                                <th>Última actualización</th>
                                <th>Acción</th>
                            </tr>
                        </thead>

                        <tbody>
                            {/* Filtros por columna */}
                            <tr className="fila-filtros">
                                <td>
                                    <input
                                        type="text"
                                        placeholder="Buscar nombre"
                                        value={busqueda}
                                        onChange={(e) =>
                                            cambiarBusqueda(e.target.value)
                                        }
                                    />
                                </td>

                                <td>
                                    <span className="filtro-no-disponible">
                                        —
                                    </span>
                                </td>

                                <td>
                                    <span className="filtro-no-disponible">
                                        —
                                    </span>
                                </td>

                                <td>
                                    <span className="filtro-no-disponible">
                                        —
                                    </span>
                                </td>
                            </tr>

                            {plantillasPaginadas.length > 0 ? (
                                plantillasPaginadas.map((plantilla) => (
                                    <tr key={plantilla.id}>

                                        <td>
                                            <div className="plantilla-nombre">
                                                <div className="plantilla-icono">
                                                    <i className="fas fa-file-lines"></i>
                                                </div>

                                                <span>{plantilla.nombre}</span>
                                            </div>
                                        </td>

                                        <td>{plantilla.creado}</td>

                                        <td>{plantilla.actualizacion}</td>

                                        <td>
                                            <div className="plantilla-acciones">

                                                <button
                                                    type="button"
                                                    className="plantilla-accion ver"
                                                    title="Consultar plantilla"
                                                >
                                                    <i className="fas fa-eye"></i>
                                                </button>

                                                <button
                                                    type="button"
                                                    className="plantilla-accion editar"
                                                    title="Editar plantilla"
                                                >
                                                    <i className="fas fa-pen"></i>
                                                </button>

                                                <button
                                                    type="button"
                                                    className="plantilla-accion eliminar"
                                                    title="Eliminar plantilla"
                                                >
                                                    <i className="fas fa-trash"></i>
                                                </button>

                                            </div>
                                        </td>

                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="4">
                                        <div className="plantillas-sin-resultados">
                                            <i className="fas fa-folder-open"></i>
                                            <p>No se encontraron plantillas.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>

                    </table>

                </div>

                {/* Pie de tabla */}
                <div className="plantillas-pie">

                    <p>
                        Mostrando{" "}
                        {plantillasFiltradas.length === 0
                            ? 0
                            : indiceInicial + 1}
                        {" "}a{" "}
                        {Math.min(
                            indiceInicial + registrosPorPagina,
                            plantillasFiltradas.length
                        )}
                        {" "}de {plantillasFiltradas.length} registros
                    </p>

                    <div className="plantillas-paginacion">

                        <button
                            type="button"
                            disabled={paginaActual === 1}
                            onClick={() =>
                                setPaginaActual((pagina) => pagina - 1)
                            }
                        >
                            Anterior
                        </button>

                        <span>
                            {paginaActual} / {totalPaginas}
                        </span>

                        <button
                            type="button"
                            disabled={paginaActual === totalPaginas}
                            onClick={() =>
                                setPaginaActual((pagina) => pagina + 1)
                            }
                        >
                            Siguiente
                        </button>

                    </div>

                </div>

            </section>

        </div>
    );
}

export default Plantillas;