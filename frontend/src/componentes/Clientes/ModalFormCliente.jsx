/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from "react";
import { apiRequest } from "../../servicios/apiClient.js";
import { useFormSaga } from "../../hooks/comunes/useFormSaga.js";
import {
  validarEmail,
  validarLongitud,
  validarRequerido,
  validarTelefonoMX,
} from "../../utils/validadores.js";

const FORM_INICIAL = {
  tipo_persona: "FISICA",
  nombres: "",
  apellido_paterno: "",
  apellido_materno: "",
  nombre_comercial: "",
  telefono: "",
  whatsapp: "",
  correo: "",
  calle: "",
  numero_exterior: "",
  numero_interior: "",
  colonia: "",
  codigo_postal: "",
  municipio: "",
  estado_geografico: "",
  pais: "México",
  referencias: "",
  observaciones: "",
};

function construirPayloadCliente(form) {
  const limpio = (val) => (typeof val === "string" ? val.trim() : val ?? "");
  return {
    tipo_persona: form.tipo_persona || "FISICA",
    nombres: limpio(form.nombres),
    apellido_paterno: limpio(form.apellido_paterno),
    apellido_materno: limpio(form.apellido_materno),
    nombre_comercial: limpio(form.nombre_comercial),
    telefono: limpio(form.telefono),
    whatsapp: limpio(form.whatsapp),
    correo: limpio(form.correo),
    calle: limpio(form.calle),
    numero_exterior: limpio(form.numero_exterior),
    numero_interior: limpio(form.numero_interior),
    colonia: limpio(form.colonia),
    codigo_postal: limpio(form.codigo_postal),
    municipio: limpio(form.municipio),
    estado_geografico: limpio(form.estado_geografico),
    pais: limpio(form.pais) || "México",
    referencias: limpio(form.referencias),
    observaciones: limpio(form.observaciones),
  };
}

export default function ModalFormCliente({
  abierto,
  cliente,
  onClose,
  onGuardado,
}) {
  const {
    valores: form,
    errores,
    setErrores,
    setCampo,
    validar,
    resetForm,
  } = useFormSaga(FORM_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState("");

  useEffect(() => {
    if (!abierto) return;
    setErrorGeneral("");
    setGuardando(false);
    if (cliente) {
      resetForm({
        ...FORM_INICIAL,
        ...Object.fromEntries(
          Object.keys(FORM_INICIAL).map((k) => [
            k,
            cliente[k] ?? FORM_INICIAL[k],
          ])
        ),
      });
    } else {
      resetForm(FORM_INICIAL);
    }
  }, [abierto, cliente, resetForm]);

  if (!abierto) return null;

  const editando = Boolean(cliente?.id);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorGeneral("");

    const payload = construirPayloadCliente(form);

    const esValido = validar({
      nombres: [
        validarRequerido(payload.nombres, "El nombre"),
        validarLongitud(payload.nombres, {
          min: 2,
          max: 150,
          etiqueta: "El nombre",
        }),
      ],
      telefono: [
        validarTelefonoMX(payload.telefono, {
          requerido: true,
          etiqueta: "El teléfono",
        }),
      ],
      whatsapp: [
        validarTelefonoMX(payload.whatsapp, {
          requerido: false,
          etiqueta: "El WhatsApp",
        }),
      ],
      correo: [validarEmail(payload.correo, { requerido: false })],
      calle: [validarRequerido(payload.calle, "La calle")],
      numero_exterior: [
        validarRequerido(payload.numero_exterior, "El número exterior"),
      ],
      colonia: [validarRequerido(payload.colonia, "La colonia")],
      codigo_postal: [
        validarRequerido(payload.codigo_postal, "El código postal"),
      ],
      municipio: [validarRequerido(payload.municipio, "El municipio")],
      estado_geografico: [
        validarRequerido(payload.estado_geografico, "El estado"),
      ],
    });

    if (!esValido) return;

    try {
      setGuardando(true);
      const datos = await apiRequest(
        editando ? `/clientes/${cliente.id}` : "/clientes",
        {
          method: editando ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );

      if (typeof onGuardado === "function") {
        await onGuardado(datos.cliente, editando);
      }
      onClose?.();
    } catch (err) {
      if (err?.data?.errores) {
        setErrores(err.data.errores);
      }
      setErrorGeneral(err.message || "No se pudo guardar el cliente.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="saga-modal-overlay clientes-modal-overlay"
      onMouseDown={(e) =>
        e.target === e.currentTarget && !guardando && onClose?.()
      }
    >
      <div className="saga-modal saga-modal-lg clientes-modal">
        <div className="saga-modal-header">
          <div>
            <h2>{editando ? "Editar cliente" : "Agregar cliente"}</h2>
            {editando && <p>{cliente.folio}</p>}
          </div>
          <button
            type="button"
            className="saga-btn-close"
            aria-label="Cerrar"
            disabled={guardando}
            onClick={() => onClose?.()}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <form className="clientes-modal-form" onSubmit={handleSubmit} noValidate>
          <div className="saga-modal-body clientes-form">
            {errorGeneral && (
              <div className="clientes-error">
                <i className="fas fa-circle-exclamation"></i>
                {errorGeneral}
              </div>
            )}

            <h3 className="clientes-seccion-titulo">
              <span className="clientes-seccion-icono">
                <i className="fas fa-id-card"></i>
              </span>
              <span>
                Identificación<small>Datos principales del cliente</small>
              </span>
            </h3>

            <div className="clientes-form-grid">
              <label className="saga-form-group">
                <span>Tipo de cliente</span>
                <select
                  className="saga-select"
                  value={form.tipo_persona}
                  onChange={(e) => setCampo("tipo_persona", e.target.value)}
                  disabled={guardando}
                >
                  <option value="FISICA">Persona física</option>
                  <option value="MORAL">Persona moral</option>
                </select>
              </label>

              <label className="saga-form-group">
                <span>Nombre(s) *</span>
                <input
                  className={`saga-input ${errores.nombres ? "is-invalid" : ""}`}
                  value={form.nombres}
                  onChange={(e) => setCampo("nombres", e.target.value)}
                  maxLength="150"
                  disabled={guardando}
                />
                {errores.nombres && (
                  <span className="saga-field-error">{errores.nombres}</span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Apellido paterno</span>
                <input
                  className="saga-input"
                  value={form.apellido_paterno}
                  onChange={(e) => setCampo("apellido_paterno", e.target.value)}
                  maxLength="100"
                  disabled={guardando}
                />
              </label>

              <label className="saga-form-group">
                <span>Apellido materno</span>
                <input
                  className="saga-input"
                  value={form.apellido_materno}
                  onChange={(e) => setCampo("apellido_materno", e.target.value)}
                  maxLength="100"
                  disabled={guardando}
                />
              </label>

              <label className="saga-form-group clientes-span-2">
                <span>Nombre comercial</span>
                <input
                  className="saga-input"
                  value={form.nombre_comercial}
                  onChange={(e) => setCampo("nombre_comercial", e.target.value)}
                  maxLength="180"
                  disabled={guardando}
                />
              </label>
            </div>

            <h3 className="clientes-seccion-titulo">
              <span className="clientes-seccion-icono">
                <i className="fas fa-address-book"></i>
              </span>
              <span>
                Contacto<small>Medios para comunicarse con el cliente</small>
              </span>
            </h3>

            <div className="clientes-form-grid">
              <label className="saga-form-group">
                <span>Teléfono *</span>
                <input
                  className={`saga-input ${errores.telefono ? "is-invalid" : ""}`}
                  type="tel"
                  value={form.telefono}
                  onChange={(e) => setCampo("telefono", e.target.value)}
                  maxLength="190"
                  disabled={guardando}
                />
                {errores.telefono && (
                  <span className="saga-field-error">{errores.telefono}</span>
                )}
              </label>

              <label className="saga-form-group">
                <span>WhatsApp</span>
                <input
                  className={`saga-input ${errores.whatsapp ? "is-invalid" : ""}`}
                  value={form.whatsapp}
                  onChange={(e) => setCampo("whatsapp", e.target.value)}
                  maxLength="190"
                  disabled={guardando}
                />
                {errores.whatsapp && (
                  <span className="saga-field-error">{errores.whatsapp}</span>
                )}
              </label>

              <label className="saga-form-group clientes-span-2">
                <span>Correo electrónico</span>
                <input
                  className={`saga-input ${errores.correo ? "is-invalid" : ""}`}
                  type="email"
                  value={form.correo}
                  onChange={(e) => setCampo("correo", e.target.value)}
                  maxLength="190"
                  disabled={guardando}
                />
                {errores.correo && (
                  <span className="saga-field-error">{errores.correo}</span>
                )}
              </label>
            </div>

            <h3 className="clientes-seccion-titulo">
              <span className="clientes-seccion-icono">
                <i className="fas fa-location-dot"></i>
              </span>
              <span>
                Domicilio<small>Ubicación y referencias del cliente</small>
              </span>
            </h3>

            <div className="clientes-form-grid">
              <label className="saga-form-group clientes-span-2">
                <span>Calle *</span>
                <input
                  className={`saga-input ${errores.calle ? "is-invalid" : ""}`}
                  value={form.calle}
                  onChange={(e) => setCampo("calle", e.target.value)}
                  maxLength="180"
                  disabled={guardando}
                />
                {errores.calle && (
                  <span className="saga-field-error">{errores.calle}</span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Núm. exterior *</span>
                <input
                  className={`saga-input ${errores.numero_exterior ? "is-invalid" : ""}`}
                  value={form.numero_exterior}
                  onChange={(e) => setCampo("numero_exterior", e.target.value)}
                  maxLength="30"
                  disabled={guardando}
                />
                {errores.numero_exterior && (
                  <span className="saga-field-error">
                    {errores.numero_exterior}
                  </span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Núm. interior</span>
                <input
                  className="saga-input"
                  value={form.numero_interior}
                  onChange={(e) => setCampo("numero_interior", e.target.value)}
                  maxLength="30"
                  disabled={guardando}
                />
              </label>

              <label className="saga-form-group">
                <span>Colonia *</span>
                <input
                  className={`saga-input ${errores.colonia ? "is-invalid" : ""}`}
                  value={form.colonia}
                  onChange={(e) => setCampo("colonia", e.target.value)}
                  maxLength="150"
                  disabled={guardando}
                />
                {errores.colonia && (
                  <span className="saga-field-error">{errores.colonia}</span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Código postal *</span>
                <input
                  className={`saga-input ${errores.codigo_postal ? "is-invalid" : ""}`}
                  value={form.codigo_postal}
                  onChange={(e) => setCampo("codigo_postal", e.target.value)}
                  maxLength="10"
                  disabled={guardando}
                />
                {errores.codigo_postal && (
                  <span className="saga-field-error">
                    {errores.codigo_postal}
                  </span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Municipio *</span>
                <input
                  className={`saga-input ${errores.municipio ? "is-invalid" : ""}`}
                  value={form.municipio}
                  onChange={(e) => setCampo("municipio", e.target.value)}
                  maxLength="150"
                  disabled={guardando}
                />
                {errores.municipio && (
                  <span className="saga-field-error">{errores.municipio}</span>
                )}
              </label>

              <label className="saga-form-group">
                <span>Estado *</span>
                <input
                  className={`saga-input ${errores.estado_geografico ? "is-invalid" : ""}`}
                  value={form.estado_geografico}
                  onChange={(e) => setCampo("estado_geografico", e.target.value)}
                  maxLength="120"
                  disabled={guardando}
                />
                {errores.estado_geografico && (
                  <span className="saga-field-error">
                    {errores.estado_geografico}
                  </span>
                )}
              </label>

              <label className="saga-form-group clientes-span-2">
                <span>Referencias</span>
                <textarea
                  className="saga-textarea"
                  value={form.referencias}
                  onChange={(e) => setCampo("referencias", e.target.value)}
                  rows="2"
                  disabled={guardando}
                />
              </label>

              <label className="saga-form-group clientes-span-2">
                <span>Observaciones</span>
                <textarea
                  className="saga-textarea"
                  value={form.observaciones}
                  onChange={(e) => setCampo("observaciones", e.target.value)}
                  rows="2"
                  disabled={guardando}
                />
              </label>
            </div>
          </div>

          <div className="saga-modal-footer">
            <button
              type="button"
              className="saga-btn saga-btn-secondary"
              onClick={() => onClose?.()}
              disabled={guardando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="saga-btn saga-btn-primary"
              disabled={guardando}
            >
              {guardando ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>Guardando...
                </>
              ) : (
                <>
                  <i className="fas fa-save"></i>
                  {editando ? "Guardar cambios" : "Crear cliente"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}