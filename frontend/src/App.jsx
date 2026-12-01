/* eslint-disable no-unused-vars */
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import Login from "./pages/Login/Login";
import Dashboard from "./pages/Dashboard/Dashboard";
import { API_URL } from "./servicios/api.js";

import "./App.css";

function App() {

    const [usuario, setUsuario] = useState(null);

    const [verificandoSesion, setVerificandoSesion] =
        useState(true);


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
    const guardarSesionTemporal = (
        datosUsuario,
        token
    ) => {

        sessionStorage.setItem(
            "saga_usuario",
            JSON.stringify(datosUsuario)
        );

        sessionStorage.setItem(
            "saga_token",
            token
        );

        setUsuario(datosUsuario);
    };


    // ==========================================
    // RENOVAR SESIÓN CON COOKIE
    // ==========================================
    const renovarSesion = async () => {

        try {

            const respuesta = await fetch(
                `${API_URL}/auth/refresh`,
                {
                    method: "POST",

                    // Permite enviar la cookie HttpOnly
                    credentials: "include",
                    headers: { Authorization: `Bearer ${sessionStorage.getItem("saga_token") || ""}` }
                }
            );


            if (!respuesta.ok) {
                return false;
            }


            const datos = await respuesta.json();


            if (!datos.ok) {
                return false;
            }


            guardarSesionTemporal(
                datos.usuario,
                datos.token
            );


            return true;

        } catch (error) {

            console.error(
                "Error renovando la sesión:",
                error
            );

            return false;
        }
    };


    // ==========================================
    // VERIFICAR SESIÓN AL ABRIR S.A.G.A.
    // ==========================================
    useEffect(() => {

        const verificarSesion = async () => {

            // Limpiamos cualquier sistema antiguo
            localStorage.removeItem("saga_usuario");
            localStorage.removeItem("saga_token");


            const token =
                sessionStorage.getItem("saga_token");

            const usuarioGuardado =
                sessionStorage.getItem("saga_usuario");


            // ======================================
            // 1. EXISTE ACCESS TOKEN TEMPORAL
            // ======================================
            if (token && usuarioGuardado) {

                try {

                    const respuesta = await fetch(
                        `${API_URL}/usuarios/perfil`,
                        {
                            method: "GET",

                            headers: {
                                Authorization:
                                    `Bearer ${token}`
                            }
                        }
                    );


                    // JWT todavía válido
                    if (respuesta.ok) {

                        setUsuario(
                            JSON.parse(usuarioGuardado)
                        );

                        setVerificandoSesion(false);

                        return;
                    }


                } catch (error) {

                    console.error(
                        "Error verificando JWT:",
                        error
                    );
                }


                // JWT expiró o es inválido
                sessionStorage.removeItem(
                    "saga_usuario"
                );

                sessionStorage.removeItem(
                    "saga_token"
                );
            }


            // ======================================
            // 2. INTENTAR REFRESH TOKEN
            // ======================================
            const sesionRenovada =
                await renovarSesion();


            if (!sesionRenovada) {

                limpiarSesionLocal();

                setUsuario(null);
            }


            setVerificandoSesion(false);
        };


        verificarSesion();

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);


    // Revocación inmediata: escucha el evento de sesión cerrada.
    useEffect(() => {
        const token = sessionStorage.getItem("saga_token");
        if (!token) return;
        const socket = io(API_URL.replace(/\/api\/?$/, ''), { auth: { token }, transports: ['websocket', 'polling'] });
        const expulsar = () => { limpiarSesionLocal(); setUsuario(null); };
        socket.on('saga:sesion-revocada', expulsar);
        const actualizarPermisos = async () => {
            const actual = sessionStorage.getItem('saga_token');
            if (!actual) return;
            try {
                const r = await fetch(`${API_URL}/usuarios/mis-permisos`, { headers: { Authorization: `Bearer ${actual}` }, cache: 'no-store' });
                if (r.status === 401) { expulsar(); return; }
                if (!r.ok) return;
                const data = await r.json();
                if (!data.ok || !Array.isArray(data.permisos)) return;
                setUsuario(prev => {
                    if (!prev) return prev;
                    const next = {
                        ...prev,
                        permisos: data.permisos,
                        roles: Array.isArray(data.roles)
                            ? data.roles.map((rol) =>
                                typeof rol === "string"
                                    ? { codigo: rol }
                                    : rol
                            )
                            : prev.roles,
                    };
                    sessionStorage.setItem('saga_usuario', JSON.stringify(next));
                    return next;
                });
            } catch (e) {/* La API seguirá protegiendo las operaciones aunque no haya red. */ }
        };
        socket.on('saga:permisos-actualizados', actualizarPermisos);
        // Respaldo ante desconexiones de red: verifica periódicamente.
        const verificar = async () => {
            const current = sessionStorage.getItem('saga_token'); if (!current) return;
            try {
                const r = await fetch(`${API_URL}/usuarios/perfil`, { headers: { Authorization: `Bearer ${current}` } });
                if (r.status === 401 || r.status === 403) expulsar();
            } catch (e) {/* Sin conexión: no confundir con sesión revocada */ }
        };
        const interval = setInterval(() => { verificar(); actualizarPermisos(); }, 15000);
        actualizarPermisos();
        const onFocus = () => { verificar(); actualizarPermisos(); };
        window.addEventListener('focus', onFocus);
        return () => { socket.disconnect(); clearInterval(interval); window.removeEventListener('focus', onFocus); };
    }, [usuario?.id]);

    // ==========================================
    // LOGIN CORRECTO
    // ==========================================
    const iniciarSesion = (
        datosUsuario,
        token
    ) => {

        limpiarSesionLocal();


        // El Access Token siempre es temporal.
        // La persistencia real depende de la
        // cookie HttpOnly creada por el backend.
        guardarSesionTemporal(
            datosUsuario,
            token
        );
    };


    // ==========================================
    // CERRAR SESIÓN
    // ==========================================
    const cerrarSesion = async () => {

        try {

            const respuesta = await fetch(
                `${API_URL}/auth/logout`,
                {
                    method: "POST",
                    credentials: "include",
                    headers: { Authorization: `Bearer ${sessionStorage.getItem("saga_token") || ""}` }
                }
            );


            const datos = await respuesta.json();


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

            // Borrar JWT y usuario del navegador
            limpiarSesionLocal();

            // Regresar al Login
            setUsuario(null);
        }
    };


    // ==========================================
    // CARGANDO
    // ==========================================
    if (verificandoSesion) {

        return (
            <div>
                Verificando sesión...
            </div>
        );
    }


    // ==========================================
    // INTERFAZ
    // ==========================================
    return (
        <>
            {usuario ? (

                <Dashboard
                    usuario={usuario}
                    onLogout={cerrarSesion}
                />

            ) : (

                <Login
                    onLogin={iniciarSesion}
                />

            )}
        </>
    );
}

export default App;