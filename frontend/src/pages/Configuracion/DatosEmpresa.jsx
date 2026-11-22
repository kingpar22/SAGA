/* eslint-disable react-hooks/refs */
import { useEffect, useRef, useState } from "react";
import { API_URL } from "../../servicios/api.js";
import "./Configuracion.css";

const GRUPOS = [
  { titulo: "Identidad y datos fiscales", descripcion: "Información que aparecerá en contratos, recibos y documentos.", icono: "fa-building", campos: [
    { nombre: "nombre_comercial", etiqueta: "Nombre comercial", requerido: true, max: 150 },
    { nombre: "razon_social", etiqueta: "Razón social", max: 200 },
    { nombre: "rfc", etiqueta: "RFC", max: 20 },
  ] },
  { titulo: "Canales de contacto", descripcion: "Datos para que los clientes puedan comunicarse con la empresa.", icono: "fa-address-book", campos: [
    { nombre: "telefono", etiqueta: "Teléfono", max: 30 },
    { nombre: "whatsapp", etiqueta: "WhatsApp", max: 30 },
    { nombre: "email", etiqueta: "Correo electrónico", tipo: "email", max: 150 },
    { nombre: "sitio_web", etiqueta: "Sitio web", max: 255 },
  ] },
  { titulo: "Ubicación y preferencias", descripcion: "Dirección y parámetros generales de los documentos.", icono: "fa-map-marker-alt", campos: [
    { nombre: "codigo_postal", etiqueta: "Código postal", max: 10 },
    { nombre: "moneda", etiqueta: "Moneda", requerido: true, max: 3 },
    { nombre: "zona_horaria", etiqueta: "Zona horaria", requerido: true, max: 60 },
  ] },
];

const NOMBRES = [...GRUPOS.flatMap((grupo) => grupo.campos.map((campo) => campo.nombre)), "direccion"];
const normalizar = (empresa = {}) => Object.fromEntries(NOMBRES.map((nombre) => [nombre, empresa[nombre] ?? ""]));
const MAX_ARCHIVO = 2 * 1024 * 1024;

const ZONAS_HORARIAS = [
  { value: "America/Mexico_City", label: "Centro de México (Chiapas) · UTC−6" },
  { value: "America/Cancun", label: "Cancún (Quintana Roo) · UTC−5" },
  { value: "America/Hermosillo", label: "Sonora · UTC−7" },
  { value: "America/Tijuana", label: "Tijuana (Baja California) · horario variable" },
];

const validarDatos = (datos) => {
  const errores = [];
  if (!datos.nombre_comercial.trim()) errores.push("El nombre comercial es obligatorio.");
  if (!/^[A-Za-z]{3}$/.test(datos.moneda.trim())) errores.push("La moneda debe tener tres letras (por ejemplo, MXN).");
  if (!ZONAS_HORARIAS.some((zona) => zona.value === datos.zona_horaria)) {
    errores.push("Selecciona una zona horaria válida.");
  }
  const rfc = datos.rfc.trim().toUpperCase();
  if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) {
    errores.push("El RFC debe tener 12 o 13 caracteres con formato mexicano válido.");
  }
  const cp = datos.codigo_postal.trim();
  if (cp && !/^\d{5}$/.test(cp)) errores.push("El código postal debe contener cinco dígitos.");
  const email = datos.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errores.push("Ingresa un correo electrónico válido.");
  }
  const sitio = datos.sitio_web.trim();
  if (sitio) {
    try {
      const url = new URL(sitio);
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) throw new Error();
    } catch {
      errores.push("El sitio web debe ser una URL completa, por ejemplo https://empresa.com.");
    }
  }
  for (const campo of ["telefono", "whatsapp"]) {
    const valor = datos[campo].trim();
    if (valor && (!/^[+\d\s()-]+$/.test(valor) || (valor.match(/\d/g) || []).length < 10 || (valor.match(/\d/g) || []).length > 15)) {
      errores.push(`El campo ${campo} debe tener entre 10 y 15 dígitos y solo símbolos telefónicos.`);
    }
  }
  return errores;
};

function DatosEmpresa({ onCambiosPendientes, puedeEditar = false }) {
  const [form, setForm] = useState(() => normalizar());
  const [original, setOriginal] = useState(() => normalizar());
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [procesandoLogo, setProcesandoLogo] = useState(false);
  const [logoPath, setLogoPath] = useState(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const archivoRef = useRef(null);
  const urlRef = useRef("");
  const callbackRef = useRef(onCambiosPendientes);
  callbackRef.current = onCambiosPendientes;

  const hayCambios = NOMBRES.some((campo) => form[campo] !== original[campo]);
  useEffect(() => { callbackRef.current?.(hayCambios); }, [hayCambios]);

  const headersAuth = () => ({ Authorization: `Bearer ${sessionStorage.getItem("saga_token")}` });

  async function cargarImagen() {
    const respuesta = await fetch(`${API_URL}/configuracion/empresa/logo`, {
      credentials: "include", headers: headersAuth(),
    });
    if (respuesta.status === 404) return "";
    if (!respuesta.ok) throw new Error("No se pudo consultar el logotipo");
    const blob = await respuesta.blob();
    if (!blob.type.startsWith("image/")) throw new Error("La respuesta del logotipo no es una imagen");
    return URL.createObjectURL(blob);
  }

  async function actualizarVistaLogo() {
    const nuevaUrl = await cargarImagen();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = nuevaUrl;
    setLogoUrl(nuevaUrl);
  }

  useEffect(() => {
    let activo = true;
    async function cargar() {
      try {
        const respuesta = await fetch(`${API_URL}/configuracion/empresa`, {
          credentials: "include", headers: headersAuth(),
        });
        const datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.mensaje || "No se pudo cargar la empresa");
        if (!activo) return;
        const valores = normalizar(datos.empresa);
        setForm(valores);
        setOriginal(valores);
        setLogoPath(datos.empresa?.logo_path ?? null);
        if (datos.empresa?.logo_path) {
          try {
            const url = await cargarImagen();
            if (activo) { urlRef.current = url; setLogoUrl(url); }
            else if (url) URL.revokeObjectURL(url);
          } catch (err) { if (activo) setError(err.message); }
        }
      } catch (err) {
        if (activo) setError(err.message);
      } finally {
        if (activo) setCargando(false);
      }
    }
    cargar();
    return () => {
      activo = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      callbackRef.current?.(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cambiar(evento) {
    const { name, value } = evento.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setMensaje(""); setError("");
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (!puedeEditar || guardando || !hayCambios) return;
    const errores = validarDatos(form);
    if (errores.length) {
      setError(errores.join(" "));
      return;
    }
    setGuardando(true); setError(""); setMensaje("");
    try {
      const cambios = Object.fromEntries(NOMBRES.filter((campo) => form[campo] !== original[campo]).map((campo) => [campo, form[campo]]));
      const respuesta = await fetch(`${API_URL}/configuracion/empresa`, {
        method: "PUT", credentials: "include",
        headers: { ...headersAuth(), "Content-Type": "application/json" },
        body: JSON.stringify(cambios),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || "No se pudieron guardar los cambios");
      const valores = normalizar(datos.empresa);
      setForm(valores); setOriginal(valores);
      setMensaje(datos.mensaje || "Datos actualizados correctamente");
    } catch (err) { setError(err.message); }
    finally { setGuardando(false); }
  }

  async function subirLogo(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo || !puedeEditar || procesandoLogo) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(archivo.type)) {
      setError("Selecciona una imagen PNG, JPG o WebP."); return;
    }
    if (archivo.size > MAX_ARCHIVO) { setError("El logotipo no debe superar los 2 MB."); return; }
    setProcesandoLogo(true); setError(""); setMensaje("");
    try {
      const datosFormulario = new FormData();
      datosFormulario.append("logo", archivo);
      const respuesta = await fetch(`${API_URL}/configuracion/empresa/logo`, {
        method: "POST", credentials: "include", headers: headersAuth(), body: datosFormulario,
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || "No se pudo subir el logotipo");
      setLogoPath(datos.logo_path);
      await actualizarVistaLogo();
      setMensaje("Logotipo actualizado correctamente.");
    } catch (err) { setError(err.message); }
    finally { setProcesandoLogo(false); }
  }

  async function eliminarLogo() {
    if (!puedeEditar || procesandoLogo || !logoPath) return;
    if (!window.confirm("¿Eliminar el logotipo de la empresa?")) return;
    setProcesandoLogo(true); setError(""); setMensaje("");
    try {
      const respuesta = await fetch(`${API_URL}/configuracion/empresa/logo`, {
        method: "DELETE", credentials: "include", headers: headersAuth(),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || "No se pudo eliminar el logotipo");
      setLogoPath(null);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = ""; setLogoUrl("");
      setMensaje("Logotipo eliminado correctamente.");
    } catch (err) { setError(err.message); }
    finally { setProcesandoLogo(false); }
  }

  function campoInput(campo) {
    const esZona = campo.nombre === "zona_horaria";
    return (
      <div className="saga-form-group" key={campo.nombre}>
        <label htmlFor={campo.nombre}>{campo.etiqueta}{campo.requerido && <span className="saga-required"> *</span>}</label>
        {esZona ? (
          <select id={campo.nombre} name={campo.nombre} className="saga-input"
            value={form[campo.nombre]} onChange={cambiar} required
            disabled={!puedeEditar || guardando}>
            {!ZONAS_HORARIAS.some((zona) => zona.value === form[campo.nombre]) && (
              <option value={form[campo.nombre]} disabled>
                {form[campo.nombre] || "Selecciona una zona horaria"}
              </option>
            )}
            {ZONAS_HORARIAS.map((zona) => (
              <option key={zona.value} value={zona.value}>{zona.label}</option>
            ))}
          </select>
        ) : (
          <input id={campo.nombre} name={campo.nombre} type={campo.tipo || "text"}
            className="saga-input" value={form[campo.nombre]} onChange={cambiar}
            maxLength={campo.max} required={!!campo.requerido}
            disabled={!puedeEditar || guardando} autoComplete="off"
            inputMode={campo.nombre === "codigo_postal" ? "numeric" : undefined} />
        )}
      </div>
    );
  }

  if (cargando) return <section className="saga-card saga-company-loading">Cargando datos de la empresa...</section>;

  return (
    <div className="saga-company-page">
      <div className="saga-company-hero saga-card">
        <div className="saga-company-hero-icon"><i className="fas fa-building" aria-hidden="true" /></div>
        <div className="saga-company-hero-text">
          <div className="saga-company-eyebrow">PERFIL EMPRESARIAL</div>
          <h2>Identidad de la empresa</h2>
          <p>Administra la información que identificará a ZaguNet en documentos y comunicaciones.</p>
        </div>
        <span className="saga-company-status"><i className="fas fa-check-circle" aria-hidden="true" /> Empresa activa</span>
      </div>

      {error && <div className="saga-form-error" role="alert">{error}</div>}
      {mensaje && <div className="saga-form-success" role="status">{mensaje}</div>}

      <section className="saga-card saga-company-panel">
        <div className="saga-company-section-head">
          <div className="saga-company-section-icon"><i className="fas fa-image" aria-hidden="true" /></div>
          <div><h3>Logotipo empresarial</h3><p>Se utilizará en recibos, contratos y plantillas cuando esos módulos estén integrados.</p></div>
        </div>
        <div className="saga-company-logo-layout">
          <div className="saga-company-logo-preview">
            {logoUrl ? <img src={logoUrl} alt="Logotipo actual de la empresa" /> : <div className="saga-company-logo-empty"><i className="far fa-image" aria-hidden="true" /><span>Sin logotipo</span></div>}
          </div>
          <div className="saga-company-logo-info">
            <strong>{logoPath ? "Logotipo registrado" : "Agrega el logotipo de tu empresa"}</strong>
            <p>PNG, JPG o WebP · Máximo 2 MB · Se optimiza automáticamente.</p>
            {puedeEditar && <div className="saga-company-actions">
              <input ref={archivoRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={subirLogo} hidden aria-label="Seleccionar logotipo" />
              <button type="button" className="saga-btn saga-btn-primary" disabled={procesandoLogo} onClick={() => archivoRef.current?.click()}>
                <i className="fas fa-upload" aria-hidden="true" /> {procesandoLogo ? "Procesando..." : logoPath ? "Reemplazar logotipo" : "Subir logotipo"}
              </button>
              {logoPath && <button type="button" className="saga-btn saga-btn-secondary" disabled={procesandoLogo} onClick={eliminarLogo}><i className="fas fa-trash-alt" aria-hidden="true" /> Eliminar</button>}
            </div>}
          </div>
        </div>
      </section>

      <form onSubmit={guardar}>
        {GRUPOS.map((grupo) => (
          <section className="saga-card saga-company-panel" key={grupo.titulo}>
            <div className="saga-company-section-head">
              <div className="saga-company-section-icon"><i className={`fas ${grupo.icono}`} aria-hidden="true" /></div>
              <div><h3>{grupo.titulo}</h3><p>{grupo.descripcion}</p></div>
            </div>
            <div className="saga-form-row">{grupo.campos.map(campoInput)}</div>
            {grupo.titulo === "Ubicación y preferencias" && <div className="saga-form-group">
              <label htmlFor="direccion">Dirección</label>
              <textarea id="direccion" name="direccion" className="saga-textarea" rows={3}
                value={form.direccion} onChange={cambiar} disabled={!puedeEditar || guardando} />
            </div>}
          </section>
        ))}
        <div className="saga-company-footer">
          <div className="saga-company-footer-note"><i className={`fas ${hayCambios ? "fa-exclamation-circle" : "fa-shield-alt"}`} aria-hidden="true" /> {hayCambios ? "Tienes cambios pendientes de guardar" : "Los cambios se registran en el historial de auditoría"}</div>
          {puedeEditar && <div className="saga-company-actions">
            <button type="button" className="saga-btn saga-btn-secondary" disabled={!hayCambios || guardando} onClick={() => { setForm({ ...original }); setError(""); setMensaje(""); }}>Cancelar cambios</button>
            <button type="submit" className="saga-btn saga-btn-primary" disabled={!hayCambios || guardando}><i className="fas fa-save" aria-hidden="true" /> {guardando ? "Guardando..." : "Guardar cambios"}</button>
          </div>}
        </div>
      </form>
    </div>
  );
}

export default DatosEmpresa;
