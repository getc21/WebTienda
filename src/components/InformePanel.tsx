import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  FileBarChart2,
  Info,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { DEFAULT_INFORME_MESSAGE, type InformeResponse } from '../../shared/contracts.js';
import { ApiClientError, makeApi } from '../services/makeApi.js';
import { parseAgentReport } from '../utils/reportParser.js';

interface InformePanelProps {
  makeConfigured: boolean | null;
}

function formatDateTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function InformePanel({ makeConfigured }: InformePanelProps) {
  const [message, setMessage] = useState(DEFAULT_INFORME_MESSAGE);
  const [showCustomPrompt, setShowCustomPrompt] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<InformeResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'sections' | 'full'>('sections');

  async function handleGenerate() {
    const trimmed = message.trim();
    if (!trimmed) {
      setError('Escribe un mensaje para consultar al agente de tienda.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setCopied(false);

    try {
      const result = await makeApi.generarInforme(trimmed);
      setReport(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Ocurrió un error inesperado al solicitar el informe.');
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCopy() {
    if (!report?.response) return;
    try {
      await navigator.clipboard.writeText(report.response);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('No se pudo copiar el informe al portapapeles.');
    }
  }

  const parsed = report ? parseAgentReport(report.response) : null;

  return (
    <section aria-labelledby="informe-title" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h1 id="informe-title" className="page-title">
            Informe general
          </h1>
          <p className="page-description">
            Solicita al Agente tienda en Make un análisis consolidado de diseños, inventario por
            color, movimientos, totales y semanas S9/S10.
          </p>
        </div>

        <div className="meta-badge" aria-live="polite">
          <Clock size={14} aria-hidden="true" />
          <span>
            {report
              ? `Última consulta: ${formatDateTime(report.requestedAt)}`
              : 'Sin consultas realizadas'}
          </span>
        </div>
      </div>

      {makeConfigured === false && (
        <div className="banner is-warning" role="status">
          <Info size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">Webhook de Make pendiente de configurar</p>
            <p className="banner-text">
              Define <code>MAKE_WEBHOOK_URL</code> en el archivo <code>.env</code> del servidor
              para conectar esta consulta con tu escenario de Make.
            </p>
          </div>
        </div>
      )}

      <div className="card report-controls">
        <div className="report-toolbar">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerate}
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 size={17} className="spin" aria-hidden="true" />
              ) : (
                <FileBarChart2 size={17} aria-hidden="true" />
              )}
              <span>{isLoading ? 'Generando informe…' : 'Generar informe'}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowCustomPrompt((prev) => !prev)}
            >
              {showCustomPrompt ? 'Ocultar instrucción' : 'Personalizar instrucción (11.message)'}
            </button>
          </div>

          <span className="field-hint">
            Acción enviada: <code>action = &quot;informe&quot;</code> · límite Make: 100 filas/hoja
          </span>
        </div>

        {showCustomPrompt && (
          <div className="field-group">
            <label htmlFor="informe-message" className="field-label">
              Mensaje enviado al Agente tienda
            </label>
            <textarea
              id="informe-message"
              className="field-textarea"
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={isLoading}
            />
            <span className="field-hint">
              Por defecto se envía: &quot;{DEFAULT_INFORME_MESSAGE}&quot;
            </span>
          </div>
        )}
      </div>

      {isLoading && (
        <div className="card" role="status" aria-live="polite">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Loader2 size={20} className="spin" aria-hidden="true" />
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>
                Procesando solicitud en Make…
              </p>
              <p className="field-hint" style={{ margin: '2px 0 0' }}>
                El agente está consultando las hojas Diseños, Inventario_color, Movimientos,
                Totales, Resumen_S9 y Resumen_S10.
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="banner is-error" role="alert">
          <AlertCircle size={18} className="banner-icon" aria-hidden="true" />
          <div className="banner-body">
            <p className="banner-title">No se pudo obtener el informe</p>
            <p className="banner-text">{error}</p>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleGenerate}
                disabled={isLoading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Volver a intentar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {report && parsed && !isLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: '14px 20px' }}>
            <div className="report-toolbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                  Resultado del agente
                </span>
                {parsed.isStructured && (
                  <div className="chip-row" style={{ margin: 0 }}>
                    <button
                      type="button"
                      className={`choice-chip ${viewMode === 'sections' ? 'is-selected' : ''}`}
                      onClick={() => setViewMode('sections')}
                    >
                      Vista por secciones ({parsed.sections.length})
                    </button>
                    <button
                      type="button"
                      className={`choice-chip ${viewMode === 'full' ? 'is-selected' : ''}`}
                      onClick={() => setViewMode('full')}
                    >
                      Documento completo
                    </button>
                  </div>
                )}
              </div>

              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                <span>{copied ? 'Copiado' : 'Copiar informe'}</span>
              </button>
            </div>
          </div>

          {parsed.isStructured && viewMode === 'sections' ? (
            <div className="report-sections-grid">
              {parsed.sections.map((section) => (
                <article
                  key={section.id}
                  className={`report-section-card is-${section.kind}`}
                >
                  <h2 className="report-section-title">{section.title}</h2>
                  <div className="markdown-body">
                    <Markdown remarkPlugins={[remarkGfm]}>{section.content}</Markdown>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <article className="card">
              <div className="markdown-body">
                <Markdown remarkPlugins={[remarkGfm]}>{report.response}</Markdown>
              </div>
            </article>
          )}
        </div>
      )}
    </section>
  );
}
