const pool = require("./src/config/database");

async function probarConexion() {
    try {
        const connection = await pool.getConnection();

        console.log("✅ Conexión a MariaDB exitosa");
        console.log("Base de datos:", process.env.DB_NAME);

        const [rows] = await connection.query(
            "SELECT DATABASE() AS base_datos, VERSION() AS version"
        );

        console.log("Información:", rows[0]);

        connection.release();
        await pool.end();

        process.exit(0);

    } catch (error) {
        console.error("❌ Error al conectar con MariaDB:");
        console.error(error.message);

        process.exit(1);
    }
}

probarConexion();