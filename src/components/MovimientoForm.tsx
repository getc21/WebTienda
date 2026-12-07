import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeftRight, CheckCircle2, Info } from 'lucide-react';
import {
  CONFIRMED_MOVEMENT_TYPES,
  DEFAULT_MOVEMENT_TYPE,
  validateMovimientoValues,
  type MovimientoFieldName,
  type MovimientoValues,
  type RegistroResponse,
} from '../../shared/contracts.js';
import { ApiClientError, makeApi } from '../services/makeApi.js';
import { ConfirmModal } from './ConfirmModal.js';

interface MovimientoFormProps {
  makeConfigured: boolean | null;
}

const EMPTY_MOVIMIENTO: MovimientoValues = {
  ID_Movimiento: '',
  Fecha: '',
  ID_Surtido: '',
  Codigo_Diseno: '',
  Codigo_Color: '',
  Tipo_Movimiento: DEFAULT_MOVEMENT_TYPE,
  Metraje_Vendido: '',
  Motivo_Cliente: '',
};

const FIELD_LABELS: Array<{ name: MovimientoFieldName; label: string; col: string }> = [
  { name: 'ID_Movimiento', label: 'ID del movimiento', col: 'Col A · ID_Movimiento' },
  { name: 'Fecha', label: 'Fecha', col: 'Col B · Fecha' },
  { name: 'ID_Surtido', label: 'ID del surtido', col: 'Col C · ID_Surtido' },
  { name: 'Codigo_Diseno', label: 'Código del diseño', col: 'Col D · Codigo_Diseno' },
  { name: 'Codigo_Color', label: 'Código del color', col: 'Col E · Codigo_Color' },
  { name: 'Tipo_Movimiento', label: 'Tipo de movimiento', col: 'Col F · Tipo_Movimiento' },
  { name: 'Metraje_Vendido', label: 'Metraje', col: 'Col G · Metraje_Vendido' },
  { name: 'Motivo_Cliente', label: 'Motivo / cliente', col: 'Col H · Motivo_Cliente' },
];

function getLocalIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function MovimientoForm({ makeConfigured }: MovimientoFormProps) {
  const [values, setValues] = useState<MovimientoValues>(EMPTY_MOVIMIENTO);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingValues, setPendingValues] = useState<MovimientoValues | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<RegistroResponse | null>(null);

  function handleChange(field: MovimientoFieldName, nextVal: string) {
    setValues((prev) => ({ ...prev, [field]: nextVal }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
    if (submitError) setSubmitError(null);
  }

  function handleReviewSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    setSuccessResult(null);

    const validation = validateMovimientoValues(values);
    if (!validation.ok || !validation.data) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setPendingValues(validation.data);
  }

  async function handleConfirmedSend() {
    if (!pendingValues) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await makeApi.registrarMovimiento(pendingValues);
      if (response.ok !== true) {
        setSubmitError('Make no confirmó el registro en la hoja Movimientos.');
        setPendingValues(null);
        return;
      }

      setSuccessResult(response);
      setPendingValues(null);
      setValues(EMPTY_MOVIMIENTO);
      setFieldErrors({});
    } catch (err) {
      setPendingValues(null);
      if (err instanceof ApiClientError) {
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
        }
        setSubmitError(err.message);
      } else {
        setSubmitError('No se pudo completar el registro del movimiento.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="movimiento-title" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h1 id="movimiento-title" className="page-title">
            Registrar movimiento
          </h1>
          <p className="page-description">
            Registra una venta en la hoja <code>Movimientos</code> mediante la acción{' '}
            <code>registrar_movimiento</code>.
          </p>
        </div>
      </div>

      <div className="banner is-info" role="note">
        <Info size={18} className="banner-icon" aria-hidden="true" />
        <div className="banner-body">
          <p className="banner-text">
            Las ventas de telas siempre se registran en <code>Movimientos</code>, nunca como una
            nueva fila en <code>Inventario_color</code>.
          </p>
        </div>
      </div>

      {makeConfigured === false && (
        <div className="banner is-warning" role="status">
          <Info size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">Configuración pendiente en Make</p>
            <p className="banner-text">
              Falta configurar <code>MAKE_WEBHOOK_URL</code> en el servidor y verificar el mapeo del
              módulo Google Sheets Add Row (ID 25) en Make.
            </p>
          </div>
        </div>
      )}

      {successResult && (
        <div className="banner is-success" role="status" aria-live="polite">
          <CheckCircle2 size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">Movimiento registrado correctamente</p>
            <p className="banner-text">
              Hoja: <strong>{successResult.sheet ?? 'Movimientos'}</strong>
              {successResult.rowNumber !== undefined
                ? ` · Fila: ${successResult.rowNumber}`
                : ''}
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="banner is-error" role="alert">
          <AlertCircle size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">No se pudo registrar el movimiento</p>
            <p className="banner-text">{submitError}</p>
          </div>
        </div>
      )}

      <form className="card" onSubmit={handleReviewSubmit} noValidate>
        <div className="form-grid">
          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-ID_Movimiento" className="field-label">
                ID del movimiento *
              </label>
              <span className="field-col-tag">Col A · ID_Movimiento</span>
            </div>
            <input
              id="mov-ID_Movimiento"
              name="ID_Movimiento"
              type="text"
              className="field-input"
              value={values.ID_Movimiento}
              placeholder="Ej. MOV-001 (según regla del negocio)"
              aria-invalid={Boolean(fieldErrors.ID_Movimiento)}
              aria-describedby={fieldErrors.ID_Movimiento ? 'mov-ID_Movimiento-error' : undefined}
              onChange={(e) => handleChange('ID_Movimiento', e.target.value)}
            />
            {fieldErrors.ID_Movimiento && (
              <span id="mov-ID_Movimiento-error" className="field-error" role="alert">
                {fieldErrors.ID_Movimiento}
              </span>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-Fecha" className="field-label">
                Fecha *
              </label>
              <span className="field-col-tag">Col B · Fecha</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="mov-Fecha"
                name="Fecha"
                type="date"
                className="field-input"
                value={values.Fecha}
                aria-invalid={Boolean(fieldErrors.Fecha)}
                aria-describedby={fieldErrors.Fecha ? 'mov-Fecha-error' : undefined}
                onChange={(e) => handleChange('Fecha', e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleChange('Fecha', getLocalIsoToday())}
              >
                Hoy
              </button>
            </div>
            {fieldErrors.Fecha && (
              <span id="mov-Fecha-error" className="field-error" role="alert">
                {fieldErrors.Fecha}
              </span>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-ID_Surtido" className="field-label">
                ID del surtido *
              </label>
              <span className="field-col-tag">Col C · ID_Surtido</span>
            </div>
            <input
              id="mov-ID_Surtido"
              name="ID_Surtido"
              type="text"
              className="field-input"
              value={values.ID_Surtido}
              placeholder="Ej. SUR-001"
              aria-invalid={Boolean(fieldErrors.ID_Surtido)}
              aria-describedby={fieldErrors.ID_Surtido ? 'mov-ID_Surtido-error' : undefined}
              onChange={(e) => handleChange('ID_Surtido', e.target.value)}
            />
            {fieldErrors.ID_Surtido && (
              <span id="mov-ID_Surtido-error" className="field-error" role="alert">
                {fieldErrors.ID_Surtido}
              </span>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-Codigo_Diseno" className="field-label">
                Código del diseño *
              </label>
              <span className="field-col-tag">Col D · Codigo_Diseno</span>
            </div>
            <input
              id="mov-Codigo_Diseno"
              name="Codigo_Diseno"
              type="text"
              className="field-input"
              value={values.Codigo_Diseno}
              placeholder="Ej. DIS-101"
              aria-invalid={Boolean(fieldErrors.Codigo_Diseno)}
              aria-describedby={fieldErrors.Codigo_Diseno ? 'mov-Codigo_Diseno-error' : undefined}
              onChange={(e) => handleChange('Codigo_Diseno', e.target.value)}
            />
            {fieldErrors.Codigo_Diseno && (
              <span id="mov-Codigo_Diseno-error" className="field-error" role="alert">
                {fieldErrors.Codigo_Diseno}
              </span>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-Codigo_Color" className="field-label">
                Código del color *
              </label>
              <span className="field-col-tag">Col E · Codigo_Color</span>
            </div>
            <input
              id="mov-Codigo_Color"
              name="Codigo_Color"
              type="text"
              className="field-input"
              value={values.Codigo_Color}
              placeholder="Ej. COL-04"
              aria-invalid={Boolean(fieldErrors.Codigo_Color)}
              aria-describedby={fieldErrors.Codigo_Color ? 'mov-Codigo_Color-error' : undefined}
              onChange={(e) => handleChange('Codigo_Color', e.target.value)}
            />
            {fieldErrors.Codigo_Color && (
              <span id="mov-Codigo_Color-error" className="field-error" role="alert">
                {fieldErrors.Codigo_Color}
              </span>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="mov-Metraje_Vendido" className="field-label">
                Metraje *
              </label>
              <span className="field-col-tag">Col G · Metraje_Vendido</span>
            </div>
            <input
              id="mov-Metraje_Vendido"
              name="Metraje_Vendido"
              type="text"
              inputMode="decimal"
              className="field-input"
              value={values.Metraje_Vendido}
              placeholder="Ej. 5"
              aria-invalid={Boolean(fieldErrors.Metraje_Vendido)}
              aria-describedby={
                fieldErrors.Metraje_Vendido ? 'mov-Metraje_Vendido-error' : undefined
              }
              onChange={(e) => handleChange('Metraje_Vendido', e.target.value)}
            />
            {fieldErrors.Metraje_Vendido && (
              <span id="mov-Metraje_Vendido-error" className="field-error" role="alert">
                {fieldErrors.Metraje_Vendido}
              </span>
            )}
          </div>

          <div className="field-group is-full">
            <div className="field-label-row">
              <label htmlFor="mov-Tipo_Movimiento" className="field-label">
                Tipo de movimiento *
              </label>
              <span className="field-col-tag">Col F · Tipo_Movimiento</span>
            </div>

            <select
              id="mov-Tipo_Movimiento"
              name="Tipo_Movimiento"
              className="field-select"
              value={values.Tipo_Movimiento}
              aria-invalid={Boolean(fieldErrors.Tipo_Movimiento)}
              aria-describedby={
                fieldErrors.Tipo_Movimiento ? 'mov-Tipo_Movimiento-error' : undefined
              }
              onChange={(e) => handleChange('Tipo_Movimiento', e.target.value)}
            >
              {CONFIRMED_MOVEMENT_TYPES.map((typeOption) => (
                <option key={typeOption} value={typeOption}>
                  {typeOption}
                </option>
              ))}
            </select>
            <span className="field-hint">
              Catálogo confirmado para esta tienda: solo se registran movimientos de tipo Venta.
            </span>
            {fieldErrors.Tipo_Movimiento && (
              <span id="mov-Tipo_Movimiento-error" className="field-error" role="alert">
                {fieldErrors.Tipo_Movimiento}
              </span>
            )}
          </div>

          <div className="field-group is-full">
            <div className="field-label-row">
              <label htmlFor="mov-Motivo_Cliente" className="field-label">
                Motivo / cliente *
              </label>
              <span className="field-col-tag">Col H · Motivo_Cliente</span>
            </div>
            <input
              id="mov-Motivo_Cliente"
              name="Motivo_Cliente"
              type="text"
              className="field-input"
              value={values.Motivo_Cliente}
              placeholder="Ej. Venta mostrador — Cliente o motivo del movimiento"
              aria-invalid={Boolean(fieldErrors.Motivo_Cliente)}
              aria-describedby={fieldErrors.Motivo_Cliente ? 'mov-Motivo_Cliente-error' : undefined}
              onChange={(e) => handleChange('Motivo_Cliente', e.target.value)}
            />
            {fieldErrors.Motivo_Cliente && (
              <span id="mov-Motivo_Cliente-error" className="field-error" role="alert">
                {fieldErrors.Motivo_Cliente}
              </span>
            )}
          </div>
        </div>

        <div className="form-actions">
          <span className="field-hint">
            Se solicitará confirmación visual antes de enviar los datos a Make.
          </span>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            <ArrowLeftRight size={17} aria-hidden="true" />
            <span>Registrar movimiento</span>
          </button>
        </div>
      </form>

      <ConfirmModal
        open={Boolean(pendingValues)}
        title="Confirmar registro de movimiento"
        description='Se enviará la acción "registrar_movimiento" para agregar una nueva fila en la hoja Movimientos.'
        entries={
          pendingValues
            ? FIELD_LABELS.map((f) => ({ label: f.name, value: pendingValues[f.name] }))
            : []
        }
        confirmLabel="Confirmar y registrar"
        isSubmitting={isSubmitting}
        onConfirm={handleConfirmedSend}
        onCancel={() => setPendingValues(null)}
      />
    </section>
  );
}
