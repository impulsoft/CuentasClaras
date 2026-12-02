import { describe, expect, it } from 'vitest'
import { diasARecordar, horaAntes, horaHabitual, momentoDelAviso, textoHora } from './recordatorio'

describe('recordatorio diario del cierre', () => {
  const HOY = '2026-11-23'

  it('programa hoy y los días siguientes que no tienen cierre', () => {
    const dias = diasARecordar(HOY, '10:15', '19:00', new Set(['2026-11-24', '2026-11-26']), 5)
    expect(dias).toEqual(['2026-11-23', '2026-11-25', '2026-11-27'])
  })

  it('si ya pasó la hora de hoy, empieza mañana', () => {
    expect(diasARecordar(HOY, '19:00', '19:00', new Set(), 3)).toEqual(['2026-11-24', '2026-11-25'])
    expect(diasARecordar(HOY, '21:30', '19:00', new Set(), 3)).toEqual(['2026-11-24', '2026-11-25'])
  })

  it('si hoy ya tiene cierre (o "No abrió"), hoy no se recuerda', () => {
    expect(diasARecordar(HOY, '10:00', '19:00', new Set([HOY]), 2)).toEqual(['2026-11-24'])
  })

  it('cambia bien de mes y de año', () => {
    expect(diasARecordar('2026-12-30', '08:00', '19:00', new Set(), 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
  })

  it('el aviso sale a esa hora en Colombia, sin importar la zona del celular', () => {
    expect(momentoDelAviso('2026-11-23', '19:00').toISOString()).toBe('2026-11-24T00:00:00.000Z')
    expect(momentoDelAviso('2026-11-23', '16:30').toISOString()).toBe('2026-11-23T21:30:00.000Z')
  })

  it('el primer aviso sale 15 minutos antes de la hora del cierre', () => {
    expect(horaAntes('19:00')).toBe('18:45')
    expect(horaAntes('16:00')).toBe('15:45')
    expect(horaAntes('19:30')).toBe('19:15')
    expect(momentoDelAviso('2026-11-23', horaAntes('19:00')).toISOString()).toBe('2026-11-23T23:45:00.000Z')
  })

  it('entre el primer aviso y la hora del cierre, hoy solo queda el de la hora', () => {
    expect(diasARecordar(HOY, '18:50', horaAntes('19:00'), new Set(), 2)).toEqual(['2026-11-24'])
    expect(diasARecordar(HOY, '18:50', '19:00', new Set(), 2)).toEqual([HOY, '2026-11-24'])
  })
})

// Un cierre guardado ese día a esa hora de Colombia (UTC-5)
const hecho = (fecha: string, hora: string, extra: Partial<{ tipo: 'normal' | 'historico'; no_abrio: boolean }> = {}) => ({
  fecha,
  tipo: 'normal' as const,
  no_abrio: false,
  ...extra,
  creado_en: momentoDelAviso(fecha, hora).toISOString(),
})

describe('La hora del cierre que aprende la app', () => {
  it('con menos de 3 cierres todavía no sabe', () => {
    expect(horaHabitual([hecho('2026-11-20', '20:40'), hecho('2026-11-21', '20:35')])).toBeNull()
  })

  it('toma la hora del medio de los últimos cierres, redondeada a 5 minutos', () => {
    const cierres = [hecho('2026-11-20', '20:41'), hecho('2026-11-21', '20:33'), hecho('2026-11-22', '23:50'), hecho('2026-11-23', '20:12')]
    // 20:12, 20:33, 20:41, 23:50 → entre 20:33 y 20:41 → 20:37 → 20:35. El día que cerró tarde no la cambia
    expect(horaHabitual(cierres)).toBe('20:35')
    expect(horaAntes(horaHabitual(cierres)!)).toBe('20:20')
  })

  it('no cuenta los días llenados después, los del cuaderno o Excel, ni "No abrió"', () => {
    const cierres = [
      hecho('2026-11-20', '18:00'),
      hecho('2026-11-21', '18:10'),
      hecho('2026-11-22', '18:05'),
      { ...hecho('2026-11-19', '09:00'), creado_en: momentoDelAviso('2026-11-23', '09:00').toISOString() }, // llenado 4 días después
      hecho('2026-11-23', '07:00', { tipo: 'historico' }),
      hecho('2026-11-24', '06:00', { no_abrio: true }),
      { fecha: '2026-11-25', tipo: 'normal' as const, no_abrio: false, creado_en: null }, // de antes de esta versión
    ]
    expect(horaHabitual(cierres)).toBe('18:05')
  })

  it('mira solo los 14 cierres más recientes: si el negocio cambia de horario, se ajusta', () => {
    const viejos = Array.from({ length: 14 }, (_, i) => hecho(`2026-10-${String(i + 1).padStart(2, '0')}`, '18:00'))
    const nuevos = Array.from({ length: 14 }, (_, i) => hecho(`2026-11-${String(i + 1).padStart(2, '0')}`, '21:00'))
    expect(horaHabitual([...viejos, ...nuevos])).toBe('21:00')
  })

  it('dice la hora como en Colombia', () => {
    expect(textoHora('19:05')).toBe('7:05 p. m.')
    expect(textoHora('12:00')).toBe('12:00 m.')
    expect(textoHora('12:30')).toBe('12:30 p. m.')
    expect(textoHora('09:15')).toBe('9:15 a. m.')
  })
})
