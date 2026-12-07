export type ValuesShape = 'nested' | 'flat';

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  makeWebhookUrl: string;
  makeValuesShape: ValuesShape;
  makeRequestTimeoutMs: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  allowedOrigins: string[];
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const rawWebhook = (env.MAKE_WEBHOOK_URL ?? '').trim();
  const makeWebhookUrl = isValidHttpUrl(rawWebhook) ? rawWebhook : '';
  const makeValuesShape: ValuesShape = env.MAKE_VALUES_SHAPE === 'flat' ? 'flat' : 'nested';
  const allowedOrigins = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: parsePositiveInt(env.PORT, 3001),
    nodeEnv: env.NODE_ENV ?? 'development',
    makeWebhookUrl,
    makeValuesShape,
    makeRequestTimeoutMs: parsePositiveInt(env.MAKE_REQUEST_TIMEOUT_MS, 60000),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 30),
    allowedOrigins,
  };
}

export function getPendingConfigurationList(config: ServerConfig): string[] {
  const pending: string[] = [];
  if (!config.makeWebhookUrl) {
    pending.push('Configurar MAKE_WEBHOOK_URL en el archivo .env del servidor con la URL real del webhook de Make.');
  }
  pending.push(
    'Confirmar en Make si el webhook espera los campos dentro de "values" (nested) o en primer nivel (flat).',
    'Configurar el mapeo de campos en los módulos Google Sheets Add Row (ID 23 Inventario_color e ID 25 Movimientos) en Make.',
    'Confirmar formato de IDs y reglas de negocio de metraje.',
  );
  return pending;
}
