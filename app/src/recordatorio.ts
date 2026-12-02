import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { hoy as fechaHoy, horaActual, sumarDias } from './calculos'
import { cierresEntre } from './datos'
import type { Cierre } from './db'

/*
 * Recordatorio diario del cierre (solo en la APK). Lo programa el mismo celular, sin internet.
 * Son dos avisos cada día:
 * - 15 minutos antes de la hora del cierre: "Faltan 15 minutos para el cierre".
 * - A la hora del cierre: "¿Ya hizo el cierre de hoy?".
 *
 * La hora del cierre:
 * - Automática (lo normal): la app la aprende de los últimos cierres de ese negocio (a qué hora los
 *   suele guardar). Mientras no haya 3 cierres hechos el mismo día, usa 7:00 p. m.
 * - O la que el dueño fije en "Mi cuenta".
 *
 * Se programan los próximos 14 días que todavía no tienen cierre ni "No abrió": al guardar el cierre
 * se vuelve a programar (y con eso la hora aprendida se actualiza) y los avisos de ese día ya no
 * salen. Si el dueño no abre la app en 14 días, los avisos se acaban.
 */

export interface AjusteRecordatorio {
  activo: boolean
  hora: 'auto' | string // "auto" o una hora fija, como "19:00"
}

export const RECORDATORIO_POR_DEFECTO: AjusteRecordatorio = { activo: true, hora: 'auto' }
export const HORA_POR_DEFECTO = '19:00' // mientras la app aprende la hora del negocio
export const MINUTOS_ANTES = 15
export const CIERRES_PARA_APRENDER = 3
export const DIAS_PROGRAMADOS = 14
const CIERRES_QUE_SE_MIRAN = 14 // los más recientes: si el negocio cambia de horario, la app se ajusta pronto
const CLAVE = 'cierre-de-caja.recordatorio'
const PRIMER_ID = 7000 // los avisos de la app van del 7000 al 7099
const ID_ANTES = PRIMER_ID + 50 // los de 15 minutos antes, del 7050 en adelante

const esHora = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)

// Lo que escogió el dueño en este celular (es un ajuste del celular, no del negocio)
export function leerAjuste(): AjusteRecordatorio {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    if (guardado && typeof guardado.activo === 'boolean' && (guardado.hora === 'auto' || esHora(guardado.hora))) {
      // Antes no había "Automático" y la hora por defecto era 7:00 p. m.: quien la tenía pasa a Automático
      if (guardado.v !== 2 && guardado.hora === HORA_POR_DEFECTO) return { activo: guardado.activo, hora: 'auto' }
      return { activo: guardado.activo, hora: guardado.hora }
    }
  } catch {
    // sin almacenamiento: se usa el ajuste por defecto
  }
  return { ...RECORDATORIO_POR_DEFECTO }
}

export function guardarAjuste(ajuste: AjusteRecordatorio): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...ajuste, v: 2 }))
  } catch {
    // sin almacenamiento: el ajuste dura mientras la app esté abierta
  }
}

// ---------- La hora del cierre ----------

const aMinutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return h! * 60 + m!
}
const aHora = (minutos: number) => `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`

/*
 * A qué hora suele hacer el cierre este negocio, según cuándo se guardaron sus últimos cierres.
 * Solo cuentan los cierres hechos el mismo día (no los de días pasados llenados después, ni los
 * cargados del cuaderno o de Excel, ni "No abrió"). Se toma la hora del medio (la mediana), así un
 * día que cerró muy tarde no cambia todo, y se redondea a 5 minutos. null si todavía no hay 3.
 */
export function horaHabitual(cierres: Pick<Cierre, 'fecha' | 'tipo' | 'no_abrio' | 'creado_en'>[]): string | null {
  const minutos = cierres
    .filter((c) => c.tipo === 'normal' && !c.no_abrio && c.creado_en && fechaHoy(new Date(c.creado_en)) === c.fecha)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .slice(0, CIERRES_QUE_SE_MIRAN)
    .map((c) => aMinutos(horaActual(new Date(c.creado_en!))))
    .sort((a, b) => a - b)
  if (minutos.length < CIERRES_PARA_APRENDER) return null
  const medio = Math.floor(minutos.length / 2)
  const mediana = minutos.length % 2 ? minutos[medio]! : (minutos[medio - 1]! + minutos[medio]!) / 2
  // El aviso de antes no puede quedar en el día anterior
  return aHora(Math.min(23 * 60 + 55, Math.max(MINUTOS_ANTES + 5, Math.round(mediana / 5) * 5)))
}

export interface HoraDelCierre {
  hora: string
  origen: 'fija' | 'aprendida' | 'por_defecto'
}

export async function horaDelCierre(ajuste: AjusteRecordatorio = leerAjuste()): Promise<HoraDelCierre> {
  if (ajuste.hora !== 'auto') return { hora: ajuste.hora, origen: 'fija' }
  const hoy = fechaHoy()
  const aprendida = horaHabitual(await cierresEntre(sumarDias(hoy, -60), hoy))
  return aprendida ? { hora: aprendida, origen: 'aprendida' } : { hora: HORA_POR_DEFECTO, origen: 'por_defecto' }
}

// "19:00" → "18:45"
export function horaAntes(hora: string, minutos = MINUTOS_ANTES): string {
  return aHora(Math.max(0, aMinutos(hora) - minutos))
}

// "19:05" → "7:05 p. m." (como se dice en Colombia)
export function textoHora(hora: string): string {
  const [h, m] = hora.split(':').map(Number)
  if (h === 12 && m === 0) return '12:00 m.'
  return `${h! % 12 || 12}:${String(m).padStart(2, '0')} ${h! < 12 ? 'a. m.' : 'p. m.'}`
}

/*
 * Días en que toca recordar: hoy (si la hora todavía no ha pasado) y los siguientes, sin los que
 * ya tienen cierre o "No abrió".
 */
export function diasARecordar(hoy: string, ahora: string, hora: string, conRegistro: Set<string>, dias = DIAS_PROGRAMADOS): string[] {
  const lista: string[] = []
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDias(hoy, i)
    if (i === 0 && ahora >= hora) continue
    if (!conRegistro.has(fecha)) lista.push(fecha)
  }
  return lista
}

// La hora del aviso en hora de Colombia (UTC-5, sin horario de verano), igual que el resto de la app
export function momentoDelAviso(fecha: string, hora: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const [h, m] = hora.split(':').map(Number)
  return new Date(Date.UTC(anio!, mes! - 1, dia!, h! + 5, m!))
}

// ---------- Programar los avisos ----------

/*
 * Ojo: el plugin se importa normal y nunca se devuelve desde una función async. Si una promesa
 * "resuelve" con el plugin, JavaScript le pregunta si tiene .then() y en Android eso falla con
 * '"LocalNotifications.then()" is not implemented' (así pasó la primera vez: no salía ningún aviso).
 */
export async function cancelarRecordatorios(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    const { notifications } = await LocalNotifications.getPending()
    const nuestros = notifications.filter((n) => n.id >= PRIMER_ID && n.id < PRIMER_ID + 100)
    if (nuestros.length) await LocalNotifications.cancel({ notifications: nuestros.map((n) => ({ id: n.id })) })
  } catch {
    // si el celular no deja manejar avisos, no hay nada que cancelar
  }
}

// Vuelve a programar los avisos (al abrir la app, al guardar un cierre y al cambiar el ajuste)
export async function programarRecordatorios(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await cancelarRecordatorios()
  const ajuste = leerAjuste()
  if (!ajuste.activo) return

  const { hora } = await horaDelCierre(ajuste)
  const antes = horaAntes(hora)
  const hoy = fechaHoy()
  const registrados = await cierresEntre(hoy, sumarDias(hoy, DIAS_PROGRAMADOS))
  const conRegistro = new Set(registrados.map((c) => c.fecha))
  const ahora = horaActual()
  const dias = diasARecordar(hoy, ahora, hora, conRegistro)
  // El de 15 minutos antes: hoy solo si todavía no ha llegado esa hora
  const diasAntes = diasARecordar(hoy, ahora, antes, conRegistro)
  if (!dias.length) return

  try {
    // Desde la versión 8.3 el plugin pide el permiso de avisos si hace falta (Android 13 o más nuevo)
    await LocalNotifications.schedule({
      notifications: [
        ...diasAntes.map((fecha, i) => ({
          id: ID_ANTES + i,
          title: `Faltan ${MINUTOS_ANTES} minutos para el cierre`,
          body: 'Vaya contando la plata de la caja.',
          schedule: { at: momentoDelAviso(fecha, antes), allowWhileIdle: true },
          extra: { dia: fecha },
          smallIcon: 'ic_stat_cierre',
          iconColor: '#32676D',
        })),
        ...dias.map((fecha, i) => ({
          id: PRIMER_ID + i,
          title: '¿Ya hizo el cierre de hoy?',
          body: 'Toque aquí para registrar lo que vendió hoy.',
          schedule: { at: momentoDelAviso(fecha, hora), allowWhileIdle: true },
          extra: { dia: fecha },
          smallIcon: 'ic_stat_cierre',
          iconColor: '#32676D',
        })),
      ],
    })
  } catch {
    // el dueño no dio permiso de avisos: la app sigue funcionando igual
  }
}
