export type ReportSectionKind =
  | 'resumen'
  | 'indicadores'
  | 'ventas'
  | 'inventario'
  | 'disenos'
  | 'movimientos'
  | 'comparacion'
  | 'alertas'
  | 'recomendaciones'
  | 'limitaciones'
  | 'general';

export interface ParsedReportSection {
  id: string;
  title: string;
  kind: ReportSectionKind;
  content: string;
}

export interface ParsedReport {
  isStructured: boolean;
  sections: ParsedReportSection[];
}

const HEADING_REGEX = /^(?:#{1,3}\s+|\d+\.\s+\*{0,2})([^\n*]+?)\*{0,2}\s*:?\s*$/;

function classifyHeading(title: string): ReportSectionKind {
  const normalized = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('resumen')) return 'resumen';
  if (normalized.includes('indicador')) return 'indicadores';
  if (normalized.includes('venta') || normalized.includes('metraje vendido')) return 'ventas';
  if (normalized.includes('inventario') || normalized.includes('color')) return 'inventario';
  if (normalized.includes('diseno')) return 'disenos';
  if (normalized.includes('movimiento') || normalized.includes('rotacion')) return 'movimientos';
  if (normalized.includes('comparacion') || normalized.includes('s9') || normalized.includes('s10')) {
    return 'comparacion';
  }
  if (normalized.includes('alerta')) return 'alertas';
  if (normalized.includes('recomendacion')) return 'recomendaciones';
  if (normalized.includes('limitacion')) return 'limitaciones';
  return 'general';
}

/**
 * Detecta secciones en el texto devuelto por el Agente IA de Make sin alterar ni inventar contenido.
 * Si el texto no presenta encabezados reconocibles, devuelve el texto íntegro como bloque único.
 */
export function parseAgentReport(rawText: string): ParsedReport {
  const text = rawText.trim();
  if (!text) {
    return { isStructured: false, sections: [] };
  }

  const lines = text.split(/\r?\n/);
  const sections: ParsedReportSection[] = [];
  let currentTitle: string | null = null;
  let currentLines: string[] = [];

  function flushSection() {
    const body = currentLines.join('\n').trim();
    if (currentTitle) {
      sections.push({
        id: `sec-${sections.length + 1}`,
        title: currentTitle,
        kind: classifyHeading(currentTitle),
        content: body,
      });
    } else if (body) {
      sections.push({
        id: `sec-${sections.length + 1}`,
        title: 'Contenido del informe',
        kind: 'general',
        content: body,
      });
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    const match = HEADING_REGEX.exec(trimmed);
    if (match && match[1].length <= 90) {
      flushSection();
      currentTitle = match[1].trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }
  flushSection();

  const namedSections = sections.filter((s) => s.kind !== 'general' || sections.length > 1);
  if (namedSections.length < 2) {
    return {
      isStructured: false,
      sections: [
        {
          id: 'sec-full',
          title: 'Informe recibido',
          kind: 'general',
          content: text,
        },
      ],
    };
  }

  return {
    isStructured: true,
    sections: sections.filter((s) => s.content.length > 0 || s.title.length > 0),
  };
}
