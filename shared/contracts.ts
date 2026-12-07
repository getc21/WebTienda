/**
 * Contratos, esquemas de campos y validaciones compartidas entre frontend y backend.
 * Basado estrictamente en ESPECIFICACION_FRONTEND.md (Blueprint: Sesion 11 Integration Make AI Agent).
 */

export const MAKE_ACTIONS = {
  INFORME: 'informe',
  REGISTRAR_INVENTARIO: 'registrar',
  REGISTRAR_MOVIMIENTO: 'registrar_movimiento',
} as const;

export type MakeAction = (typeof MAKE_ACTIONS)[keyof typeof MAKE_ACTIONS];

export const DEFAULT_INFORME_MESSAGE = 'Genera el informe general de la tienda.';

/**
 * Catálogo cerrado confirmado por el negocio para Tipo_Movimiento en Movimientos.
 */
export const CONFIRMED_MOVEMENT_TYPES = ['Venta'] as const;
export const DEFAULT_MOVEMENT_TYPE = 'Venta';

export const INVENTARIO_FIELDS = [
  'ID_Surtido',
  'Codigo_Diseno',
  'Codigo_Color',
  'Nombre_Color',
  'Metros_Iniciales',
  'Metros_Actuales',
  'Metros_Vendidos',
] as const;

export type InventarioFieldName = (typeof INVENTARIO_FIELDS)[number];
export type InventarioValues = Record<InventarioFieldName, string>;

export const MOVIMIENTO_FIELDS = [
  'ID_Movimiento',
  'Fecha',
  'ID_Surtido',
  'Codigo_Diseno',
  'Codigo_Color',
  'Tipo_Movimiento',
  'Metraje_Vendido',
  'Motivo_Cliente',
] as const;

export type MovimientoFieldName = (typeof MOVIMIENTO_FIELDS)[number];
export type MovimientoValues = Record<MovimientoFieldName, string>;

export interface InformeRequest {
  message?: string;
}

export interface InformeResponse {
  response: string;
  requestedAt: string;
}

export interface RegistroResponse {
  ok: true;
  action: MakeAction;
  sheet?: string;
  rowNumber?: string | number;
}

export interface HealthStatus {
  status: 'ok';
  makeConfigured: boolean;
  valuesShape: 'nested' | 'flat';
  pendingConfiguration: string[];
}

export interface ApiErrorPayload {
  error: string;
  code:
    | 'MAKE_NOT_CONFIGURED'
    | 'VALIDATION_ERROR'
    | 'MAKE_HTTP_ERROR'
    | 'MAKE_TIMEOUT'
    | 'MAKE_INVALID_RESPONSE'
    | 'MAKE_NOT_CONFIRMED'
    | 'NETWORK_ERROR'
    | 'RATE_LIMITED';
  fieldErrors?: Record<string, string>;
}

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  fieldErrors: Record<string, string>;
}

const NUMERIC_PATTERN = /^\d+(?:[.,]\d+)?$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Normaliza un valor de metraje validando que sea un número finito >= 0.
 * Devuelve la cadena normalizada con punto decimal, compatible con campos texto en Make.
 */
export function parseValidMetraje(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return null;
  }
  const trimmed = String(raw).trim();
  if (!NUMERIC_PATTERN.test(trimmed)) {
    return null;
  }
  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return normalized;
}

/**
 * Valida una fecha en formato YYYY-MM-DD verificando que sea una fecha real del calendario.
 */
export function isValidIsoDate(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  const match = ISO_DATE_PATTERN.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function readTrimmedString(obj: Record<string, unknown>, key: string): string {
  const val = obj[key];
  return typeof val === 'string' ? val.trim() : typeof val === 'number' ? String(val).trim() : '';
}

function validateFields(
  input: unknown,
  fields: readonly string[],
  numericFields: ReadonlySet<string>,
  dateFields: ReadonlySet<string> = new Set(),
): ValidationResult<Record<string, string>> {
  const fieldErrors: Record<string, string> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      fieldErrors: { _form: 'Los datos enviados no tienen un formato válido.' },
    };
  }

  const record = input as Record<string, unknown>;
  const cleaned: Record<string, string> = {};

  for (const field of fields) {
    const value = readTrimmedString(record, field);
    if (!value) {
      fieldErrors[field] = 'Este campo es obligatorio.';
      continue;
    }

    if (numericFields.has(field)) {
      const normalized = parseValidMetraje(value);
      if (normalized === null) {
        fieldErrors[field] = 'Ingresa un metraje numérico válido (mayor o igual a 0).';
        continue;
      }
      cleaned[field] = normalized;
      continue;
    }

    if (dateFields.has(field) && !isValidIsoDate(value)) {
      fieldErrors[field] = 'Ingresa una fecha válida en formato AAAA-MM-DD.';
      continue;
    }

    cleaned[field] = value;
  }

  return {
    ok: Object.keys(fieldErrors).length === 0,
    data: Object.keys(fieldErrors).length === 0 ? cleaned : undefined,
    fieldErrors,
  };
}

const INVENTARIO_NUMERIC_FIELDS = new Set<string>([
  'Metros_Iniciales',
  'Metros_Actuales',
  'Metros_Vendidos',
]);

const MOVIMIENTO_NUMERIC_FIELDS = new Set<string>(['Metraje_Vendido']);
const MOVIMIENTO_DATE_FIELDS = new Set<string>(['Fecha']);

export function validateInventarioValues(input: unknown): ValidationResult<InventarioValues> {
  return validateFields(
    input,
    INVENTARIO_FIELDS,
    INVENTARIO_NUMERIC_FIELDS,
  ) as ValidationResult<InventarioValues>;
}

export function validateMovimientoValues(input: unknown): ValidationResult<MovimientoValues> {
  const base = validateFields(
    input,
    MOVIMIENTO_FIELDS,
    MOVIMIENTO_NUMERIC_FIELDS,
    MOVIMIENTO_DATE_FIELDS,
  );
  const data = base.data;
  if (data) {
    const allowed = new Set<string>(CONFIRMED_MOVEMENT_TYPES);
    if (!allowed.has(data.Tipo_Movimiento)) {
      return {
        ok: false,
        fieldErrors: {
          ...base.fieldErrors,
          Tipo_Movimiento: 'El tipo de movimiento permitido es únicamente "Venta".',
        },
      };
    }
  } else if (
    input &&
    typeof input === 'object' &&
    !Array.isArray(input) &&
    !base.fieldErrors.Tipo_Movimiento
  ) {
    const rawType = readTrimmedString(input as Record<string, unknown>, 'Tipo_Movimiento');
    if (rawType && !(CONFIRMED_MOVEMENT_TYPES as readonly string[]).includes(rawType)) {
      return {
        ok: false,
        fieldErrors: {
          ...base.fieldErrors,
          Tipo_Movimiento: 'El tipo de movimiento permitido es únicamente "Venta".',
        },
      };
    }
  }
  return base as ValidationResult<MovimientoValues>;
}

export function validateInformeMessage(raw: unknown): ValidationResult<{ message: string }> {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) {
    return {
      ok: false,
      fieldErrors: { message: 'El mensaje de consulta no puede estar vacío.' },
    };
  }
  return {
    ok: true,
    data: { message: value },
    fieldErrors: {},
  };
}
