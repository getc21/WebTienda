import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import vercelHandler from '../api/[...path].js';
import { createApp } from './app.js';
import type { ServerConfig } from './config.js';
import { createMakeClient } from './makeClient.js';

const BASE_CONFIG: ServerConfig = {
  port: 3001,
  nodeEnv: 'test',
  makeWebhookUrl: 'https://hook.example.test/make-webhook',
  makeValuesShape: 'nested',
  makeRequestTimeoutMs: 5000,
  rateLimitWindowMs: 60000,
  rateLimitMaxRequests: 100,
  allowedOrigins: [],
};

describe('Backend proxy e integración Make', () => {
  it('expone la ruta de salud mediante el handler serverless de Vercel', async () => {
    const res = await request(vercelHandler).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('reporta en /api/health si MAKE_WEBHOOK_URL está configurada sin exponer la URL', async () => {
    const appPending = createApp({
      config: { ...BASE_CONFIG, makeWebhookUrl: '' },
    });

    const res = await request(appPending).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.makeConfigured).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('hook.example.test');
  });

  it('devuelve 503 MAKE_NOT_CONFIGURED cuando falta MAKE_WEBHOOK_URL', async () => {
    const app = createApp({
      config: { ...BASE_CONFIG, makeWebhookUrl: '' },
    });

    const res = await request(app).post('/api/make/informe').send({ message: 'Informe' });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('MAKE_NOT_CONFIGURED');
  });

  it('reenvía informe a Make y devuelve response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ response: '## 1. Resumen ejecutivo\nTodo en orden.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app).post('/api/make/informe').send({ message: 'Resumen hoy' });

    expect(res.status).toBe(200);
    expect(res.body.response).toContain('Resumen ejecutivo');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0];
    expect(JSON.parse(String(init.body))).toEqual({
      action: 'informe',
      message: 'Resumen hoy',
    });
  });

  it('rechaza con 400 campos inválidos antes de llamar a Make en inventario', async () => {
    const mockFetch = vi.fn();
    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app)
      .post('/api/make/inventario')
      .send({ values: { ID_Surtido: 'SUR-1', Metros_Iniciales: 'invalido' } });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.fieldErrors.Metros_Iniciales).toBeDefined();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('falla con 502 MAKE_NOT_CONFIRMED si Make no responde ok: true', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, action: 'registrar' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app).post('/api/make/inventario').send({
      values: {
        ID_Surtido: 'SUR-01',
        Codigo_Diseno: 'DIS-01',
        Codigo_Color: 'COL-01',
        Nombre_Color: 'Negro',
        Metros_Iniciales: '100',
        Metros_Actuales: '100',
        Metros_Vendidos: '0',
      },
    });

    expect(res.status).toBe(502);
    expect(res.body.code).toBe('MAKE_NOT_CONFIRMED');
  });

  it('maneja JSON inválido desde Make con 502 MAKE_INVALID_RESPONSE', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response('not-json', { status: 200 }),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app).post('/api/make/informe').send({});

    expect(res.status).toBe(502);
    expect(res.body.code).toBe('MAKE_INVALID_RESPONSE');
  });

  it('detecta respuesta "Accepted" de Make con mensaje claro de escenario/webhook', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response('Accepted', {
        status: 200,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      }),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app).post('/api/make/informe').send({});

    expect(res.status).toBe(502);
    expect(res.body.code).toBe('MAKE_INVALID_RESPONSE');
    expect(res.body.error).toContain('Accepted');
  });

  it('recupera la envolvente {"response":"..."} cuando Make incluye saltos de línea o comillas sin escapar', async () => {
    const rawBody =
      '{"response":"## 1. Resumen ejecutivo\nStock estable con tipo "Venta"."}';
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(rawBody, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'nested',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: BASE_CONFIG, makeClient });
    const res = await request(app).post('/api/make/informe').send({});

    expect(res.status).toBe(200);
    expect(res.body.response).toContain('## 1. Resumen ejecutivo');
    expect(res.body.response).toContain('Stock estable con tipo "Venta".');
  });

  it('soporta envío en modo flat cuando MAKE_VALUES_SHAPE=flat', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          action: 'registrar_movimiento',
          sheet: 'Movimientos',
          rowNumber: 42,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const makeClient = createMakeClient({
      webhookUrl: BASE_CONFIG.makeWebhookUrl,
      valuesShape: 'flat',
      timeoutMs: 5000,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const app = createApp({ config: { ...BASE_CONFIG, makeValuesShape: 'flat' }, makeClient });
    const res = await request(app).post('/api/make/movimientos').send({
      values: {
        ID_Movimiento: 'MOV-42',
        Fecha: '2026-12-07',
        ID_Surtido: 'SUR-01',
        Codigo_Diseno: 'DIS-01',
        Codigo_Color: 'COL-01',
        Tipo_Movimiento: 'Venta',
        Metraje_Vendido: '5',
        Motivo_Cliente: 'Venta tienda',
      },
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      action: 'registrar_movimiento',
      sheet: 'Movimientos',
      rowNumber: 42,
    });

    const [, init] = mockFetch.mock.calls[0];
    expect(JSON.parse(String(init.body))).toEqual({
      action: 'registrar_movimiento',
      ID_Movimiento: 'MOV-42',
      Fecha: '2026-12-07',
      ID_Surtido: 'SUR-01',
      Codigo_Diseno: 'DIS-01',
      Codigo_Color: 'COL-01',
      Tipo_Movimiento: 'Venta',
      Metraje_Vendido: '5',
      Motivo_Cliente: 'Venta tienda',
    });
  });
});
