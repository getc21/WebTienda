import {
  DEFAULT_INFORME_MESSAGE,
  validateInformeMessage,
  validateInventarioValues,
  validateMovimientoValues,
  type ApiErrorPayload,
  type HealthStatus,
} from '../shared/contracts.js';
import { createMakeClient, MakeIntegrationError } from '../server/makeClient.js';

const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 60_000;

interface RateLimiterBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  MAKE_WEBHOOK_URL?: string;
  MAKE_VALUES_SHAPE?: string;
  MAKE_REQUEST_TIMEOUT_MS?: string;
  ALLOWED_ORIGINS?: string;
  API_LIMITER: RateLimiterBinding;
}

class RequestBodyTooLargeError extends Error {}

function allowedOrigins(env: WorkerEnv): Set<string> {
  return new Set(
    (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function responseHeaders(request: Request, env: WorkerEnv): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  const origin = request.headers.get('Origin');
  if (origin && allowedOrigins(env).has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return headers;
}

function jsonResponse(
  request: Request,
  env: WorkerEnv,
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: responseHeaders(request, env),
  });
}

function apiError(
  request: Request,
  env: WorkerEnv,
  status: number,
  code: ApiErrorPayload['code'],
  error: string,
  fieldErrors?: Record<string, string>,
): Response {
  return jsonResponse(
    request,
    env,
    { code, error, ...(fieldErrors ? { fieldErrors } : {}) },
    status,
  );
}

async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw new RequestBodyTooLargeError();
  }

  if (!request.body) return {};

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RequestBodyTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return text.trim() ? JSON.parse(text) : {};
}

function requestTimeoutMs(env: WorkerEnv): number {
  const parsed = Number.parseInt(env.MAKE_REQUEST_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

function healthStatus(env: WorkerEnv): HealthStatus {
  const pendingConfiguration: string[] = [];
  if (!env.MAKE_WEBHOOK_URL?.trim()) {
    pendingConfiguration.push(
      'Configurar MAKE_WEBHOOK_URL como secreto del Worker con la URL real del webhook de Make.',
    );
  }
  pendingConfiguration.push(
    'Confirmar en Make si el webhook espera los campos dentro de "values" (nested) o en primer nivel (flat).',
    'Configurar el mapeo de campos en los módulos Google Sheets Add Row (ID 23 Inventario_color e ID 25 Movimientos) en Make.',
    'Confirmar formato de IDs y reglas de negocio de metraje.',
  );

  return {
    status: 'ok',
    makeConfigured: Boolean(env.MAKE_WEBHOOK_URL?.trim()),
    valuesShape: env.MAKE_VALUES_SHAPE === 'flat' ? 'flat' : 'nested',
    pendingConfiguration,
  };
}

function getMakeClient(env: WorkerEnv) {
  return createMakeClient({
    webhookUrl: env.MAKE_WEBHOOK_URL?.trim() ?? '',
    valuesShape: env.MAKE_VALUES_SHAPE === 'flat' ? 'flat' : 'nested',
    timeoutMs: requestTimeoutMs(env),
  });
}

async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  const origins = allowedOrigins(env);

  if (origin && !origins.has(origin)) {
    return apiError(request, env, 403, 'NETWORK_ERROR', 'Este origen no está permitido.');
  }

  if (request.method === 'OPTIONS') {
    if (!origin || !origins.has(origin)) {
      return new Response(null, { status: 204 });
    }
    const headers = responseHeaders(request, env);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
    return new Response(null, { status: 204, headers });
  }

  if (url.pathname === '/api/health') {
    if (request.method !== 'GET') {
      return apiError(request, env, 405, 'NETWORK_ERROR', 'Método no permitido.');
    }
    return jsonResponse(request, env, healthStatus(env));
  }

  const route =
    url.pathname === '/api/make/informe'
      ? 'informe'
      : url.pathname === '/api/make/inventario'
        ? 'inventario'
        : url.pathname === '/api/make/movimientos'
          ? 'movimientos'
          : null;

  if (!route) {
    return apiError(request, env, 404, 'NETWORK_ERROR', 'La ruta solicitada no existe.');
  }
  if (request.method !== 'POST') {
    return apiError(request, env, 405, 'NETWORK_ERROR', 'Método no permitido.');
  }

  const ipAddress = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const rateLimit = await env.API_LIMITER.limit({ key: ipAddress });
  if (!rateLimit.success) {
    return apiError(
      request,
      env,
      429,
      'RATE_LIMITED',
      'Se superó el límite de solicitudes permitido. Espera unos segundos e intenta de nuevo.',
    );
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return apiError(request, env, 413, 'VALIDATION_ERROR', 'El cuerpo supera el límite de 64 KB.');
    }
    if (error instanceof SyntaxError) {
      return apiError(request, env, 400, 'VALIDATION_ERROR', 'El cuerpo de la solicitud no es JSON válido.');
    }
    throw error;
  }

  const makeClient = getMakeClient(env);

  if (route === 'informe') {
    const rawMessage =
      body && typeof body === 'object' && 'message' in body
        ? (body as Record<string, unknown>).message
        : DEFAULT_INFORME_MESSAGE;
    const validation = validateInformeMessage(rawMessage);
    if (!validation.ok || !validation.data) {
      return apiError(
        request,
        env,
        400,
        'VALIDATION_ERROR',
        'El mensaje para generar el informe no es válido.',
        validation.fieldErrors,
      );
    }
    return jsonResponse(request, env, await makeClient.requestInforme(validation.data.message));
  }

  const rawValues =
    body && typeof body === 'object' && 'values' in body
      ? (body as Record<string, unknown>).values
      : body;

  if (route === 'inventario') {
    const validation = validateInventarioValues(rawValues);
    if (!validation.ok || !validation.data) {
      return apiError(
        request,
        env,
        400,
        'VALIDATION_ERROR',
        'Revisa los campos obligatorios del formulario de inventario.',
        validation.fieldErrors,
      );
    }
    return jsonResponse(request, env, await makeClient.registrarInventario(validation.data));
  }

  const validation = validateMovimientoValues(rawValues);
  if (!validation.ok || !validation.data) {
    return apiError(
      request,
      env,
      400,
      'VALIDATION_ERROR',
      'Revisa los campos obligatorios del formulario de movimiento.',
      validation.fieldErrors,
    );
  }
  return jsonResponse(request, env, await makeClient.registrarMovimiento(validation.data));
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    try {
      return await handleApiRequest(request, env);
    } catch (error) {
      if (error instanceof MakeIntegrationError) {
        console.error(`[MakeProxy] ${request.method} ${new URL(request.url).pathname} -> ${error.code}: ${error.message}`);
        return apiError(request, env, error.statusCode, error.code, error.message);
      }
      console.error(`[MakeProxy] ${request.method} ${new URL(request.url).pathname} -> Error interno inesperado`);
      return apiError(
        request,
        env,
        500,
        'NETWORK_ERROR',
        'Ocurrió un error interno en el servidor proxy.',
      );
    }
  },
};
