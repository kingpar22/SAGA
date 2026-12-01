import "./StatCard.css";

function StatCard({ titulo, valor, descripcion, icono }) {
    return (
        <article className="stat-card">

            <div className="stat-card-info">

                <span className="stat-title">
                    {titulo}
                </span>

                <strong className="stat-value">
                    {valor}
                </strong>

                <span className="stat-description">
                    {descripcion}
                </span>

            </div>

            <div className="stat-icon">
                <i className={icono}></i>
            </div>

        </article>
    );
}

export default StatCard;
