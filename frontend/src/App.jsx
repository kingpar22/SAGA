/* eslint-disable no-unused-vars */
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import Login from "./pages/Login/Login";
import Dashboard from "./pages/Dashboard/Dashboard";
import { API_URL } from "./servicios/api.js";

import "./App.css";

function App() {
    const [usuario, setUsuario] = useState(null);
    const [verificandoSesion, setVerificandoSesion] = useState(true);

    // ==========================================
    // LIMPIAR SESIÓN LOCAL
    // ==========================================
    const limpiarSesionLocal = () => {
        sessionStorage.removeItem("saga_usuario");
        sessionStorage.removeItem("saga_token");

        // Eliminamos datos del sistema anterior
        localStorage.removeItem("saga_usuario");
        localStorage.removeItem("saga_token");
    };

    // ==========================================
    // GUARDAR ACCESS TOKEN TEMPORAL
    // ==========================================
    const guardarSesionTemporal = (datosUsuario, token) => {
        sessionStorage.setItem("saga_usuario", JSON.stringify(datosUsuario));
        sessionStorage.setItem("saga_token", token);
        setUsuario(datosUsuario);
    };

    // ==========================================
    // RENOVAR SESIÓN CON COOKIE
    // ==========================================
    const renovarSesion = async () => {
        try {
            const respuesta = await fetch(`${API_URL}/auth/refresh`, {
                method: "POST",
                credentials: "include",
                headers: {
                    Authorization: `Bearer ${sessionStorage.getItem("saga_token") || ""}`,
                },
            });

            if (!respuesta.ok) {
                return false;
            }

            const datos = await respuesta.json();
            if (!datos.ok || !datos.token || !datos.usuario) {
                return false;
            }

            guardarSesionTemporal(datos.usuario, datos.token);
            return true;
        } catch (error) {
            console.error("Error renovando la sesión:", error);
            return false;
        }
    };

    // ==========================================
    // VERIFICAR SESIÓN AL ABRIR S.A.G.A.
    // ==========================================
    useEffect(() => {
        let cancelado = false;

        const verificarSesion = async () => {
            localStorage.removeItem("saga_usuario");
            localStorage.removeItem("saga_token");

            const token = sessionStorage.getItem("saga_token");
            const usuarioGuardado = sessionStorage.getItem("saga_usuario");

            // 1. Existe access token en sessionStorage
            if (token && usuarioGuardado) {
                try {
                    const respuesta = await fetch(`${API_URL}/usuarios/perfil`, {
                        method: "GET",
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });

                    if (respuesta.ok) {
                        const datosPerfil = await respuesta.json().catch(() => null);
                        const usuarioParseado =
                            datosPerfil?.usuario || JSON.parse(usuarioGuardado);

                        if (!cancelado) {
                            sessionStorage.setItem(
                                "saga_usuario",
                                JSON.stringify(usuarioParseado)
                            );
                            setUsuario(usuarioParseado);
                            setVerificandoSesion(false);
                        }
                        return;
                    }
                } catch (error) {
                    console.error("Error verificando JWT:", error);
                }

                sessionStorage.removeItem("saga_usuario");
                sessionStorage.removeItem("saga_token");
            }

            // 2. Intentar renovar mediante cookie HttpOnly (sesiones persistentes)
            const sesionRenovada = await renovarSesion();
            if (!cancelado) {
                if (!sesionRenovada) {
                    limpiarSesionLocal();
                    setUsuario(null);
                }
                setVerificandoSesion(false);
            }
        };

        verificarSesion();

        return () => {
            cancelado = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Revocación inmediata y sincronización de permisos en sesión activa
    useEffect(() => {
        if (!usuario?.id) return;
        const token = sessionStorage.getItem("saga_token");
        if (!token) return;

        const socketUrl = API_URL.replace(/\/api\/?$/, "");
        const socket = io(socketUrl, {
            auth: { token },
            transports: ["websocket", "polling"],
        });

        const expulsar = () => {
            limpiarSesionLocal();
            setUsuario(null);
        };

        socket.on("saga:sesion-revocada", expulsar);

        const actualizarPermisos = async () => {
            const actual = sessionStorage.getItem("saga_token");
            if (!actual) return;
            try {
                const r = await fetch(`${API_URL}/usuarios/mis-permisos`, {
                    headers: { Authorization: `Bearer ${actual}` },
                    cache: "no-store",
                });
                if (r.status === 401 || r.status === 403) {
                    expulsar();
                    return;
                }
                if (!r.ok) return;
                const data = await r.json();
                if (!data.ok || !Array.isArray(data.permisos)) return;

                setUsuario((prev) => {
                    if (!prev) return prev;
                    const next = {
                        ...prev,
                        permisos: data.permisos,
                        roles: Array.isArray(data.roles)
                            ? data.roles.map((rol) =>
                                  typeof rol === "string" ? { codigo: rol } : rol
                              )
                            : prev.roles,
                    };
                    sessionStorage.setItem("saga_usuario", JSON.stringify(next));
                    return next;
                });
            } catch {
                // Sin conexión: no expulsar por error transitorio de red
            }
        };

        const interval = setInterval(actualizarPermisos, 15000);
        const onFocus = () => {
            actualizarPermisos();
        };
        window.addEventListener("focus", onFocus);

        return () => {
            socket.disconnect();
            clearInterval(interval);
            window.removeEventListener("focus", onFocus);
        };
    }, [usuario?.id]);

    // ==========================================
    // LOGIN CORRECTO
    // ==========================================
    const iniciarSesion = (datosUsuario, token, mantenerSesion = false) => {
        limpiarSesionLocal();
        guardarSesionTemporal(datosUsuario, token);
    };

    // ==========================================
    // CERRAR SESIÓN
    // ==========================================
    const cerrarSesion = async () => {
        try {
            const respuesta = await fetch(`${API_URL}/auth/logout`, {
                method: "POST",
                credentials: "include",
                headers: {
                    Authorization: `Bearer ${sessionStorage.getItem("saga_token") || ""}`,
                },
            });

            const datos = await respuesta.json().catch(() => ({}));
            if (!respuesta.ok) {
                console.error(
                    "Error del servidor al cerrar sesión:",
                    datos.mensaje
                );
            }
        } catch (error) {
            console.error(
                "Error conectando con el servidor al cerrar sesión:",
                error
            );
        } finally {
            limpiarSesionLocal();
            setUsuario(null);
        }
    };

    if (verificandoSesion) {
        return <div>Verificando sesión...</div>;
    }

    return (
        <>
            {usuario ? (
                <Dashboard usuario={usuario} onLogout={cerrarSesion} />
            ) : (
                <Login onLogin={iniciarSesion} />
            )}
        </>
    );
}

export default App;