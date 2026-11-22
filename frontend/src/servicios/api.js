// ==========================================
// URL BASE DEL BACKEND
// ==========================================

// Obtiene automáticamente el host desde
// donde se está abriendo S.A.G.A.
//
// Laptop:
// http://localhost:5173
// -> http://localhost:3000
//
// Teléfono:
// http://192.168.1.74:5173
// -> http://192.168.1.74:3000

const HOST = window.location.hostname;

export const API_URL =
    `http://${HOST}:3000/api`;