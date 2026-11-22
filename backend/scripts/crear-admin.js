const bcrypt = require("bcrypt");
const pool = require("../src/config/database");

async function crearAdministrador() {
    const username = "admin";
    const password = "123456";
    const nombreMostrar = "Administrador S.A.G.A.";

    let connection;

    try {
        connection = await pool.getConnection();

        // Verificar si el usuario ya existe
        const [usuarios] = await connection.query(
            "SELECT id FROM usuarios WHERE username = ?",
            [username]
        );

        if (usuarios.length > 0) {
            console.log("⚠️ El usuario admin ya existe.");
            return;
        }

        // Buscar el rol administrador
        const [roles] = await connection.query(
            "SELECT id FROM roles WHERE codigo = ?",
            ["ADMINISTRADOR"]
        );

        if (roles.length === 0) {
            throw new Error("No existe el rol ADMINISTRADOR.");
        }

        // Generar hash seguro de la contraseña
        const passwordHash = await bcrypt.hash(password, 12);

        await connection.beginTransaction();

        // Crear usuario
        const [resultado] = await connection.query(
            `INSERT INTO usuarios
                (username, password_hash, nombre_mostrar, estado, acceso_todas_zonas)
             VALUES (?, ?, ?, 'ACTIVO', 1)`,
            [username, passwordHash, nombreMostrar]
        );

        const usuarioId = resultado.insertId;
        const rolId = roles[0].id;

        // Asignar rol
        await connection.query(
            `INSERT INTO usuario_roles (usuario_id, rol_id)
             VALUES (?, ?)`,
            [usuarioId, rolId]
        );

        await connection.commit();

        console.log("======================================");
        console.log("✅ Administrador creado correctamente");
        console.log(`👤 Usuario: ${username}`);
        console.log("🔐 Contraseña inicial: 123456");
        console.log(`🆔 ID: ${usuarioId}`);
        console.log("======================================");
        console.log("⚠️ Esta contraseña deberá cambiarse después.");

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("❌ Error al crear administrador:");
        console.error(error.message);

    } finally {
        if (connection) {
            connection.release();
        }

        await pool.end();
    }
}

crearAdministrador();
