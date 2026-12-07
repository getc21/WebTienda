import { describe, expect, it } from 'vitest';
import {
  isValidIsoDate,
  parseValidMetraje,
  validateInformeMessage,
  validateInventarioValues,
  validateMovimientoValues,
} from './contracts.js';

describe('Validaciones compartidas de contratos', () => {
  it('valida metrajes numéricos y rechaza texto arbitrario o negativos', () => {
    expect(parseValidMetraje('100')).toBe('100');
    expect(parseValidMetraje(' 12,5 ')).toBe('12.5');
    expect(parseValidMetraje('0')).toBe('0');
    expect(parseValidMetraje('abc')).toBeNull();
    expect(parseValidMetraje('10m')).toBeNull();
    expect(parseValidMetraje('-5')).toBeNull();
    expect(parseValidMetraje('')).toBeNull();
  });

  it('valida fechas ISO reales y rechaza fechas imposibles', () => {
    expect(isValidIsoDate('2026-12-07')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('07/12/2026')).toBe(false);
  });

  it('valida todos los campos obligatorios de Inventario_color sin asumir igualdad de metros', () => {
    const valid = validateInventarioValues({
      ID_Surtido: ' SUR-01 ',
      Codigo_Diseno: 'DIS-10',
      Codigo_Color: 'COL-02',
      Nombre_Color: 'Marfil',
      Metros_Iniciales: '100',
      Metros_Actuales: '85.5',
      Metros_Vendidos: '14.5',
    });

    expect(valid.ok).toBe(true);
    expect(valid.data).toEqual({
      ID_Surtido: 'SUR-01',
      Codigo_Diseno: 'DIS-10',
      Codigo_Color: 'COL-02',
      Nombre_Color: 'Marfil',
      Metros_Iniciales: '100',
      Metros_Actuales: '85.5',
      Metros_Vendidos: '14.5',
    });

    const invalid = validateInventarioValues({
      ID_Surtido: '',
      Codigo_Diseno: 'DIS-10',
      Codigo_Color: 'COL-02',
      Nombre_Color: 'Marfil',
      Metros_Iniciales: 'cien',
      Metros_Actuales: '85',
      Metros_Vendidos: '0',
    });

    expect(invalid.ok).toBe(false);
    expect(invalid.fieldErrors.ID_Surtido).toBeDefined();
    expect(invalid.fieldErrors.Metros_Iniciales).toBeDefined();
  });

  it('valida todos los campos de Movimientos y restringe Tipo_Movimiento a Venta', () => {
    const valid = validateMovimientoValues({
      ID_Movimiento: 'MOV-10',
      Fecha: '2026-12-07',
      ID_Surtido: 'SUR-01',
      Codigo_Diseno: 'DIS-10',
      Codigo_Color: 'COL-02',
      Tipo_Movimiento: 'Venta',
      Metraje_Vendido: '5',
      Motivo_Cliente: 'Cliente mostrador',
    });

    expect(valid.ok).toBe(true);
    expect(valid.data?.Tipo_Movimiento).toBe('Venta');

    const invalid = validateMovimientoValues({
      ID_Movimiento: 'MOV-10',
      Fecha: '2026-02-30',
      ID_Surtido: 'SUR-01',
      Codigo_Diseno: 'DIS-10',
      Codigo_Color: 'COL-02',
      Tipo_Movimiento: 'AJUSTE',
      Metraje_Vendido: 'texto',
      Motivo_Cliente: '',
    });

    expect(invalid.ok).toBe(false);
    expect(invalid.fieldErrors.Fecha).toBeDefined();
    expect(invalid.fieldErrors.Tipo_Movimiento).toBeDefined();
    expect(invalid.fieldErrors.Metraje_Vendido).toBeDefined();
    expect(invalid.fieldErrors.Motivo_Cliente).toBeDefined();
  });

  it('valida el mensaje de informe', () => {
    expect(validateInformeMessage('Genera el informe').ok).toBe(true);
    expect(validateInformeMessage('   ').ok).toBe(false);
  });
});
