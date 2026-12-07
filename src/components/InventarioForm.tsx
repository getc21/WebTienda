import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Info, PackagePlus } from 'lucide-react';
import {
  validateInventarioValues,
  type InventarioFieldName,
  type InventarioValues,
  type RegistroResponse,
} from '../../shared/contracts.js';
import { ApiClientError, makeApi } from '../services/makeApi.js';
import { ConfirmModal } from './ConfirmModal.js';

interface InventarioFormProps {
  makeConfigured: boolean | null;
}

const EMPTY_INVENTARIO: InventarioValues = {
  ID_Surtido: '',
  Codigo_Diseno: '',
  Codigo_Color: '',
  Nombre_Color: '',
  Metros_Iniciales: '',
  Metros_Actuales: '',
  Metros_Vendidos: '',
};

interface FieldMeta {
  name: InventarioFieldName;
  label: string;
  col: string;
  placeholder: string;
  hint?: string;
  inputMode?: 'text' | 'decimal';
}

const FIELD_DEFS: FieldMeta[] = [
  {
    name: 'ID_Surtido',
    label: 'ID del surtido',
    col: 'Col A · ID_Surtido',
    placeholder: 'Ej. SUR-001 (según regla del negocio)',
    hint: 'Identificador del surtido. No se genera automáticamente.',
  },
  {
    name: 'Codigo_Diseno',
    label: 'Código de diseño',
    col: 'Col B · Codigo_Diseno',
    placeholder: 'Ej. DIS-101',
  },
  {
    name: 'Codigo_Color',
    label: 'Código de color',
    col: 'Col C · Codigo_Color',
    placeholder: 'Ej. COL-04',
  },
  {
    name: 'Nombre_Color',
    label: 'Nombre del color',
    col: 'Col D · Nombre_Color',
    placeholder: 'Ej. Azul marino',
  },
  {
    name: 'Metros_Iniciales',
    label: 'Metros iniciales',
    col: 'Col E · Metros_Iniciales',
    placeholder: 'Ej. 100',
    inputMode: 'decimal',
  },
  {
    name: 'Metros_Actuales',
    label: 'Metros actuales',
    col: 'Col F · Metros_Actuales',
    placeholder: 'Ej. 100',
    hint: 'Ingresa el valor exacto; no se asume igualdad con Metros iniciales.',
    inputMode: 'decimal',
  },
  {
    name: 'Metros_Vendidos',
    label: 'Metros vendidos',
    col: 'Col G · Metros_Vendidos',
    placeholder: 'Ej. 0',
    inputMode: 'decimal',
  },
];

export function InventarioForm({ makeConfigured }: InventarioFormProps) {
  const [values, setValues] = useState<InventarioValues>(EMPTY_INVENTARIO);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingValues, setPendingValues] = useState<InventarioValues | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<RegistroResponse | null>(null);

  function handleChange(field: InventarioFieldName, nextVal: string) {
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

    const validation = validateInventarioValues(values);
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
      const response = await makeApi.registrarInventario(pendingValues);
      if (response.ok !== true) {
        setSubmitError('Make no confirmó el registro en la hoja Inventario_color.');
        setPendingValues(null);
        return;
      }

      setSuccessResult(response);
      setPendingValues(null);
      setValues(EMPTY_INVENTARIO);
      setFieldErrors({});
    } catch (err) {
      setPendingValues(null);
      if (err instanceof ApiClientError) {
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
        }
        setSubmitError(err.message);
      } else {
        setSubmitError('No se pudo completar el registro de inventario.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="inventario-title" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h1 id="inventario-title" className="page-title">
            Registrar inventario
          </h1>
          <p className="page-description">
            Agrega un nuevo surtido a la hoja <code>Inventario_color</code> mediante la acción{' '}
            <code>registrar</code> en Make.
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
              módulo Google Sheets Add Row (ID 23) en Make.
            </p>
          </div>
        </div>
      )}

      {successResult && (
        <div className="banner is-success" role="status" aria-live="polite">
          <CheckCircle2 size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">Inventario registrado correctamente</p>
            <p className="banner-text">
              Hoja: <strong>{successResult.sheet ?? 'Inventario_color'}</strong>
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
            <p className="banner-title">No se pudo registrar el inventario</p>
            <p className="banner-text">{submitError}</p>
          </div>
        </div>
      )}

      <form className="card" onSubmit={handleReviewSubmit} noValidate>
        <div className="form-grid">
          {FIELD_DEFS.map((field) => {
            const errorMsg = fieldErrors[field.name];
            const inputId = `inv-${field.name}`;
            const errorId = `inv-${field.name}-error`;

            return (
              <div key={field.name} className="field-group">
                <div className="field-label-row">
                  <label htmlFor={inputId} className="field-label">
                    {field.label} *
                  </label>
                  <span className="field-col-tag">{field.col}</span>
                </div>
                <input
                  id={inputId}
                  name={field.name}
                  type="text"
                  inputMode={field.inputMode ?? 'text'}
                  className="field-input"
                  value={values[field.name]}
                  placeholder={field.placeholder}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? errorId : undefined}
                  onChange={(e) => handleChange(field.name, e.target.value)}
                />
                {field.hint && !errorMsg && <span className="field-hint">{field.hint}</span>}
                {errorMsg && (
                  <span id={errorId} className="field-error" role="alert">
                    {errorMsg}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="form-actions">
          <span className="field-hint">
            Se solicitará confirmación visual antes de enviar los datos a Make.
          </span>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            <PackagePlus size={17} aria-hidden="true" />
            <span>Registrar inventario</span>
          </button>
        </div>
      </form>

      <ConfirmModal
        open={Boolean(pendingValues)}
        title="Confirmar registro de inventario"
        description='Se enviará la acción "registrar" para agregar una nueva fila en la hoja Inventario_color.'
        entries={
          pendingValues
            ? FIELD_DEFS.map((f) => ({ label: f.name, value: pendingValues[f.name] }))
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
