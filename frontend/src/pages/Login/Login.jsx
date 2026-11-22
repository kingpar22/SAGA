import { useState } from "react";
import "./Login.css";
import logo from "../../assets/logo-saga.jpeg";
import { API_URL } from "../../servicios/api.js";

function Login({ onLogin }) {
    const [mostrarPassword, setMostrarPassword] = useState(false);

    const [usuario, setUsuario] = useState("");
    const [password, setPassword] = useState("");
    const [recordarme, setRecordarme] = useState(false);

    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState("");

    const manejarSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setCargando(true);

        try {
            const respuesta = await fetch(
                `${API_URL}/auth/login`,
                {
                    method: "POST",

                    credentials: "include",

                    headers: {
                        "Content-Type": "application/json",
                    },

                    body: JSON.stringify({
                        username: usuario,
                        password: password,
                        mantenerSesion: recordarme
                    }),
                }
            );

            const datos = await respuesta.json();


            if (!respuesta.ok) {
                setError(
                    datos.mensaje ||
                    "Usuario o contraseña incorrectos."
                );
                return;
            }

            if (datos.ok) {
                onLogin(
                    datos.usuario,
                    datos.token,
                    recordarme
                );
            }

        } catch (error) {
            console.error(
                "Error al iniciar sesión:",
                error
            );

            setError(
                "No se pudo conectar con el servidor."
            );

        } finally {
            setCargando(false);
        }
    };

    return (
        <main className="login-container">

            {/* Elementos decorativos del fondo */}
            <div className="login-decoration decoration-one"></div>
            <div className="login-decoration decoration-two"></div>

            {/* Tarjeta de inicio de sesión */}
            <section className="login-card">

                {/* Encabezado */}
                <header className="login-header">

                    <div className="login-logo">
                        <img
                            src={logo}
                            alt="Logotipo de S.A.G.A."
                        />
                    </div>

                    <h1>Bienvenido</h1>

                </header>

                {/* Formulario */}
                <form
                    onSubmit={manejarSubmit}
                    className="login-form"
                >

                    {/* Usuario */}
                    <div className="form-group">

                        <label htmlFor="usuario">
                            Usuario
                        </label>

                        <input
                            type="text"
                            id="usuario"
                            name="usuario"
                            placeholder="Ingresa tu nombre de usuario"
                            value={usuario}
                            onChange={(e) =>
                                setUsuario(e.target.value)
                            }
                            autoComplete="username"
                            disabled={cargando}
                            required
                        />

                    </div>

                    {/* Contraseña */}
                    <div className="form-group">

                        <label htmlFor="password">
                            Contraseña
                        </label>

                        <div className="password-container">

                            <input
                                type={
                                    mostrarPassword
                                        ? "text"
                                        : "password"
                                }
                                id="password"
                                name="password"
                                placeholder="Ingresa tu contraseña"
                                value={password}
                                onChange={(e) =>
                                    setPassword(e.target.value)
                                }
                                autoComplete="current-password"
                                disabled={cargando}
                                required
                            />

                            <button
                                type="button"
                                className="toggle-password"
                                onClick={() =>
                                    setMostrarPassword(
                                        !mostrarPassword
                                    )
                                }
                                aria-label={
                                    mostrarPassword
                                        ? "Ocultar contraseña"
                                        : "Mostrar contraseña"
                                }
                            >
                                {mostrarPassword
                                    ? "Ocultar"
                                    : "Mostrar"}
                            </button>

                        </div>

                    </div>

                    {/* Mensaje de error */}
                    {error && (
                        <div className="login-error">
                            {error}
                        </div>
                    )}

                    {/* Opciones */}
                    <div className="login-options">

                        <label className="remember-option">

                            <input
                                type="checkbox"
                                checked={recordarme}
                                onChange={(e) =>
                                    setRecordarme(
                                        e.target.checked
                                    )
                                }
                                disabled={cargando}
                            />

                            <span>
                                Mantener sesión iniciada
                            </span>

                        </label>

                        <a
                            href="#"
                            onClick={(e) => e.preventDefault()}
                        >
                            ¿Olvidaste tu contraseña?
                        </a>

                    </div>

                    {/* Botón */}
                    <button
                        type="submit"
                        className="login-button"
                        disabled={cargando}
                    >
                        {cargando
                            ? "Iniciando sesión..."
                            : "Iniciar sesión"}
                    </button>

                </form>

                {/* Pie de tarjeta */}
                <footer className="login-footer">

                    <p>
                        Sistema de Administración y Gestión Administrativa
                    </p>

                    <span>
                        S.A.G.A. © 2026
                    </span>

                </footer>

            </section>

        </main>
    );
}

export default Login;