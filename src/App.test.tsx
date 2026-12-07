import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Aplicación web Gestión de Telas', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('genera el informe general y muestra las secciones recibidas de Make', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return jsonResponse({
          status: 'ok',
          makeConfigured: true,
          valuesShape: 'nested',
          pendingConfiguration: [],
        });
      }
      if (url === '/api/make/informe') {
        return jsonResponse({
          response:
            '## 1. Resumen ejecutivo\nStock estable.\n\n## 8. Alertas\nColor rojo bajo stock.',
          requestedAt: '2026-12-07T16:00:00.000Z',
        });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    const generateBtn = await screen.findByRole('button', { name: /Generar informe/i });
    await user.click(generateBtn);

    expect(await screen.findByText(/1\. Resumen ejecutivo/i)).toBeInTheDocument();
    expect(screen.getByText(/Stock estable\./i)).toBeInTheDocument();
    expect(screen.getByText(/Color rojo bajo stock\./i)).toBeInTheDocument();
  });

  it('muestra error y conserva datos en Registrar inventario cuando falla Make', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return jsonResponse({
          status: 'ok',
          makeConfigured: true,
          valuesShape: 'nested',
          pendingConfiguration: [],
        });
      }
      if (url === '/api/make/inventario') {
        return jsonResponse(
          {
            code: 'MAKE_HTTP_ERROR',
            error: 'Make devolvió una respuesta HTTP no exitosa (500).',
          },
          502,
        );
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await user.click(screen.getAllByRole('button', { name: /Registrar inventario/i })[0]);

    await user.type(screen.getByLabelText(/ID del surtido/i), 'SUR-100');
    await user.type(screen.getByLabelText(/Código de diseño/i), 'DIS-20');
    await user.type(screen.getByLabelText(/Código de color/i), 'COL-05');
    await user.type(screen.getByLabelText(/Nombre del color/i), 'Terracota');
    await user.type(screen.getByLabelText(/Metros iniciales/i), '120');
    await user.type(screen.getByLabelText(/Metros actuales/i), '120');
    await user.type(screen.getByLabelText(/Metros vendidos/i), '0');

    const main = screen.getByRole('main');
    await user.click(within(main).getByRole('button', { name: /^Registrar inventario$/i }));

    // Confirma en el modal
    const confirmBtn = await screen.findByRole('button', { name: /Confirmar y registrar/i });
    await user.click(confirmBtn);

    expect(
      await screen.findByText(/Make devolvió una respuesta HTTP no exitosa/i),
    ).toBeInTheDocument();

    // El formulario NO debe limpiarse al fallar
    expect(screen.getByLabelText(/ID del surtido/i)).toHaveValue('SUR-100');
    expect(screen.getByLabelText(/Nombre del color/i)).toHaveValue('Terracota');
  });

  it('limpia Registrar movimiento únicamente después de confirmar ok: true', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/health') {
        return jsonResponse({
          status: 'ok',
          makeConfigured: true,
          valuesShape: 'nested',
          pendingConfiguration: [],
        });
      }
      if (url === '/api/make/movimientos') {
        return jsonResponse({
          ok: true,
          action: 'registrar_movimiento',
          sheet: 'Movimientos',
          rowNumber: 15,
        });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await user.click(screen.getAllByRole('button', { name: /Registrar movimiento/i })[0]);

    await user.type(screen.getByLabelText(/ID del movimiento/i), 'MOV-15');
    await user.type(screen.getByLabelText(/Fecha/i), '2026-12-07');
    await user.type(screen.getByLabelText(/ID del surtido/i), 'SUR-100');
    await user.type(screen.getByLabelText(/Código del diseño/i), 'DIS-20');
    await user.type(screen.getByLabelText(/Código del color/i), 'COL-05');
    expect(screen.getByLabelText(/Tipo de movimiento/i)).toHaveValue('Venta');
    await user.type(screen.getByLabelText(/Metraje/i), '8');
    await user.type(screen.getByLabelText(/Motivo \/ cliente/i), 'Venta tienda');

    const main = screen.getByRole('main');
    await user.click(within(main).getByRole('button', { name: /^Registrar movimiento$/i }));
    await user.click(await screen.findByRole('button', { name: /Confirmar y registrar/i }));

    await waitFor(() => {
      expect(screen.getByText(/Movimiento registrado correctamente/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Fila: 15/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/ID del movimiento/i)).toHaveValue('');
  });
});
