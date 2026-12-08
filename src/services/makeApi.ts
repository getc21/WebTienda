import {
  DEFAULT_INFORME_MESSAGE,
  type ApiErrorPayload,
  type HealthStatus,
  type InformeResponse,
  type InventarioValues,
  type MovimientoValues,
  type RegistroResponse,
} from '../../shared/contracts.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorPayload['code'];
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    code: ApiErrorPayload['code'],
    message: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'No se pudo conectar con el servidor de la aplicación. Verifica tu conexión e intenta nuevamente.',
    );
  }

  let body: unknown = null;
  const rawText = await response.text();
  if (rawText.trim()) {
    try {
      body = JSON.parse(rawText);
    } catch {
      throw new ApiClientError(
        response.status,
        'MAKE_INVALID_RESPONSE',
        'El servidor devolvió una respuesta que no es JSON válido.',
      );
    }
  }

  if (!response.ok) {
    const errPayload = body as Partial<ApiErrorPayload> | null;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? 'MAKE_HTTP_ERROR',
      errPayload?.error ?? `Error en la solicitud (HTTP ${response.status}).`,
      errPayload?.fieldErrors,
    );
  }

  if (!body || typeof body !== 'object') {
    throw new ApiClientError(
      response.status,
      'MAKE_INVALID_RESPONSE',
      'El servidor devolvió una respuesta vacía o inválida.',
    );
  }

  return body as T;
}

export const makeApi = {
  getHealth(): Promise<HealthStatus> {
    return requestJson<HealthStatus>(apiUrl('/api/health'), { method: 'GET' });
  },

  generarInforme(message: string = DEFAULT_INFORME_MESSAGE): Promise<InformeResponse> {
    return requestJson<InformeResponse>(apiUrl('/api/make/informe'), {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },

  async registrarInventario(values: InventarioValues): Promise<RegistroResponse> {
    const result = await requestJson<RegistroResponse>(apiUrl('/api/make/inventario'), {
      method: 'POST',
      body: JSON.stringify({ values }),
    });
    if (result.ok !== true) {
      throw new ApiClientError(
        502,
        'MAKE_NOT_CONFIRMED',
        'El servidor no confirmó el registro en Inventario_color.',
      );
    }
    return result;
  },

  async registrarMovimiento(values: MovimientoValues): Promise<RegistroResponse> {
    const result = await requestJson<RegistroResponse>(apiUrl('/api/make/movimientos'), {
      method: 'POST',
      body: JSON.stringify({ values }),
    });
    if (result.ok !== true) {
      throw new ApiClientError(
        502,
        'MAKE_NOT_CONFIRMED',
        'El servidor no confirmó el registro en Movimientos.',
      );
    }
    return result;
  },
};
