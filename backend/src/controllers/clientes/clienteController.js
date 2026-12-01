const crypto = require("crypto");
const pool = require("../../config/database");

// ==========================================================
// UTILIDADES Y SEGURIDAD DE CREDENCIALES
// ==========================================================
const normalizarTexto = (valor) => {
    if (valor === undefined || valor === null) return null;
    const texto = String(valor).trim();
    return texto === "" ? null : texto;
};

const normalizarIdOpcional = (valor) => {
    if (valor === undefined || valor === null || valor === "") return null;
    const num = Number(valor);
    return Number.isInteger(num) && num > 0 ? num : null;
};

const normalizarDecimalOpcional = (valor) => {
    if (valor === undefined || valor === null || String(valor).trim() === "") return null;
    const num = Number(valor);
    return Number.isFinite(num) ? num : null;
};

const validarTipoPersona = (tipo) =>
    ["FISICA", "MORAL"].includes(tipo);

const validarEstado = (estado) =>
    ["ACTIVO", "INACTIVO", "BAJA"].includes(estado);

const obtenerClaveCifrado = () => {
    const secreto = process.env.SAGA_CRED_KEY || process.env.JWT_SECRET || "saga-dev-key-cambiar";
    return crypto.createHash("sha256").update(secreto).digest();
};

const cifrarSecreto = (textoPlano) => {
    const limpio = normalizarTexto(textoPlano);
    if (!limpio) return null;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", obtenerClaveCifrado(), iv);
    const enc = Buffer.concat([cipher.update(limpio, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
};

const descifrarSecreto = (valorAlmacenado) => {
    const raw = normalizarTexto(valorAlmacenado);
    if (!raw) return "";
    const partes = raw.split(":");
    if (partes.length !== 3) {
        return raw;
    }
    try {
        const [ivHex, tagHex, dataHex] = partes;
        const decipher = crypto.createDecipheriv(
            "aes-256-gcm",
            obtenerClaveCifrado(),
            Buffer.from(ivHex, "hex")
        );
        decipher.setAuthTag(Buffer.from(tagHex, "hex"));
        const dec = Buffer.concat([
            decipher.update(Buffer.from(dataHex, "hex")),
            decipher.final()
        ]);
        return dec.toString("utf8");
    } catch {
        return "";
    }
};

const registrarLogIntegracion = async (conexion, {
    sistema = "SAGA",
    referenciaTipo = "SERVICIO",
    referenciaId,
    operacion,
    resultado = "OK",
    codigoExterno = null,
    mensaje,
    payloadResumen = null
}) => {
    await conexion.query(`
        INSERT INTO logs_integracion (
            sistema,
            referencia_tipo,
            referencia_id,
            operacion,
            resultado,
            codigo_externo,
            mensaje,
            payload_resumen
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
        sistema,
        referenciaTipo,
        referenciaId,
        operacion,
        resultado,
        codigoExterno,
        mensaje,
        payloadResumen ? JSON.stringify(payloadResumen).slice(0, 1000) : null
    ]);
};

const generarFolio = async (conexion) => {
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
                MAX(c.folio) AS folio,
                MAX(
                    TRIM(
                        CONCAT_WS(
                            ' ',
                            c.nombres,
                            c.apellido_paterno,
                            c.apellido_materno
                        )
                    )
                ) AS nombre,
                MAX(c.tipo_persona) AS tipo_persona,
                MAX(c.estado) AS estado_cliente,
                MAX(c.fecha_alta) AS fecha_alta,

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

                GROUP_CONCAT(
                    DISTINCT COALESCE(pi.nombre, ptv.nombre)
                    ORDER BY s.id DESC
                    SEPARATOR ', '
                ) AS plan_nombre,

                GROUP_CONCAT(
                    DISTINCT COALESCE(ts.codigo, ts.nombre)
                    ORDER BY s.id DESC
                    SEPARATOR ', '
                ) AS tipos_servicio,

                MAX(pi.velocidad_bajada_mbps) AS velocidad_bajada_mbps,
                MAX(pi.velocidad_subida_mbps) AS velocidad_subida_mbps,

                MAX(
                    COALESCE(
                        s.precio_personalizado,
                        pi.precio,
                        ptv.precio
                    )
                ) AS plan_precio,

                GROUP_CONCAT(
                    DISTINCT es.codigo
                    ORDER BY s.id DESC
                    SEPARATOR ', '
                ) AS estado_servicio_codigo,

                GROUP_CONCAT(
                    DISTINCT es.nombre
                    ORDER BY s.id DESC
                    SEPARATOR ', '
                ) AS estado_servicio

            FROM clientes c
            LEFT JOIN servicios s
                ON s.cliente_id = c.id
            LEFT JOIN tipos_servicio ts
                ON ts.id = s.tipo_servicio_id
            LEFT JOIN servicios_internet si
                ON si.servicio_id = s.id
            LEFT JOIN planes_internet pi
                ON pi.id = si.plan_internet_id
            LEFT JOIN servicios_tv stv
                ON stv.servicio_id = s.id
            LEFT JOIN paquetes_tv ptv
                ON ptv.id = stv.paquete_tv_id
            LEFT JOIN estados_servicio es
                ON es.id = s.estado_servicio_id
            GROUP BY c.id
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
            return res.status(400).json({ ok: false, mensaje: "Tipo de persona no válido" });
        }
        if (!nombresLimpios) {
            return res.status(400).json({ ok: false, mensaje: "El nombre del cliente es obligatorio" });
        }

        const telefonoLimpio = normalizarTexto(telefono);
        if (!telefonoLimpio) {
            return res.status(400).json({ ok: false, mensaje: "El número de teléfono es obligatorio" });
        }

        if (
            !normalizarTexto(calle) ||
            !normalizarTexto(numero_exterior) ||
            !normalizarTexto(colonia) ||
            !normalizarTexto(codigo_postal) ||
            !normalizarTexto(municipio) ||
            !normalizarTexto(estado_geografico)
        ) {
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
                folio, tipo_persona, nombres, apellido_paterno, apellido_materno,
                nombre_comercial, fecha_alta, estado, origen, observaciones,
                creado_por, actualizado_por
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
                INSERT INTO contactos_cliente (cliente_id, tipo, valor, es_principal, activo)
                VALUES (?, ?, ?, 1, 1)
            `, [clienteId, tipoContacto, valor]);
        }

        await conexion.query(`
            INSERT INTO direcciones_cliente (
                cliente_id, tipo, calle, numero_exterior, numero_interior,
                colonia, codigo_postal, municipio, estado_geografico, pais,
                referencias, es_principal, activo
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
            return res.status(400).json({ ok: false, mensaje: "Datos del cliente no válidos" });
        }
        if (!normalizarTexto(telefono)) {
            return res.status(400).json({ ok: false, mensaje: "El número de teléfono es obligatorio" });
        }
        if (
            !normalizarTexto(calle) ||
            !normalizarTexto(numero_exterior) ||
            !normalizarTexto(colonia) ||
            !normalizarTexto(codigo_postal) ||
            !normalizarTexto(municipio) ||
            !normalizarTexto(estado_geografico)
        ) {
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
            return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado" });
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
                WHERE cliente_id = ? AND tipo = ?
                ORDER BY es_principal DESC, id ASC
                LIMIT 1
            `, [id, tipoContacto]);

            if (actuales.length) {
                await conexion.query(`
                    UPDATE contactos_cliente
                    SET valor = ?, activo = ?, es_principal = 1
                    WHERE id = ?
                `, [limpio || "", limpio ? 1 : 0, actuales[0].id]);
            } else if (limpio) {
                await conexion.query(`
                    INSERT INTO contactos_cliente (cliente_id, tipo, valor, es_principal, activo)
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
            WHERE cliente_id = ? AND tipo = 'DOMICILIO'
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

        if (direcciones.length) {
            await conexion.query(`
                UPDATE direcciones_cliente
                SET
                    calle = ?, numero_exterior = ?, numero_interior = ?,
                    colonia = ?, codigo_postal = ?, municipio = ?,
                    estado_geografico = ?, pais = ?, referencias = ?,
                    es_principal = 1, activo = 1
                WHERE id = ?
            `, [...direccionValores, direcciones[0].id]);
        } else {
            await conexion.query(`
                INSERT INTO direcciones_cliente (
                    cliente_id, tipo, calle, numero_exterior, numero_interior,
                    colonia, codigo_postal, municipio, estado_geografico, pais,
                    referencias, es_principal, activo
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
// CAMBIAR ESTADO DE CLIENTE
// ==========================================================
const cambiarEstadoCliente = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const id = Number(req.params.id);
        const estado = String(req.body?.estado || "").toUpperCase();

        if (!id || !validarEstado(estado)) {
            return res.status(400).json({ ok: false, mensaje: "Estado no válido" });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query(
            "SELECT id, estado FROM clientes WHERE id = ? FOR UPDATE",
            [id]
        );
        if (!cliente) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado" });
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
                WHERE cliente_id = ? AND estado_servicio_id = ?
            `, [estadoSuspendido.id, req.usuario?.id || null, id, estadoActivo.id]);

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
            `, [estadoProcesoBaja.id, req.usuario?.id || null, id, estadoProcesoBaja.id, estadoBaja.id]);

            serviciosAfectados = resultadoServicios.affectedRows;
            detalleAutomatizacion = `${serviciosAfectados} servicio(s) enviado(s) a proceso de baja`;
        }

        await conexion.query(`
            UPDATE clientes
            SET estado = ?, actualizado_por = ?
            WHERE id = ?
        `, [estado, req.usuario?.id || null, id]);

        await registrarLogIntegracion(conexion, {
            sistema: "SAGA",
            referenciaTipo: "CLIENTE",
            referenciaId: id,
            operacion: "CAMBIAR_ESTADO_CLIENTE",
            resultado: "OK",
            mensaje: `Cliente cambiado a ${estado}. ${detalleAutomatizacion}`.trim(),
            payloadResumen: { cliente_id: id, estado, servicios_afectados: serviciosAfectados }
        });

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
// CATÁLOGOS DE SERVICIO Y DE INFRAESTRUCTURA DE RED
// ==========================================================
const obtenerCatalogosServicio = async (req, res) => {
    try {
        const [[tipos], [estados], [zonas], [planes], [paquetes_tv]] = await Promise.all([
            pool.query("SELECT id, codigo, nombre FROM tipos_servicio WHERE activo = 1 ORDER BY nombre"),
            pool.query("SELECT id, codigo, nombre FROM estados_servicio WHERE activo = 1 AND es_final = 0 ORDER BY id"),
            pool.query("SELECT id, codigo, nombre FROM zonas WHERE estado = 'ACTIVA' ORDER BY nombre"),
            pool.query(`
                SELECT id, codigo, nombre, velocidad_bajada_mbps, velocidad_subida_mbps, precio
                FROM planes_internet
                WHERE activo = 1
                  AND (vigente_desde IS NULL OR vigente_desde <= CURDATE())
                  AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())
                ORDER BY precio, nombre
            `),
            pool.query("SELECT id, codigo, nombre, precio FROM paquetes_tv WHERE activo = 1 ORDER BY precio, nombre")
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

const obtenerCatalogosRed = async (req, res) => {
    try {
        const [[routers], [nodos], [sectores], [naps]] = await Promise.all([
            pool.query(`
                SELECT id, zona_id, nodo_id, codigo, nombre, tipo, host, estado,
                       sincronizacion_habilitada, escritura_habilitada
                FROM routers_mikrotik
                WHERE estado <> 'INACTIVO'
                ORDER BY nombre
            `),
            pool.query(`
                SELECT id, sitio_id, codigo, nombre, tipo, estado
                FROM nodos
                WHERE estado <> 'INACTIVO'
                ORDER BY nombre
            `),
            pool.query(`
                SELECT id, nodo_id, codigo, nombre, azimut, estado
                FROM sectores
                WHERE estado <> 'INACTIVO'
                ORDER BY nombre
            `),
            pool.query(`
                SELECT id, pon_id, zona_id, codigo, nombre, capacidad_puertos, estado
                FROM naps
                WHERE estado <> 'INACTIVA'
                ORDER BY codigo, nombre
            `)
        ]);

        return res.json({
            ok: true,
            routers,
            nodos,
            sectores,
            naps
        });
    } catch (error) {
        console.error("Error obteniendo catálogos de red:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "No fue posible cargar los catálogos de red"
        });
    }
};

// ==========================================================
// SERVICIOS DE UN CLIENTE (CON TÉCNICOS, CREDENCIALES, UBICACIÓN Y LOGS)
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
                es.permite_facturar,
                es.permite_uso,
                z.codigo AS zona_codigo,
                z.nombre AS zona_nombre,

                si.plan_internet_id,
                pi.codigo AS plan_codigo,
                pi.nombre AS plan_nombre,
                pi.velocidad_bajada_mbps,
                pi.velocidad_subida_mbps,
                pi.precio AS plan_precio,
                si.tecnologia,
                si.ip_asignada,
                si.mac_cliente,
                si.perfil_red,
                si.router_mikrotik_id AS si_router_mikrotik_id,
                si.nodo_id,
                si.sector_id,
                si.puerto_nap_id,
                si.vlan_id AS si_vlan_id,

                rm.codigo AS router_codigo,
                rm.nombre AS router_nombre,
                rm.host AS router_host,
                rm.estado AS router_estado,
                rm.sincronizacion_habilitada AS router_sync_habilitada,
                rm.escritura_habilitada AS router_escritura_habilitada,
                nd.codigo AS nodo_codigo,
                nd.nombre AS nodo_nombre,
                sec.codigo AS sector_codigo,
                sec.nombre AS sector_nombre,
                nap.codigo AS nap_codigo,
                nap.nombre AS nap_nombre,

                stv.paquete_tv_id,
                ptv.codigo AS paquete_tv_codigo,
                ptv.nombre AS paquete_tv_nombre,
                ptv.precio AS paquete_tv_precio,
                stv.medio_conexion,
                stv.modo_entrega,
                stv.puerto_cliente,
                stv.servidor_xtream_id AS stv_servidor_xtream_id,
                stv.router_mikrotik_id AS stv_router_mikrotik_id,
                stv.vlan_id AS stv_vlan_id,

                cpp.id AS pppoe_id,
                cpp.router_mikrotik_id AS pppoe_router_mikrotik_id,
                cpp.username_pppoe,
                cpp.password_cifrado AS pppoe_password_cifrado,
                cpp.ip_remota AS pppoe_ip_remota,
                cpp.ip_local AS pppoe_ip_local,
                cpp.caller_id AS pppoe_caller_id,
                cpp.comentario_mikrotik,
                cpp.perfil_mikrotik,
                cpp.estado_deseado AS pppoe_estado_deseado,
                cpp.estado_real AS pppoe_estado_real,
                cpp.estado_sincronizacion AS pppoe_estado_sincronizacion,
                cpp.sincronizada_at AS pppoe_sincronizada_at,

                cxt.id AS xtream_id,
                cxt.servidor_xtream_id AS xtream_servidor_id,
                cxt.identificador_externo AS xtream_identificador_externo,
                cxt.username AS xtream_username,
                cxt.password_cifrado AS xtream_password_cifrado,
                cxt.conexiones_maximas AS xtream_conexiones_maximas,
                cxt.fecha_expiracion AS xtream_fecha_expiracion,
                cxt.estado AS xtream_estado,
                cxt.sincronizada_at AS xtream_sincronizada_at,

                us.id AS ubicacion_id,
                us.calle AS ubicacion_calle,
                us.numero_exterior AS ubicacion_num_ext,
                us.numero_interior AS ubicacion_num_int,
                us.colonia AS ubicacion_colonia,
                us.codigo_postal AS ubicacion_cp,
                us.municipio AS ubicacion_municipio,
                us.estado_geografico AS ubicacion_estado,
                us.referencias AS ubicacion_referencias,
                us.latitud AS ubicacion_latitud,
                us.longitud AS ubicacion_longitud,

                li.sistema AS ultimo_log_sistema,
                li.operacion AS ultimo_log_operacion,
                li.resultado AS ultimo_log_resultado,
                li.mensaje AS ultimo_log_mensaje,
                li.created_at AS ultimo_log_fecha

            FROM servicios s
            INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
            INNER JOIN estados_servicio es ON es.id = s.estado_servicio_id
            INNER JOIN zonas z ON z.id = s.zona_id
            LEFT JOIN servicios_internet si ON si.servicio_id = s.id
            LEFT JOIN planes_internet pi ON pi.id = si.plan_internet_id
            LEFT JOIN servicios_tv stv ON stv.servicio_id = s.id
            LEFT JOIN paquetes_tv ptv ON ptv.id = stv.paquete_tv_id
            LEFT JOIN cuentas_pppoe cpp ON cpp.servicio_id = s.id
            LEFT JOIN cuentas_xtream cxt ON cxt.servicio_id = s.id
            LEFT JOIN routers_mikrotik rm
              ON rm.id = COALESCE(si.router_mikrotik_id, cpp.router_mikrotik_id, stv.router_mikrotik_id)
            LEFT JOIN nodos nd ON nd.id = si.nodo_id
            LEFT JOIN sectores sec ON sec.id = si.sector_id
            LEFT JOIN naps nap ON nap.id = si.puerto_nap_id
            LEFT JOIN ubicaciones_servicio us ON us.servicio_id = s.id AND us.es_actual = 1
            LEFT JOIN logs_integracion li ON li.id = (
                SELECT l2.id
                FROM logs_integracion l2
                WHERE l2.referencia_id = s.id
                  AND l2.referencia_tipo IN ('SERVICIO', 'CUENTA_PPPOE', 'CUENTA_XTREAM')
                ORDER BY l2.id DESC
                LIMIT 1
            )
            WHERE s.cliente_id = ?
            ORDER BY s.id DESC
        `, [clienteId]);

        const serviciosFormateados = servicios.map((row) => ({
            ...row,
            pppoe: row.pppoe_id || row.username_pppoe ? {
                id: row.pppoe_id || null,
                router_mikrotik_id: row.pppoe_router_mikrotik_id ?? row.si_router_mikrotik_id ?? "",
                username_pppoe: row.username_pppoe || "",
                password: descifrarSecreto(row.pppoe_password_cifrado),
                ip_remota: row.pppoe_ip_remota || row.ip_asignada || "",
                ip_local: row.pppoe_ip_local || "",
                caller_id: row.pppoe_caller_id || "",
                comentario_mikrotik: row.comentario_mikrotik || "",
                perfil_mikrotik: row.perfil_mikrotik || row.perfil_red || "",
                estado_deseado: row.pppoe_estado_deseado || "ACTIVA",
                estado_real: row.pppoe_estado_real || "DESCONOCIDA",
                estado_sincronizacion: row.pppoe_estado_sincronizacion || "PENDIENTE",
                sincronizada_at: row.pppoe_sincronizada_at || null
            } : null,
            xtream: row.xtream_id || row.xtream_username ? {
                id: row.xtream_id || null,
                servidor_xtream_id: row.xtream_servidor_id ?? row.stv_servidor_xtream_id ?? "",
                identificador_externo: row.xtream_identificador_externo || "",
                username: row.xtream_username || "",
                password: descifrarSecreto(row.xtream_password_cifrado),
                conexiones_maximas: row.xtream_conexiones_maximas ?? 1,
                fecha_expiracion: row.xtream_fecha_expiracion || null,
                estado: row.xtream_estado || "DESCONOCIDA",
                sincronizada_at: row.xtream_sincronizada_at || null
            } : null,
            pppoe_password_cifrado: undefined,
            xtream_password_cifrado: undefined
        }));

        return res.json({ ok: true, servicios: serviciosFormateados });
    } catch (error) {
        console.error("Error obteniendo servicios del cliente:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "No fue posible cargar los servicios del cliente"
        });
    }
};

// ==========================================================
// CAMBIAR PLAN / PAQUETE DE UN SERVICIO
// ==========================================================
const actualizarPaqueteServicio = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const servicioId = Number(req.params.servicioId);
        const { plan_internet_id, paquete_tv_id, motivo } = req.body || {};

        await conexion.beginTransaction();

        const [[servicio]] = await conexion.query(`
            SELECT s.id, s.cliente_id, ts.codigo AS tipo_codigo
            FROM servicios s
            INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
            WHERE s.id = ? AND s.cliente_id = ?
            FOR UPDATE
        `, [servicioId, clienteId]);

        if (!servicio) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado para este cliente" });
        }

        if (servicio.tipo_codigo === "INTERNET") {
            const planId = Number(plan_internet_id);
            if (!planId) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "Debes seleccionar un plan de Internet válido" });
            }
            const [[planValido]] = await conexion.query(`
                SELECT id FROM planes_internet
                WHERE id = ? AND activo = 1
                  AND (vigente_desde IS NULL OR vigente_desde <= CURDATE())
                  AND (vigente_hasta IS NULL OR vigente_hasta >= CURDATE())
                LIMIT 1
            `, [planId]);
            if (!planValido) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "El plan de Internet seleccionado no está disponible" });
            }
            await conexion.query(`
                INSERT INTO servicios_internet (servicio_id, plan_internet_id)
                VALUES (?, ?)
                ON DUPLICATE KEY UPDATE plan_internet_id = VALUES(plan_internet_id)
            `, [servicioId, planId]);
        } else if (servicio.tipo_codigo === "TELEVISION") {
            const paqueteId = Number(paquete_tv_id);
            if (!paqueteId) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "Debes seleccionar un paquete de televisión válido" });
            }
            const [[paqueteValido]] = await conexion.query(
                "SELECT id FROM paquetes_tv WHERE id = ? AND activo = 1 LIMIT 1",
                [paqueteId]
            );
            if (!paqueteValido) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "El paquete de televisión seleccionado no está disponible" });
            }
            await conexion.query(`
                INSERT INTO servicios_tv (servicio_id, paquete_tv_id)
                VALUES (?, ?)
                ON DUPLICATE KEY UPDATE paquete_tv_id = VALUES(paquete_tv_id)
            `, [servicioId, paqueteId]);
        } else {
            await conexion.rollback();
            return res.status(400).json({ ok: false, mensaje: "Tipo de servicio sin cambio de paquete soportado" });
        }

        const motivoLimpio = normalizarTexto(motivo);

        await conexion.query(`
            UPDATE servicios
            SET
                actualizado_por = ?,
                observaciones = CASE
                    WHEN ? IS NOT NULL THEN
                        CONCAT(
                            COALESCE(observaciones, ''),
                            IF(COALESCE(observaciones, '') = '', '', '\n'),
                            '[Cambio de paquete] ',
                            ?
                        )
                    ELSE observaciones
                END
            WHERE id = ?
        `, [req.usuario?.id || null, motivoLimpio, motivoLimpio, servicioId]);

        await registrarLogIntegracion(conexion, {
            sistema: "SAGA",
            referenciaTipo: "SERVICIO",
            referenciaId: servicioId,
            operacion: "CAMBIAR_PAQUETE",
            resultado: "OK",
            mensaje: motivoLimpio ? `Paquete actualizado: ${motivoLimpio}` : "Paquete actualizado en SAGA",
            payloadResumen: { servicio_id: servicioId, plan_internet_id, paquete_tv_id }
        });

        await conexion.commit();
        return res.json({ ok: true, mensaje: "Paquete del servicio actualizado correctamente" });
    } catch (error) {
        await conexion.rollback();
        console.error("Error actualizando paquete del servicio:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al actualizar el paquete del servicio"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// ACTUALIZAR DATOS TÉCNICOS (servicios_internet / servicios_tv)
// ==========================================================
const actualizarDatosTecnicosServicio = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const servicioId = Number(req.params.servicioId);
        const body = req.body || {};

        await conexion.beginTransaction();

        const [[servicio]] = await conexion.query(`
            SELECT s.id, s.cliente_id, ts.codigo AS tipo_codigo
            FROM servicios s
            INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
            WHERE s.id = ? AND s.cliente_id = ?
            FOR UPDATE
        `, [servicioId, clienteId]);

        if (!servicio) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado para este cliente" });
        }

        if (servicio.tipo_codigo === "INTERNET") {
            const tecnologiasValidas = ["FIBRA", "INALAMBRICO", "ETHERNET", "OTRA"];
            const tecnologia = String(body.tecnologia || "INALAMBRICO").toUpperCase();
            if (!tecnologiasValidas.includes(tecnologia)) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "Tecnología de Internet no válida" });
            }

            await conexion.query(`
                UPDATE servicios_internet
                SET
                    tecnologia = ?,
                    ip_asignada = ?,
                    mac_cliente = ?,
                    perfil_red = ?,
                    router_mikrotik_id = ?,
                    nodo_id = ?,
                    sector_id = ?,
                    puerto_nap_id = ?,
                    vlan_id = ?
                WHERE servicio_id = ?
            `, [
                tecnologia,
                normalizarTexto(body.ip_asignada),
                normalizarTexto(body.mac_cliente),
                normalizarTexto(body.perfil_red),
                normalizarIdOpcional(body.router_mikrotik_id),
                normalizarIdOpcional(body.nodo_id),
                normalizarIdOpcional(body.sector_id),
                normalizarIdOpcional(body.puerto_nap_id),
                normalizarIdOpcional(body.vlan_id),
                servicioId
            ]);
        } else if (servicio.tipo_codigo === "TELEVISION") {
            const mediosValidos = ["ETHERNET", "FIBRA", "INALAMBRICO", "COAXIAL", "OTRO"];
            const modosValidos = ["UNICAST", "MULTICAST", "MIXTO"];
            const medio = String(body.medio_conexion || "ETHERNET").toUpperCase();
            const modo = String(body.modo_entrega || "UNICAST").toUpperCase();

            if (!mediosValidos.includes(medio) || !modosValidos.includes(modo)) {
                await conexion.rollback();
                return res.status(400).json({ ok: false, mensaje: "Medio de conexión o modo de entrega no válido" });
            }

            await conexion.query(`
                UPDATE servicios_tv
                SET
                    medio_conexion = ?,
                    modo_entrega = ?,
                    puerto_cliente = ?,
                    servidor_xtream_id = ?,
                    router_mikrotik_id = ?,
                    vlan_id = ?
                WHERE servicio_id = ?
            `, [
                medio,
                modo,
                normalizarTexto(body.puerto_cliente),
                normalizarIdOpcional(body.servidor_xtream_id),
                normalizarIdOpcional(body.router_mikrotik_id),
                normalizarIdOpcional(body.vlan_id),
                servicioId
            ]);
        } else {
            await conexion.rollback();
            return res.status(400).json({ ok: false, mensaje: "Tipo de servicio no soportado" });
        }

        await conexion.query(
            "UPDATE servicios SET actualizado_por = ? WHERE id = ?",
            [req.usuario?.id || null, servicioId]
        );

        await registrarLogIntegracion(conexion, {
            sistema: servicio.tipo_codigo === "INTERNET" ? "MIKROTIK" : "XTREAM",
            referenciaTipo: "SERVICIO",
            referenciaId: servicioId,
            operacion: "ACTUALIZAR_DATOS_TECNICOS",
            resultado: "OK",
            mensaje: "Datos técnicos del servicio actualizados en SAGA",
            payloadResumen: { servicio_id: servicioId, tipo: servicio.tipo_codigo }
        });

        await conexion.commit();
        return res.json({ ok: true, mensaje: "Datos técnicos del servicio actualizados correctamente" });
    } catch (error) {
        await conexion.rollback();
        console.error("Error actualizando datos técnicos:", error);
        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                ok: false,
                mensaje: "Alguno de los IDs de red (router, nodo, sector, NAP, VLAN o servidor) no existe"
            });
        }
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al guardar los datos técnicos"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// GUARDAR CREDENCIALES (cuentas_pppoe / cuentas_xtream)
// ==========================================================
const guardarCredencialesServicio = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const servicioId = Number(req.params.servicioId);
        const body = req.body || {};

        await conexion.beginTransaction();

        const [[servicio]] = await conexion.query(`
            SELECT s.id, s.cliente_id, ts.codigo AS tipo_codigo
            FROM servicios s
            INNER JOIN tipos_servicio ts ON ts.id = s.tipo_servicio_id
            WHERE s.id = ? AND s.cliente_id = ?
            FOR UPDATE
        `, [servicioId, clienteId]);

        if (!servicio) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado para este cliente" });
        }

        if (servicio.tipo_codigo === "INTERNET") {
            const routerId = normalizarIdOpcional(body.router_mikrotik_id);
            const usernamePppoe = normalizarTexto(body.username_pppoe);
            const passwordPlano = normalizarTexto(body.password);

            if (!routerId || !usernamePppoe) {
                await conexion.rollback();
                return res.status(400).json({
                    ok: false,
                    mensaje: "Router MikroTik y usuario PPPoE son obligatorios"
                });
            }

            const estadosDeseados = ["ACTIVA", "DESHABILITADA", "SUSPENDIDA"];
            const estadoDeseado = estadosDeseados.includes(String(body.estado_deseado || "").toUpperCase())
                ? String(body.estado_deseado).toUpperCase()
                : "ACTIVA";

            const [[existente]] = await conexion.query(
                "SELECT id, password_cifrado FROM cuentas_pppoe WHERE servicio_id = ? LIMIT 1",
                [servicioId]
            );

            const passwordCifradoFinal = passwordPlano
                ? cifrarSecreto(passwordPlano)
                : (existente?.password_cifrado || cifrarSecreto(""));

            if (existente) {
                await conexion.query(`
                    UPDATE cuentas_pppoe
                    SET
                        router_mikrotik_id = ?,
                        username_pppoe = ?,
                        password_cifrado = ?,
                        ip_remota = ?,
                        ip_local = ?,
                        caller_id = ?,
                        comentario_mikrotik = ?,
                        perfil_mikrotik = ?,
                        estado_deseado = ?,
                        estado_sincronizacion = 'PENDIENTE'
                    WHERE servicio_id = ?
                `, [
                    routerId,
                    usernamePppoe,
                    passwordCifradoFinal,
                    normalizarTexto(body.ip_remota),
                    normalizarTexto(body.ip_local),
                    normalizarTexto(body.caller_id),
                    normalizarTexto(body.comentario_mikrotik),
                    normalizarTexto(body.perfil_mikrotik),
                    estadoDeseado,
                    servicioId
                ]);
            } else {
                await conexion.query(`
                    INSERT INTO cuentas_pppoe (
                        servicio_id, router_mikrotik_id, username_pppoe, password_cifrado,
                        ip_remota, ip_local, caller_id, comentario_mikrotik, perfil_mikrotik,
                        estado_deseado, estado_real, estado_sincronizacion
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DESCONOCIDA', 'PENDIENTE')
                `, [
                    servicioId,
                    routerId,
                    usernamePppoe,
                    passwordCifradoFinal,
                    normalizarTexto(body.ip_remota),
                    normalizarTexto(body.ip_local),
                    normalizarTexto(body.caller_id),
                    normalizarTexto(body.comentario_mikrotik),
                    normalizarTexto(body.perfil_mikrotik),
                    estadoDeseado
                ]);
            }

            await registrarLogIntegracion(conexion, {
                sistema: "MIKROTIK",
                referenciaTipo: "CUENTA_PPPOE",
                referenciaId: servicioId,
                operacion: "GUARDAR_CUENTA_PPPOE",
                resultado: "OK",
                mensaje: `Cuenta PPPoE ${usernamePppoe} guardada en SAGA (PENDIENTE de sincronización)`,
                payloadResumen: { servicio_id: servicioId, router_mikrotik_id: routerId, username_pppoe: usernamePppoe }
            });
        } else if (servicio.tipo_codigo === "TELEVISION") {
            const servidorId = normalizarIdOpcional(body.servidor_xtream_id);
            const usernameXtream = normalizarTexto(body.username);
            const passwordPlano = normalizarTexto(body.password);

            if (!servidorId || !usernameXtream) {
                await conexion.rollback();
                return res.status(400).json({
                    ok: false,
                    mensaje: "Servidor Xtream y usuario son obligatorios"
                });
            }

            const estadosXtream = ["ACTIVA", "SUSPENDIDA", "EXPIRADA", "DESHABILITADA", "DESCONOCIDA"];
            const estadoXtream = estadosXtream.includes(String(body.estado || "").toUpperCase())
                ? String(body.estado).toUpperCase()
                : "ACTIVA";

            const maxConexiones = Math.max(1, Number(body.conexiones_maximas || 1));
            const fechaExp = normalizarTexto(body.fecha_expiracion);

            const [[existente]] = await conexion.query(
                "SELECT id, password_cifrado FROM cuentas_xtream WHERE servicio_id = ? LIMIT 1",
                [servicioId]
            );

            const passwordCifradoFinal = passwordPlano
                ? cifrarSecreto(passwordPlano)
                : (existente?.password_cifrado || cifrarSecreto(""));

            if (existente) {
                await conexion.query(`
                    UPDATE cuentas_xtream
                    SET
                        servidor_xtream_id = ?,
                        identificador_externo = ?,
                        username = ?,
                        password_cifrado = ?,
                        conexiones_maximas = ?,
                        fecha_expiracion = ?,
                        estado = ?
                    WHERE servicio_id = ?
                `, [
                    servidorId,
                    normalizarTexto(body.identificador_externo),
                    usernameXtream,
                    passwordCifradoFinal,
                    maxConexiones,
                    fechaExp,
                    estadoXtream,
                    servicioId
                ]);
            } else {
                await conexion.query(`
                    INSERT INTO cuentas_xtream (
                        servicio_id, servidor_xtream_id, identificador_externo,
                        username, password_cifrado, conexiones_maximas,
                        fecha_expiracion, estado
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    servicioId,
                    servidorId,
                    normalizarTexto(body.identificador_externo),
                    usernameXtream,
                    passwordCifradoFinal,
                    maxConexiones,
                    fechaExp,
                    estadoXtream
                ]);
            }

            await registrarLogIntegracion(conexion, {
                sistema: "XTREAM",
                referenciaTipo: "CUENTA_XTREAM",
                referenciaId: servicioId,
                operacion: "GUARDAR_CUENTA_XTREAM",
                resultado: "OK",
                mensaje: `Cuenta Xtream ${usernameXtream} guardada en SAGA`,
                payloadResumen: { servicio_id: servicioId, servidor_xtream_id: servidorId, username: usernameXtream }
            });
        } else {
            await conexion.rollback();
            return res.status(400).json({
                ok: false,
                mensaje: "El tipo de servicio no admite credenciales PPPoE ni Xtream"
            });
        }

        await conexion.query(
            "UPDATE servicios SET actualizado_por = ? WHERE id = ?",
            [req.usuario?.id || null, servicioId]
        );

        await conexion.commit();
        return res.json({ ok: true, mensaje: "Credenciales del servicio guardadas correctamente" });
    } catch (error) {
        await conexion.rollback();
        console.error("Error guardando credenciales del servicio:", error);
        if (error.code === "ER_NO_REFERENCED_ROW_2") {
            return res.status(400).json({
                ok: false,
                mensaje: "El router MikroTik o servidor Xtream indicado no existe"
            });
        }
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al guardar las credenciales"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// GUARDAR UBICACIÓN DEL SERVICIO (ubicaciones_servicio)
// ==========================================================
const guardarUbicacionServicio = async (req, res) => {
    const conexion = await pool.getConnection();

    try {
        const clienteId = Number(req.params.id);
        const servicioId = Number(req.params.servicioId);
        const body = req.body || {};

        await conexion.beginTransaction();

        const [[servicio]] = await conexion.query(
            "SELECT id, cliente_id FROM servicios WHERE id = ? AND cliente_id = ? FOR UPDATE",
            [servicioId, clienteId]
        );
        if (!servicio) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Servicio no encontrado para este cliente" });
        }

        const [[actual]] = await conexion.query(
            "SELECT id FROM ubicaciones_servicio WHERE servicio_id = ? AND es_actual = 1 ORDER BY id DESC LIMIT 1",
            [servicioId]
        );

        const valores = [
            normalizarTexto(body.calle),
            normalizarTexto(body.numero_exterior),
            normalizarTexto(body.numero_interior),
            normalizarTexto(body.colonia),
            normalizarTexto(body.codigo_postal),
            normalizarTexto(body.municipio),
            normalizarTexto(body.estado_geografico),
            normalizarTexto(body.referencias),
            normalizarDecimalOpcional(body.latitud),
            normalizarDecimalOpcional(body.longitud)
        ];

        if (actual) {
            await conexion.query(`
                UPDATE ubicaciones_servicio
                SET
                    calle = ?, numero_exterior = ?, numero_interior = ?,
                    colonia = ?, codigo_postal = ?, municipio = ?,
                    estado_geografico = ?, referencias = ?, latitud = ?, longitud = ?
                WHERE id = ?
            `, [...valores, actual.id]);
        } else {
            await conexion.query(`
                INSERT INTO ubicaciones_servicio (
                    servicio_id, calle, numero_exterior, numero_interior,
                    colonia, codigo_postal, municipio, estado_geografico,
                    referencias, latitud, longitud, es_actual
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            `, [servicioId, ...valores]);
        }

        await conexion.commit();
        return res.json({ ok: true, mensaje: "Ubicación del servicio guardada correctamente" });
    } catch (error) {
        await conexion.rollback();
        console.error("Error guardando ubicación del servicio:", error);
        return res.status(500).json({
            ok: false,
            mensaje: "Error interno al guardar la ubicación del servicio"
        });
    } finally {
        conexion.release();
    }
};

// ==========================================================
// CREAR SERVICIO DE INTERNET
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
            return res.status(400).json({ ok: false, mensaje: "Zona y plan son obligatorios" });
        }
        if (dia_corte === "" || dia_corte === null || dia_corte === undefined || !Number.isInteger(dia) || dia < 1 || dia > 31) {
            return res.status(400).json({ ok: false, mensaje: "El día de corte es obligatorio y debe estar entre 1 y 31" });
        }
        if (!normalizarTexto(fecha_alta)) {
            return res.status(400).json({ ok: false, mensaje: "La fecha de alta es obligatoria" });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query("SELECT id FROM clientes WHERE id = ? FOR UPDATE", [clienteId]);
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
            SELECT id FROM planes_internet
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
            dia,
            gracia,
            precio_personalizado === "" || precio_personalizado === null || precio_personalizado === undefined
                ? null
                : Number(precio_personalizado),
            suspension_automatica ? 1 : 0,
            reactivacion_automatica ? 1 : 0,
            modo === "EXISTENTE" ? "MIGRACION_MANUAL" : "NUEVO",
            0,
            normalizarTexto(observaciones),
            usuarioId,
            usuarioId
        ]);

        await conexion.query(
            "INSERT INTO servicios_internet (servicio_id, plan_internet_id) VALUES (?, ?)",
            [resultado.insertId, plan_internet_id]
        );

        await registrarLogIntegracion(conexion, {
            sistema: "SAGA",
            referenciaTipo: "SERVICIO",
            referenciaId: resultado.insertId,
            operacion: "CREAR_SERVICIO_INTERNET",
            resultado: "OK",
            mensaje: `Servicio ${folio} creado en estado ${codigoEstadoInicial}`,
            payloadResumen: { servicio_id: resultado.insertId, folio, plan_internet_id }
        });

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
// CREAR SERVICIO DE TELEVISIÓN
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
            return res.status(400).json({ ok: false, mensaje: "Zona y paquete de televisión son obligatorios" });
        }
        if (dia_corte === "" || dia_corte === null || dia_corte === undefined || !Number.isInteger(dia) || dia < 1 || dia > 31) {
            return res.status(400).json({ ok: false, mensaje: "El día de corte es obligatorio y debe estar entre 1 y 31" });
        }
        if (!normalizarTexto(fecha_alta)) {
            return res.status(400).json({ ok: false, mensaje: "La fecha de alta es obligatoria" });
        }

        await conexion.beginTransaction();

        const [[cliente]] = await conexion.query("SELECT id FROM clientes WHERE id = ? FOR UPDATE", [clienteId]);
        if (!cliente) {
            await conexion.rollback();
            return res.status(404).json({ ok: false, mensaje: "Cliente no encontrado" });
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
            dia,
            gracia,
            precio_personalizado === "" || precio_personalizado === null || precio_personalizado === undefined
                ? null
                : Number(precio_personalizado),
            suspension_automatica ? 1 : 0,
            reactivacion_automatica ? 1 : 0,
            modo === "EXISTENTE" ? "MIGRACION_MANUAL" : "NUEVO",
            0,
            normalizarTexto(observaciones),
            usuarioId,
            usuarioId
        ]);

        await conexion.query(
            "INSERT INTO servicios_tv (servicio_id, paquete_tv_id) VALUES (?, ?)",
            [resultado.insertId, paquete_tv_id]
        );

        await registrarLogIntegracion(conexion, {
            sistema: "SAGA",
            referenciaTipo: "SERVICIO",
            referenciaId: resultado.insertId,
            operacion: "CREAR_SERVICIO_TV",
            resultado: "OK",
            mensaje: `Servicio TV ${folio} creado en estado ${codigoEstadoInicial}`,
            payloadResumen: { servicio_id: resultado.insertId, folio, paquete_tv_id }
        });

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
    obtenerCatalogosRed,
    obtenerServiciosCliente,
    actualizarPaqueteServicio,
    actualizarDatosTecnicosServicio,
    guardarCredencialesServicio,
    guardarUbicacionServicio,
    crearServicioInternet,
    crearServicioTV
};