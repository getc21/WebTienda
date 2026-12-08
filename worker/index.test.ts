// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type WorkerEnv } from './index.js';

const ALLOWED_ORIGIN = 'https://proyectofinal-10f07.web.app';

function createEnv(allowed = true): WorkerEnv {
  return {
    MAKE_WEBHOOK_URL: 'https://hook.example.test',
    MAKE_VALUES_SHAPE: 'nested',
    ALLOWED_ORIGINS: allowed ? ALLOWED_ORIGIN : '',
    API_LIMITER: {
      limit: vi.fn().mockResolvedValue({ success: true }),
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Cloudflare Worker proxy', () => {
  it('valida y reenvía inventario a Make sin exponer la URL del webhook', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, action: 'registrar', sheet: 'Inventario_color' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('https://worker.test/api/make/inventario', {
      method: 'POST',
      headers: {
        Origin: ALLOWED_ORIGIN,
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.10',
      },
      body: JSON.stringify({
        values: {
          ID_Surtido: 'SUR-1',
          Codigo_Diseno: 'DIS-1',
          Codigo_Color: 'COL-1',
          Nombre_Color: 'Negro',
          Metros_Iniciales: '100',
          Metros_Actuales: '100',
          Metros_Vendidos: '0',
        },
      }),
    });

    const response = await worker.fetch(request, createEnv());
    const [, init] = fetchMock.mock.calls[0];
    const responseBody = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ALLOWED_ORIGIN);
    expect(responseBody).toMatchObject({ ok: true, action: 'registrar' });
    expect(JSON.parse(String(init.body))).toEqual({
      action: 'registrar',
      values: {
        ID_Surtido: 'SUR-1',
        Codigo_Diseno: 'DIS-1',
        Codigo_Color: 'COL-1',
        Nombre_Color: 'Negro',
        Metros_Iniciales: '100',
        Metros_Actuales: '100',
        Metros_Vendidos: '0',
      },
    });
    expect(JSON.stringify(responseBody)).not.toContain('hook.example.test');
  });

  it('rechaza campos inválidos antes de llamar a Make', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('https://worker.test/api/make/inventario', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: { ID_Surtido: 'SUR-1' } }),
    });

    const response = await worker.fetch(request, createEnv());

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('VALIDATION_ERROR');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aplica el límite de solicitudes antes de llamar a Make', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const env = createEnv();
    env.API_LIMITER.limit = vi.fn().mockResolvedValue({ success: false });
    const request = new Request('https://worker.test/api/make/informe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Informe' }),
    });

    const response = await worker.fetch(request, env);

    expect(response.status).toBe(429);
    expect((await response.json()).code).toBe('RATE_LIMITED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bloquea orígenes fuera de la lista permitida', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('https://worker.test/api/health', {
      headers: { Origin: 'https://otro-sitio.example' },
    });

    const response = await worker.fetch(request, createEnv());

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
