import path from 'node:path';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  DEFAULT_INFORME_MESSAGE,
  validateInformeMessage,
  validateInventarioValues,
  validateMovimientoValues,
  type ApiErrorPayload,
  type HealthStatus,
} from '../shared/contracts.js';
import {
  getPendingConfigurationList,
  loadServerConfig,
  type ServerConfig,
} from './config.js';
import { createMakeClient, MakeIntegrationError, type MakeClient } from './makeClient.js';

export interface CreateAppOptions {
  config?: ServerConfig;
  makeClient?: MakeClient;
  distDir?: string;
  serveFrontend?: boolean;
}

function sendApiError(res: Response, status: number, payload: ApiErrorPayload): void {
  res.status(status).json(payload);
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const config = options.config ?? loadServerConfig();
  const makeClient =
    options.makeClient ??
    createMakeClient({
      webhookUrl: config.makeWebhookUrl,
      valuesShape: config.makeValuesShape,
      timeoutMs: config.makeRequestTimeoutMs,
    });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  if (config.allowedOrigins.length > 0) {
    app.use('/api', (req: Request, res: Response, next: NextFunction) => {
      const origin = req.headers.origin;
      if (origin && config.allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  const limiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.rateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      sendApiError(res, 429, {
        code: 'RATE_LIMITED',
        error: 'Se superó el límite de solicitudes permitido. Espera unos segundos e intenta de nuevo.',
      });
    },
  });

  app.use('/api/make', limiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    const status: HealthStatus = {
      status: 'ok',
      makeConfigured: Boolean(config.makeWebhookUrl),
      valuesShape: config.makeValuesShape,
      pendingConfiguration: getPendingConfigurationList(config),
    };
    res.json(status);
  });

  app.post('/api/make/informe', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawMessage =
        req.body && typeof req.body === 'object' && 'message' in req.body
          ? (req.body as Record<string, unknown>).message
          : DEFAULT_INFORME_MESSAGE;

      const validation = validateInformeMessage(rawMessage);
      if (!validation.ok || !validation.data) {
        sendApiError(res, 400, {
          code: 'VALIDATION_ERROR',
          error: 'El mensaje para generar el informe no es válido.',
          fieldErrors: validation.fieldErrors,
        });
        return;
      }

      const result = await makeClient.requestInforme(validation.data.message);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/make/inventario', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawValues =
        req.body && typeof req.body === 'object' && 'values' in req.body
          ? (req.body as Record<string, unknown>).values
          : req.body;

      const validation = validateInventarioValues(rawValues);
      if (!validation.ok || !validation.data) {
        sendApiError(res, 400, {
          code: 'VALIDATION_ERROR',
          error: 'Revisa los campos obligatorios del formulario de inventario.',
          fieldErrors: validation.fieldErrors,
        });
        return;
      }

      const result = await makeClient.registrarInventario(validation.data);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/make/movimientos', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawValues =
        req.body && typeof req.body === 'object' && 'values' in req.body
          ? (req.body as Record<string, unknown>).values
          : req.body;

      const validation = validateMovimientoValues(rawValues);
      if (!validation.ok || !validation.data) {
        sendApiError(res, 400, {
          code: 'VALIDATION_ERROR',
          error: 'Revisa los campos obligatorios del formulario de movimiento.',
          fieldErrors: validation.fieldErrors,
        });
        return;
      }

      const result = await makeClient.registrarMovimiento(validation.data);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  // Manejo centralizado de errores sin exponer secretos ni URLs internas
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      sendApiError(res, 400, {
        code: 'VALIDATION_ERROR',
        error: 'El cuerpo de la solicitud no es JSON válido.',
      });
      return;
    }

    if (err instanceof MakeIntegrationError) {
      console.error(`[MakeProxy] ${req.method} ${req.path} -> ${err.code}: ${err.message}`);
      sendApiError(res, err.statusCode, {
        code: err.code,
        error: err.message,
      });
      return;
    }

    console.error(`[MakeProxy] ${req.method} ${req.path} -> Error interno inesperado`);
    sendApiError(res, 500, {
      code: 'NETWORK_ERROR',
      error: 'Ocurrió un error interno en el servidor proxy.',
    });
  });

  if (config.nodeEnv === 'production' && options.serveFrontend !== false) {
    const distDir = options.distDir ?? path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response, next: NextFunction) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}
