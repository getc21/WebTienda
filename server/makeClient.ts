import {
  MAKE_ACTIONS,
  type ApiErrorPayload,
  type InformeResponse,
  type InventarioValues,
  type MakeAction,
  type MovimientoValues,
  type RegistroResponse,
} from '../shared/contracts.js';
import type { ValuesShape } from './config.js';

export class MakeIntegrationError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorPayload['code'];

  constructor(statusCode: number, code: ApiErrorPayload['code'], message: string) {
    super(message);
    this.name = 'MakeIntegrationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface MakeClient {
  requestInforme(message: string): Promise<InformeResponse>;
  registrarInventario(values: InventarioValues): Promise<RegistroResponse>;
  registrarMovimiento(values: MovimientoValues): Promise<RegistroResponse>;
}

export interface HttpMakeClientOptions {
  webhookUrl: string;
  valuesShape: ValuesShape;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export function buildRegistroPayload(
  action: typeof MAKE_ACTIONS.REGISTRAR_INVENTARIO | typeof MAKE_ACTIONS.REGISTRAR_MOVIMIENTO,
  values: InventarioValues | MovimientoValues,
  valuesShape: ValuesShape,
): Record<string, unknown> {
  if (valuesShape === 'flat') {
    return { action, ...values };
  }
  return { action, values };
}

/**
 * El módulo WebhookRespond (ID 13) de Make inserta {{12.response}} dentro de {"response":"..."}
 * sin escapar saltos de línea ni comillas cuando no hay un módulo JSON intermedio.
 * Este rescate aplica únicamente a esa envolvente exacta.
 */
function tryRecoverMakeResponseEnvelope(raw: string): Record<string, unknown> | null {
  const match = /^\{\s*"response"\s*:\s*"([\s\S]*)"\s*\}$/.exec(raw);
  if (!match) return null;

  const escapedControls = raw
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');

  try {
    const parsed = JSON.parse(escapedControls);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Si también contiene comillas dobles sin escapar dentro de 12.response, devolvemos el texto íntegro.
  }

  return { response: match[1] };
}

export function createMakeClient(options: HttpMakeClientOptions): MakeClient {
  const fetchFn = options.fetchImpl ?? fetch;

  async function postToWebhook(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!options.webhookUrl) {
      throw new MakeIntegrationError(
        503,
        'MAKE_NOT_CONFIGURED',
        'La URL del webhook de Make no está configurada en el servidor (MAKE_WEBHOOK_URL).',
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(options.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new MakeIntegrationError(
          504,
          'MAKE_TIMEOUT',
          'Make tardó demasiado en responder. Intenta nuevamente en unos instantes.',
        );
      }
      throw new MakeIntegrationError(
        502,
        'NETWORK_ERROR',
        'No se pudo establecer comunicación con el webhook de Make.',
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new MakeIntegrationError(
        502,
        'MAKE_HTTP_ERROR',
        `Make devolvió una respuesta HTTP no exitosa (${response.status}).`,
      );
    }

    const rawText = await response.text();
    const trimmed = rawText.trim();
    if (!trimmed) {
      throw new MakeIntegrationError(
        502,
        'MAKE_INVALID_RESPONSE',
        'Make devolvió una respuesta vacía.',
      );
    }

    if (trimmed === 'Accepted') {
      throw new MakeIntegrationError(
        502,
        'MAKE_INVALID_RESPONSE',
        'Make devolvió "Accepted" (texto plano) en lugar de JSON. Verifica en Make que el escenario esté activado (ON), que el webhook reconozca el campo "action" y que la ruta llegue al módulo Webhook Response.',
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      const recovered = tryRecoverMakeResponseEnvelope(trimmed);
      if (!recovered) {
        throw new MakeIntegrationError(
          502,
          'MAKE_INVALID_RESPONSE',
          'La respuesta de Make no tiene un formato JSON válido.',
        );
      }
      parsed = recovered;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new MakeIntegrationError(
        502,
        'MAKE_INVALID_RESPONSE',
        'La respuesta JSON de Make no tiene la estructura esperada.',
      );
    }

    return parsed as Record<string, unknown>;
  }

  async function executeRegistro(
    action: typeof MAKE_ACTIONS.REGISTRAR_INVENTARIO | typeof MAKE_ACTIONS.REGISTRAR_MOVIMIENTO,
    values: InventarioValues | MovimientoValues,
  ): Promise<RegistroResponse> {
    const payload = buildRegistroPayload(action, values, options.valuesShape);
    const data = await postToWebhook(payload);

    if (data.ok !== true) {
      throw new MakeIntegrationError(
        502,
        'MAKE_NOT_CONFIRMED',
        'Make no confirmó el registro (falta ok: true en la respuesta).',
      );
    }

    const returnedAction =
      typeof data.action === 'string' && data.action.trim() ? (data.action as MakeAction) : action;

    return {
      ok: true,
      action: returnedAction,
      sheet: typeof data.sheet === 'string' ? data.sheet : undefined,
      rowNumber:
        typeof data.rowNumber === 'number' || typeof data.rowNumber === 'string'
          ? data.rowNumber
          : undefined,
    };
  }

  return {
    async requestInforme(message: string): Promise<InformeResponse> {
      const data = await postToWebhook({
        action: MAKE_ACTIONS.INFORME,
        message,
      });

      if (typeof data.response !== 'string' || !data.response.trim()) {
        throw new MakeIntegrationError(
          502,
          'MAKE_INVALID_RESPONSE',
          'La respuesta de Make no incluye el campo de texto "response" esperado para el informe.',
        );
      }

      return {
        response: data.response,
        requestedAt: new Date().toISOString(),
      };
    },

    async registrarInventario(values: InventarioValues): Promise<RegistroResponse> {
      return executeRegistro(MAKE_ACTIONS.REGISTRAR_INVENTARIO, values);
    },

    async registrarMovimiento(values: MovimientoValues): Promise<RegistroResponse> {
      return executeRegistro(MAKE_ACTIONS.REGISTRAR_MOVIMIENTO, values);
    },
  };
}
