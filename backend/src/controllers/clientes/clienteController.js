const pool = require("../../config/database");

// ==========================================================
// UTILIDADES
// ==========================================================
const normalizarTexto = (valor) => {
    if (valor === undefined || valor === null) return null;
    const texto = String(valor).trim();
    return texto === "" ? null : texto;
};

const validarTipoPersona = (tipo) =>
    ["FISICA", "MORAL"].includes(tipo);

const validarEstado = (estado) =>
    ["ACTIVO", "INACTIVO", "BAJA"].includes(estado);

const generarFolio = async (conexion) => {
    // Bloquea la tabla de clientes durante la lectura/inserción de esta
    // transacción para evitar que dos altas obtengan el mismo consecutivo.
    const [filas] = await conexion.query(`
        SELECT folio
        FROM clientes
        WHERE folio REGEXP '^CLI-[0-9]+$'
        ORDER BY CAST(SUBSTRING(folio, 5) AS UNSIGNED) DESC
        LIMIT 1
        FOR UPDATE
    `);

    const ultimo = filas.length
        ? Number(String(filas[0].folio).replace("CLI-", ""))
        : 0;

    return `CLI-${String(ultimo + 1).padStart(6, "0")}`;
};

const obtenerDetallePorId = async (conexion, id) => {
    const [filas] = await conexion.query(`
        SELECT
            c.id,
            c.folio,
            c.tipo_persona,
            c.nombres,
            c.apellido_paterno,
            c.apellido_materno,
            c.nombre_comercial,
            c.fecha_alta,
            c.estado,
            c.origen,
            c.observaciones,
            c.created_at,
            c.updated_at,

            (
                SELECT cc.valor
                FROM contactos_cliente cc
                WHERE cc.cliente_id = c.id
                  AND cc.tipo IN ('TELEFONO', 'WHATSAPP')
                  AND cc.activo = 1
                ORDER BY cc.es_principal DESC, cc.id ASC
                LIMIT 1
            ) AS telefono,

            (
                SELECT cc.valor
                FROM contactos_cliente cc
                WHERE cc.cliente_id = c.id
                  AND cc.tipo = 'WHATSAPP'
                  AND cc.activo = 1
                ORDER BY cc.es_principal DESC, cc.id ASC
                LIMIT 1
            ) AS whatsapp,

            (
                SELECT cc.valor
                FROM contactos_cliente cc
                WHERE cc.cliente_id = c.id
                  AND cc.tipo = 'EMAIL'
                  AND cc.activo = 1
                ORDER BY cc.es_principal DESC, cc.id ASC
                LIMIT 1
            ) AS correo,

            d.id AS direccion_id,
            d.calle,
            d.numero_exterior,
            d.numero_interior,
            d.colonia,
            d.codigo_postal,
            d.municipio,
            d.estado_geografico,
            d.pais,
            d.referencias,
            d.latitud,
            d.longitud

        FROM clientes c
        LEFT JOIN direcciones_cliente d
          ON d.cliente_id = c.id
         AND d.activo = 1
         AND d.tipo = 'DOMICILIO'
        WHERE c.id = ?
        ORDER BY d.es_principal DESC, d.id ASC
        LIMIT 1
    `, [id]);

    return filas[0] || null;
};

// ==========================================================
// OBTENER CLIENTES
// ==========================================================
const obtenerClientes = async (req, res) => {
    try {
        const [clientes] = await pool.query(`
            SELECT
                c.id,
                c.folio,

                TRIM(
                    CONCAT_WS(
                        ' ',
                        c.nombres,
                        c.apellido_paterno,
                        c.apellido_materno
                    )
                ) AS nombre,

                c.tipo_persona,
                c.estado AS estado_cliente,
                c.fecha_alta,

                (
                    SELECT cc.valor
                    FROM contactos_cliente cc
                    WHERE cc.cliente_id = c.id
                      AND cc.tipo IN ('TELEFONO', 'WHATSAPP')
                      AND cc.activo = 1
                    ORDER BY cc.es_principal DESC, cc.id ASC
                    LIMIT 1
                ) AS telefono,

                (
                    SELECT cc.valor
                    FROM contactos_cliente cc
                    WHERE cc.cliente_id = c.id
                      AND cc.tipo = 'EMAIL'
                      AND cc.activo = 1
                    ORDER BY cc.es_principal DESC, cc.id ASC
                    LIMIT 1
                ) AS correo,

                pi.nombre AS plan_nombre,
                pi.velocidad_bajada_mbps,
                pi.velocidad_subida_mbps,
                pi.precio AS plan_precio,

                es.codigo AS estado_servicio_codigo,
                es.nombre AS estado_servicio

            FROM clientes c
            LEFT JOIN servicios s
                ON s.cliente_id = c.id
            LEFT JOIN servicios_internet si
                ON si.servicio_id = s.id
            LEFT JOIN planes_internet pi
                ON pi.id = si.plan_internet_id
            LEFT JOIN estados_servicio es
                ON es.id = s.estado_servicio_id
            ORDER BY c.id DESC
        `);

        return res.status(200).json({
            ok: true,
            total: clientes.length,
            clientes
        });
    } catch (error) {
        console.error("Error obteniendo clientes:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al obtener los clientes"
        });
    }
};

// ==========================================================
// OBTENER DETALLE
// ==========================================================
const obtenerClientePorId = async (req, res) => {
    try {
        const cliente = await obtenerDetallePorId(pool, req.params.id);

        if (!cliente) {
            return res.status(404).json({
                ok: false,
                mensaje: "Cliente no encontrado"
            });
        }

        return res.json({ ok: true, cliente });
    } catch (error) {
        console.error("Error obteniendo cliente:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al obtener el cliente"
        });
    }
};

// ==========================================================
// CREAR CLIENTE
// ==========================================================
const crearCliente = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const {
            tipo_persona = "FISICA",
            nombres,
            apellido_paterno,
            apellido_materno,
            nombre_comercial,
            telefono,
            whatsapp,
            correo,
            calle,
            numero_exterior,
            numero_interior,
            colonia,
            codigo_postal,
            municipio,
            estado_geografico,
            pais = "México",
            referencias,
            observaciones
        } = req.body || {};

        const tipo = String(tipo_persona || "").toUpperCase();
        const nombresLimpios = normalizarTexto(nombres);

        if (!validarTipoPersona(tipo)) {
            return res.status(400).json({
                ok: false,
                mensaje: "Tipo de persona no válido"
            });
        }

        if (!nombresLimpios) {
            return res.status(400).json({
                ok: false,
                mensaje: "El nombre del cliente es obligatorio"
            });
        }

        const telefonoLimpio = normalizarTexto(telefono);

        if (!telefonoLimpio) {
            return res.status(400).json({
                ok: false,
                mensaje: "El número de teléfono es obligatorio"
            });
        }

        if (!normalizarTexto(calle) || !normalizarTexto(numero_exterior) ||
            !normalizarTexto(colonia) || !normalizarTexto(codigo_postal) ||
            !normalizarTexto(municipio) || !normalizarTexto(estado_geografico)) {
            return res.status(400).json({
                ok: false,
                mensaje: "Calle, número exterior, colonia, código postal, municipio y estado son obligatorios"
            });
        }

        await conexion.beginTransaction();

        const folio = await generarFolio(conexion);
        const usuarioId = req.usuario?.id || null;

        const [resultado] = await conexion.query(`
            INSERT INTO clientes (
                folio,
                tipo_persona,
                nombres,
                apellido_paterno,
                apellido_materno,
                nombre_comercial,
                fecha_alta,
                estado,
                origen,
                observaciones,
                creado_por,
                actualizado_por
            )
            VALUES (?, ?, ?, ?, ?, ?, CURDATE(), 'ACTIVO', 'NUEVO', ?, ?, ?)
        `, [
            folio,
            tipo,
            nombresLimpios,
            normalizarTexto(apellido_paterno),
            normalizarTexto(apellido_materno),
            normalizarTexto(nombre_comercial),
            normalizarTexto(observaciones),
            usuarioId,
            usuarioId
        ]);

        const clienteId = resultado.insertId;

        const contactos = [
            ["TELEFONO", telefonoLimpio],
            ["WHATSAPP", normalizarTexto(whatsapp)],
            ["EMAIL", normalizarTexto(correo)]
        ].filter(([, valor]) => valor);

        for (const [tipoContacto, valor] of contactos) {
            await conexion.query(`
                INSERT INTO contactos_cliente (
                    cliente_id, tipo, valor, es_principal, activo
                )
                VALUES (?, ?, ?, 1, 1)
            `, [clienteId, tipoContacto, valor]);
        }

        const tieneDireccion = [
            calle,
            numero_exterior,
            numero_interior,
            colonia,
            codigo_postal,
            municipio,
            estado_geografico,
            referencias
        ].some((valor) => normalizarTexto(valor));

        if (tieneDireccion) {
            await conexion.query(`
                INSERT INTO direcciones_cliente (
                    cliente_id,
                    tipo,
                    calle,
                    numero_exterior,
                    numero_interior,
                    colonia,
                    codigo_postal,
                    municipio,
                    estado_geografico,
                    pais,
                    referencias,
                    es_principal,
                    activo
                )
                VALUES (?, 'DOMICILIO', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
            `, [
                clienteId,
                normalizarTexto(calle),
                normalizarTexto(numero_exterior),
                normalizarTexto(numero_interior),
                normalizarTexto(colonia),
                normalizarTexto(codigo_postal),
                normalizarTexto(municipio),
                normalizarTexto(estado_geografico),
                normalizarTexto(pais) || "México",
                normalizarTexto(referencias)
            ]);
        }

        await conexion.commit();

        const cliente = await obtenerDetallePorId(pool, clienteId);

        return res.status(201).json({
            ok: true,
            mensaje: "Cliente creado correctamente",
            cliente
        });
    } catch (error) {
        await conexion.rollback();
        console.error("Error creando cliente:", error);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                ok: false,
                mensaje: "No fue posible generar un folio único. Intenta nuevamente."
            });
        }

        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al crear el cliente"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// ACTUALIZAR CLIENTE
// ==========================================================
const actualizarCliente = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const id = Number(req.params.id);
        const {
            tipo_persona,
            nombres,
            apellido_paterno,
            apellido_materno,
            nombre_comercial,
            telefono,
            whatsapp,
            correo,
            calle,
            numero_exterior,
            numero_interior,
            colonia,
            codigo_postal,
            municipio,
            estado_geografico,
            pais,
            referencias,
            observaciones
        } = req.body || {};

        const tipo = String(tipo_persona || "").toUpperCase();
        const nombresLimpios = normalizarTexto(nombres);

        if (!id || !validarTipoPersona(tipo) || !nombresLimpios) {
            return res.status(400).json({
                ok: false,
                mensaje: "Datos del cliente no válidos"
            });
        }

        if (!normalizarTexto(telefono)) {
            return res.status(400).json({
                ok: false,
                mensaje: "El número de teléfono es obligatorio"
            });
        }

        if (!normalizarTexto(calle) || !normalizarTexto(numero_exterior) ||
            !normalizarTexto(colonia) || !normalizarTexto(codigo_postal) ||
            !normalizarTexto(municipio) || !normalizarTexto(estado_geografico)) {
            return res.status(400).json({
                ok: false,
                mensaje: "Calle, número exterior, colonia, código postal, municipio y estado son obligatorios"
            });
        }


        await conexion.beginTransaction();

        const [existe] = await conexion.query(
            "SELECT id FROM clientes WHERE id = ? FOR UPDATE",
            [id]
        );

        if (!existe.length) {
            await conexion.rollback();
            return res.status(404).json({
                ok: false,
                mensaje: "Cliente no encontrado"
            });
        }

        await conexion.query(`
            UPDATE clientes
            SET
                tipo_persona = ?,
                nombres = ?,
                apellido_paterno = ?,
                apellido_materno = ?,
                nombre_comercial = ?,
                observaciones = ?,
                actualizado_por = ?
            WHERE id = ?
        `, [
            tipo,
            nombresLimpios,
            normalizarTexto(apellido_paterno),
            normalizarTexto(apellido_materno),
            normalizarTexto(nombre_comercial),
            normalizarTexto(observaciones),
            req.usuario?.id || null,
            id
        ]);

        const actualizarContacto = async (tipoContacto, valor) => {
            const limpio = normalizarTexto(valor);

            const [actuales] = await conexion.query(`
                SELECT id
                FROM contactos_cliente
                WHERE cliente_id = ?
                  AND tipo = ?
                ORDER BY es_principal DESC, id ASC
                LIMIT 1
            `, [id, tipoContacto]);

            if (actuales.length) {
                await conexion.query(`
                    UPDATE contactos_cliente
                    SET valor = ?, activo = ?, es_principal = 1
                    WHERE id = ?
                `, [
                    limpio || "",
                    limpio ? 1 : 0,
                    actuales[0].id
                ]);
            } else if (limpio) {
                await conexion.query(`
                    INSERT INTO contactos_cliente (
                        cliente_id, tipo, valor, es_principal, activo
                    )
                    VALUES (?, ?, ?, 1, 1)
                `, [id, tipoContacto, limpio]);
            }
        };

        await actualizarContacto("TELEFONO", telefono);
        await actualizarContacto("WHATSAPP", whatsapp);
        await actualizarContacto("EMAIL", correo);

        const [direcciones] = await conexion.query(`
            SELECT id
            FROM direcciones_cliente
            WHERE cliente_id = ?
              AND tipo = 'DOMICILIO'
            ORDER BY es_principal DESC, id ASC
            LIMIT 1
        `, [id]);

        const direccionValores = [
            normalizarTexto(calle),
            normalizarTexto(numero_exterior),
            normalizarTexto(numero_interior),
            normalizarTexto(colonia),
            normalizarTexto(codigo_postal),
            normalizarTexto(municipio),
            normalizarTexto(estado_geografico),
            normalizarTexto(pais) || "México",
            normalizarTexto(referencias)
        ];

        const tieneDireccion = direccionValores
            .slice(0, 7)
            .concat(direccionValores[8])
            .some(Boolean);

        if (direcciones.length) {
            await conexion.query(`
                UPDATE direcciones_cliente
                SET
                    calle = ?,
                    numero_exterior = ?,
                    numero_interior = ?,
                    colonia = ?,
                    codigo_postal = ?,
                    municipio = ?,
                    estado_geografico = ?,
                    pais = ?,
                    referencias = ?,
                    es_principal = 1,
                    activo = ?
                WHERE id = ?
            `, [
                ...direccionValores,
                tieneDireccion ? 1 : 0,
                direcciones[0].id
            ]);
        } else if (tieneDireccion) {
            await conexion.query(`
                INSERT INTO direcciones_cliente (
                    cliente_id, tipo, calle, numero_exterior,
                    numero_interior, colonia, codigo_postal, municipio,
                    estado_geografico, pais, referencias,
                    es_principal, activo
                )
                VALUES (?, 'DOMICILIO', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
            `, [id, ...direccionValores]);
        }

        await conexion.commit();

        const cliente = await obtenerDetallePorId(pool, id);

        return res.json({
            ok: true,
            mensaje: "Cliente actualizado correctamente",
            cliente
        });
    } catch (error) {
        await conexion.rollback();
        console.error("Error actualizando cliente:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al actualizar el cliente"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// CAMBIAR ESTADO (NO ELIMINA)
// ==========================================================
const cambiarEstadoCliente = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const id = Number(req.params.id);
        const estado = String(req.body?.estado || "").toUpperCase();

        if (!id || !validarEstado(estado)) {
            return res.status(400).json({
                ok: false,
                mensaje: "Estado no válido"
            });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query(`
            SELECT id, estado
            FROM clientes
            WHERE id = ?
            FOR UPDATE
        `, [id]);

        if (!cliente) {
            await conexion.rollback();
            return res.status(404).json({
                ok: false,
                mensaje: "Cliente no encontrado"
            });
        }

        let serviciosAfectados = 0;
        let detalleAutomatizacion = "";

        if (estado === "INACTIVO") {
            const [[estadoActivo]] = await conexion.query(
                "SELECT id FROM estados_servicio WHERE codigo = 'ACTIVO' AND activo = 1 LIMIT 1"
            );
            const [[estadoSuspendido]] = await conexion.query(
                "SELECT id FROM estados_servicio WHERE codigo = 'SUSPENDIDO' AND activo = 1 LIMIT 1"
            );

            if (!estadoActivo || !estadoSuspendido) {
                throw new Error("No están configurados los estados ACTIVO/SUSPENDIDO de servicios");
            }

            const [resultadoServicios] = await conexion.query(`
                UPDATE servicios
                SET
                    estado_servicio_id = ?,
                    motivo_suspension = 'Cliente inactivado desde SAGA',
                    actualizado_por = ?
                WHERE cliente_id = ?
                  AND estado_servicio_id = ?
            `, [
                estadoSuspendido.id,
                req.usuario?.id || null,
                id,
                estadoActivo.id
            ]);

            serviciosAfectados = resultadoServicios.affectedRows;
            detalleAutomatizacion = `${serviciosAfectados} servicio(s) activo(s) suspendido(s) automáticamente`;
        }

        if (estado === "BAJA") {
            const [[estadoBaja]] = await conexion.query(
                "SELECT id FROM estados_servicio WHERE codigo = 'BAJA' AND activo = 1 LIMIT 1"
            );
            const [[estadoProcesoBaja]] = await conexion.query(
                "SELECT id FROM estados_servicio WHERE codigo = 'EN_PROCESO_BAJA' AND activo = 1 LIMIT 1"
            );

            if (!estadoBaja || !estadoProcesoBaja) {
                throw new Error("No están configurados los estados EN_PROCESO_BAJA/BAJA de servicios");
            }

            const [resultadoServicios] = await conexion.query(`
                UPDATE servicios
                SET
                    estado_servicio_id = ?,
                    actualizado_por = ?
                WHERE cliente_id = ?
                  AND estado_servicio_id <> ?
                  AND estado_servicio_id <> ?
            `, [
                estadoProcesoBaja.id,
                req.usuario?.id || null,
                id,
                estadoProcesoBaja.id,
                estadoBaja.id
            ]);

            serviciosAfectados = resultadoServicios.affectedRows;
            detalleAutomatizacion = `${serviciosAfectados} servicio(s) enviado(s) a proceso de baja`;
        }

        // Al reactivar al cliente NO se reactivan servicios automáticamente.
        await conexion.query(`
            UPDATE clientes
            SET estado = ?, actualizado_por = ?
            WHERE id = ?
        `, [estado, req.usuario?.id || null, id]);

        await conexion.commit();

        return res.json({
            ok: true,
            mensaje: `Cliente cambiado a ${estado}`,
            servicios_afectados: serviciosAfectados,
            automatizacion: detalleAutomatizacion
        });
    } catch (error) {
        await conexion.rollback();
        console.error("Error cambiando estado:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "No fue posible cambiar el estado del cliente y sus servicios"
        });
    } finally {
        conexion.release();
    }
};


// ==========================================================
// CATÁLOGOS PARA ALTA DE SERVICIO DE INTERNET
// ==========================================================
const obtenerCatalogosServicio = async (req, res) => {
    try {
        const [[tipos], [estados], [zonas], [planes], [paquetes_tv]] = await Promise.all([
            pool.query(`
                SELECT id, codigo, nombre
                FROM tipos_servicio
                WHERE activo = 1
                ORDER BY nombre
            `),
            pool.query(`
                SELECT id, codigo, nombre
                FROM estados_servicio
                WHERE activo = 1 AND es_final = 0
                ORDER BY id
            `),
            pool.query(`
                SELECT id, codigo, nombre
                FROM zonas
                WHERE estado = 'ACTIVA'
                ORDER BY nombre
            `),
            pool.query(`
                SELECT id, codigo, nombre, velocidad_bajada_mbps,
                       velocidad_subida_mbps, precio
                FROM planes_internet
                WHERE activo = 1
                  AND (vigente_desde IS NULL OR vigente_desde <= CURDATE())
                  AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())
                ORDER BY precio, nombre
            `),
            pool.query(`
                SELECT id, codigo, nombre, precio
                FROM paquetes_tv
                WHERE activo = 1
                ORDER BY precio, nombre
            `)
        ]);

        return res.json({ ok: true, tipos, estados, zonas, planes, paquetes_tv });
    } catch (error) {
        console.error("Error obteniendo catálogos de servicio:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "No fue posible cargar los catálogos del servicio"
        });
    }
};

// ==========================================================
// SERVICIOS DE UN CLIENTE
// ==========================================================
const obtenerServiciosCliente = async (req, res) => {
    try {
        const clienteId = Number(req.params.id);
        const [servicios] = await pool.query(`
            SELECT
                s.id,
                s.folio,
                s.nombre_servicio,
                s.fecha_alta,
                s.fecha_activacion,
                s.fecha_baja,
                s.dia_corte,
                s.dias_gracia,
                s.precio_personalizado,
                s.moneda,
                s.origen,
                s.migracion_verificada,
                s.suspension_automatica,
                s.reactivacion_automatica,
                s.observaciones,
                ts.codigo AS tipo_codigo,
                ts.nombre AS tipo_nombre,
                es.codigo AS estado_codigo,
                es.nombre AS estado_nombre,
                z.codigo AS zona_codigo,
                z.nombre AS zona_nombre,
                si.plan_internet_id,
                pi.codigo AS plan_codigo,
                pi.nombre AS plan_nombre,
                pi.velocidad_bajada_mbps,
                pi.velocidad_subida_mbps,
                pi.precio AS plan_precio,
                si.tecnologia,
                stv.paquete_tv_id,
                ptv.codigo AS paquete_tv_codigo,
                ptv.nombre AS paquete_tv_nombre,
                ptv.precio AS paquete_tv_precio
            FROM servicios s
            INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
            INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
            INNER JOIN zonas z ON z.id = s.zona_id
            LEFT JOIN servicios_internet si ON si.servicio_id = s.id
            LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
            LEFT JOIN servicios_tv stv ON stv.servicio_id = s.id
            LEFT JOIN paquetes_tv ptv ON ptv.id = stv.paquete_tv_id
            WHERE s.cliente_id = ?
            ORDER BY s.id DESC
        `, [clienteId]);

        return res.json({ ok: true, servicios });
    } catch (error) {
        console.error("Error obteniendo servicios del cliente:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "No fue posible cargar los servicios del cliente"
        });
    }
};

const generarFolioServicio = async (conexion) => {
    const [filas] = await conexion.query(`
        SELECT folio
        FROM servicios
        WHERE folio REGEXP '^SER-[0-9]+$'
        ORDER BY CAST(SUBSTRING(folio, 5) AS UNSIGNED) DESC
        LIMIT 1
        FOR UPDATE
    `);

    const ultimo = filas.length
        ? Number(String(filas[0].folio).replace("SER-", ""))
        : 0;

    return `SER-${String(ultimo + 1).padStart(6, "0")}`;
};

// ==========================================================
// AGREGAR SERVICIO DE INTERNET AL CLIENTE
// ==========================================================
const crearServicioInternet = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const {
            modo_registro = "NUEVO",
            zona_id,
            plan_internet_id,
            nombre_servicio,
            fecha_alta,
            dia_corte,
            dias_gracia = 0,
            precio_personalizado,
            suspension_automatica = true,
            reactivacion_automatica = true,
            observaciones
        } = req.body || {};

        const dia = Number(dia_corte);
        const gracia = Number(dias_gracia || 0);

        if (!clienteId || !zona_id || !plan_internet_id) {
            return res.status(400).json({
                ok: false,
                mensaje: "Zona y plan son obligatorios"
            });
        }

        if (dia_corte === "" || dia_corte === null || dia_corte === undefined ||
            !Number.isInteger(dia) || dia < 1 || dia > 31) {
            return res.status(400).json({
                ok: false,
                mensaje: "El día de corte es obligatorio y debe estar entre 1 y 31"
            });
        }


        if (!normalizarTexto(fecha_alta)) {
            return res.status(400).json({
                ok: false,
                mensaje: "La fecha de alta es obligatoria"
            });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query(
            "SELECT id FROM clientes WHERE id = ? FOR UPDATE",
            [clienteId]
        );
        if (!cliente) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado" });
        }

        const [[tipoInternet]] = await conexion.query(
            "SELECT id FROM tipos_servicio WHERE codigo = 'INTERNET' AND activo = 1 LIMIT 1"
        );
        const modo = String(modo_registro).toUpperCase() === "EXISTENTE" ? "EXISTENTE" : "NUEVO";
        const codigoEstadoInicial = modo === "EXISTENTE" ? "EN_MIGRACION" : "PENDIENTE_INSTALACION";

        const [[estadoValido]] = await conexion.query(
            "SELECT id FROM estados_servicio WHERE codigo = ? AND activo = 1 AND es_final = 0 LIMIT 1",
            [codigoEstadoInicial]
        );
        const [[zonaValida]] = await conexion.query(
            "SELECT id FROM zonas WHERE id = ? AND estado = 'ACTIVA' LIMIT 1",
            [zona_id]
        );
        const [[planValido]] = await conexion.query(`
            SELECT id
            FROM planes_internet
            WHERE id = ? AND activo = 1
              AND (vigente_desde IS NULL OR vigente_desde <= CURDATE())
              AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())
            LIMIT 1
        `, [plan_internet_id]);

        if (!tipoInternet || !estadoValido || !zonaValida || !planValido) {
            await conexion.rollback();
            return res.status(400).json({
                ok: false,
                mensaje: "Alguno de los catálogos seleccionados ya no está disponible"
            });
        }

        const folio = await generarFolioServicio(conexion);
        const usuarioId = req.usuario?.id || null;

        const [resultado] = await conexion.query(`
            INSERT INTO servicios (
                folio, cliente_id, tipo_servicio_id, estado_servicio_id,
                zona_id, nombre_servicio, fecha_alta, dia_corte, dias_gracia,
                precio_personalizado, moneda, suspension_automatica,
                reactivacion_automatica, origen, migracion_verificada, observaciones,
                creado_por, actualizado_por
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MXN', ?, ?, ?, ?, ?, ?, ?)
        `, [
            folio,
            clienteId,
            tipoInternet.id,
            estadoValido.id,
            zona_id,
            normalizarTexto(nombre_servicio),
            normalizarTexto(fecha_alta),
            dia_corte === "" || dia_corte === null || dia_corte === undefined ? null : dia,
            gracia,
            precio_personalizado === "" || precio_personalizado === null ||
                precio_personalizado === undefined ? null : Number(precio_personalizado),
            suspension_automatica ? 1 : 0,
            reactivacion_automatica ? 1 : 0,
            modo === "EXISTENTE" ? "MIGRACION_MANUAL" : "NUEVO",
            modo === "EXISTENTE" ? 0 : 0,
            normalizarTexto(observaciones),
            usuarioId,
            usuarioId
        ]);

        await conexion.query(`
            INSERT INTO servicios_internet (
                servicio_id, plan_internet_id
            )
            VALUES (?, ?)
        `, [
            resultado.insertId,
            plan_internet_id
        ]);

        await conexion.commit();

        return res.status(201).json({
            ok: true,
            mensaje: `Servicio ${folio} creado correctamente`,
            servicio_id: resultado.insertId,
            folio
        });
    } catch (error) {
        await conexion.rollback();
        console.error("Error creando servicio de Internet:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al crear el servicio de Internet"
        });
    } finally {
        conexion.release();
    }
};


// ==========================================================
// AGREGAR SERVICIO DE TELEVISIÓN AL CLIENTE
// Alta comercial: los datos técnicos de Xtream/red se completan después.
// ==========================================================
const crearServicioTV = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const {
            modo_registro = "NUEVO",
            zona_id,
            paquete_tv_id,
            nombre_servicio,
            fecha_alta,
            dia_corte,
            dias_gracia = 0,
            precio_personalizado,
            suspension_automatica = true,
            reactivacion_automatica = true,
            observaciones
        } = req.body || {};

        const dia = Number(dia_corte);
        const gracia = Number(dias_gracia || 0);

        if (!clienteId || !zona_id || !paquete_tv_id) {
            return res.status(400).json({
                ok: false,
                mensaje: "Zona y paquete de televisión son obligatorios"
            });
        }

        if (dia_corte === "" || dia_corte === null || dia_corte === undefined ||
            !Number.isInteger(dia) || dia < 1 || dia > 31) {
            return res.status(400).json({
                ok: false,
                mensaje: "El día de corte es obligatorio y debe estar entre 1 y 31"
            });
        }

        if (!normalizarTexto(fecha_alta)) {
            return res.status(400).json({
                ok: false,
                mensaje: "La fecha de alta es obligatoria"
            });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query(
            "SELECT id FROM clientes WHERE id = ? FOR UPDATE",
            [clienteId]
        );

        if (!cliente) {
            await conexion.rollback();
            return res.status(404).json({
                ok: false,
                mensaje: "Cliente no encontrado"
            });
        }

        const [[tipoTV]] = await conexion.query(
            "SELECT id FROM tipos_servicio WHERE codigo = 'TELEVISION' AND activo = 1 LIMIT 1"
        );

        const modo = String(modo_registro).toUpperCase() === "EXISTENTE" ? "EXISTENTE" : "NUEVO";
        const codigoEstadoInicial = modo === "EXISTENTE" ? "EN_MIGRACION" : "PENDIENTE_INSTALACION";

        const [[estadoPendiente]] = await conexion.query(
            "SELECT id FROM estados_servicio WHERE codigo = ? AND activo = 1 AND es_final = 0 LIMIT 1",
            [codigoEstadoInicial]
        );

        const [[zonaValida]] = await conexion.query(
            "SELECT id FROM zonas WHERE id = ? AND estado = 'ACTIVA' LIMIT 1",
            [zona_id]
        );

        const [[paqueteValido]] = await conexion.query(
            "SELECT id FROM paquetes_tv WHERE id = ? AND activo = 1 LIMIT 1",
            [paquete_tv_id]
        );

        if (!tipoTV || !estadoPendiente || !zonaValida || !paqueteValido) {
            await conexion.rollback();
            return res.status(400).json({
                ok: false,
                mensaje: "Alguno de los catálogos seleccionados ya no está disponible"
            });
        }

        const folio = await generarFolioServicio(conexion);
        const usuarioId = req.usuario?.id || null;

        const [resultado] = await conexion.query(`
            INSERT INTO servicios (
                folio, cliente_id, tipo_servicio_id, estado_servicio_id,
                zona_id, nombre_servicio, fecha_alta, dia_corte, dias_gracia,
                precio_personalizado, moneda, suspension_automatica,
                reactivacion_automatica, origen, migracion_verificada, observaciones,
                creado_por, actualizado_por
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MXN', ?, ?, ?, ?, ?, ?, ?)
        `, [
            folio,
            clienteId,
            tipoTV.id,
            estadoPendiente.id,
            zona_id,
            normalizarTexto(nombre_servicio),
            normalizarTexto(fecha_alta),
            dia_corte === "" || dia_corte === null || dia_corte === undefined ? null : dia,
            gracia,
            precio_personalizado === "" || precio_personalizado === null ||
                precio_personalizado === undefined ? null : Number(precio_personalizado),
            suspension_automatica ? 1 : 0,
            reactivacion_automatica ? 1 : 0,
            modo === "EXISTENTE" ? "MIGRACION_MANUAL" : "NUEVO",
            modo === "EXISTENTE" ? 0 : 0,
            normalizarTexto(observaciones),
            usuarioId,
            usuarioId
        ]);

        // Los demás campos de servicios_tv son técnicos y se completarán
        // durante el proceso de instalación/aprovisionamiento.
        await conexion.query(`
            INSERT INTO servicios_tv (
                servicio_id, paquete_tv_id
            )
            VALUES (?, ?)
        `, [
            resultado.insertId,
            paquete_tv_id
        ]);

        await conexion.commit();

        return res.status(201).json({
            ok: true,
            mensaje: `Servicio ${folio} creado correctamente`,
            servicio_id: resultado.insertId,
            folio
        });

    } catch (error) {
        await conexion.rollback();
        console.error("Error creando servicio de televisión:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al crear el servicio de televisión"
        });
    } finally {
        conexion.release();
    }
};


module.exports = {
    obtenerClientes,
    obtenerClientePorId,
    crearCliente,
    actualizarCliente,
    cambiarEstadoCliente,
    obtenerCatalogosServicio,
    obtenerServiciosCliente,
    crearServicioInternet,
    crearServicioTV
};
