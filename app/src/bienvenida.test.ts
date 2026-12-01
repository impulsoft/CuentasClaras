import { describe, expect, it } from 'vitest'
import { elegirDato, saludoPara } from './bienvenida'
import type { DatosCierre, DatosPago } from './calculos'

const cierre = (efectivo: number, base = 100_000, cambios: Partial<DatosCierre> = {}): DatosCierre => ({
  tipo: 'normal',
  no_abrio: false,
  base,
  efectivo,
  salida_caja: 0,
  total_historico: null,
  ...cambios,
})
const nequi = (valor: number): DatosPago => ({ medio: 'nequi', estado: 'confirmado', valor, anulado_en: null })

describe('saludo de la bienvenida', () => {
  it('cambia según la hora y usa solo el primer nombre', () => {
    expect(saludoPara('Rosa Elena Pérez', 8)).toBe('Buenos días, Rosa')
    expect(saludoPara('Rosa', 12)).toBe('Buenas tardes, Rosa')
    expect(saludoPara('  Rosa  ', 18)).toBe('Buenas tardes, Rosa')
    expect(saludoPara('Rosa', 19)).toBe('Buenas noches, Rosa')
  })

  it('sin nombre, solo el saludo', () => {
    expect(saludoPara('', 9)).toBe('Buenos días')
    expect(saludoPara(null, 21)).toBe('Buenas noches')
  })
})

describe('dato del día de la bienvenida', () => {
  it('primero avisa si le falta el cierre de ayer', () => {
    expect(elegirDato({ cierreAyer: undefined, pagosAyer: [], hayCierresAntes: true, paganHoy: 3 })).toEqual({
      tipo: 'falta_cierre',
      texto: 'Le falta el cierre de ayer',
      aviso: true,
    })
  })

  it('no le reclama el cierre de ayer si apenas empieza a usar la app', () => {
    expect(elegirDato({ cierreAyer: undefined, pagosAyer: [], hayCierresAntes: false, paganHoy: 0 })).toBeNull()
  })

  it('después, cuántos fiados le pagan hoy', () => {
    const ayer = cierre(330_000)
    expect(elegirDato({ cierreAyer: ayer, pagosAyer: [], hayCierresAntes: true, paganHoy: 1 })?.texto).toBe('Hoy le paga 1 fiado')
    expect(elegirDato({ cierreAyer: ayer, pagosAyer: [], hayCierresAntes: true, paganHoy: 2 })?.texto).toBe('Hoy le pagan 2 fiados')
  })

  it('si no, lo que vendió ayer (efectivo y Nequi)', () => {
    expect(elegirDato({ cierreAyer: cierre(330_000), pagosAyer: [nequi(43_000)], hayCierresAntes: true, paganHoy: 0 })).toEqual({
      tipo: 'vendio',
      texto: 'Ayer vendió $273.000',
      aviso: false,
    })
  })

  it('si ayer no abrió o no vendió nada, no muestra ningún dato', () => {
    expect(elegirDato({ cierreAyer: cierre(0, 0, { no_abrio: true }), pagosAyer: [], hayCierresAntes: true, paganHoy: 0 })).toBeNull()
    expect(elegirDato({ cierreAyer: cierre(100_000), pagosAyer: [], hayCierresAntes: true, paganHoy: 0 })).toBeNull()
  })
})
