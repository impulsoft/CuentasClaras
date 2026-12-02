import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { hoy, pesos, sumarDias, totalesDelDia, type DatosCierre, type DatosPago } from './calculos'
import { pagaHoy } from './deudas'

/*
 * ¿Se muestra la pantalla de bienvenida animada (components/Bienvenida.vue)?
 * - En la APK: cada vez que se abre la app (sigue a la pantalla de arranque verde de Android).
 * - En el navegador o la app instalada desde el navegador: una vez por sesión, para no
 *   repetirla al recargar la página ni al volver de otra pestaña.
 * Si el navegador no deja guardar (modo privado), se muestra igual.
 */
const CLAVE = 'cierre-de-caja.bienvenida'

// Si la bienvenida está en pantalla (la huella o Face ID espera a que termine para pedirse)
export const bienvenidaEnPantalla = ref(false)

export function tocaBienvenida(): boolean {
  if (typeof window === 'undefined') return false
  if (Capacitor.isNativePlatform()) return true
  try {
    if (sessionStorage.getItem(CLAVE)) return false
    sessionStorage.setItem(CLAVE, '1')
  } catch {
    // sin sessionStorage: se muestra
  }
  return true
}

// "Buenos días, Rosa" según la hora; solo el primer nombre
export function saludoPara(nombre: string | null | undefined, hora: number): string {
  const parte = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const primero = (nombre ?? '').trim().split(/\s+/)[0]
  return primero ? `${parte}, ${primero}` : parte
}

/*
 * Un solo dato útil para el dueño, con lo que hay guardado en el celular (sirve sin internet).
 * En orden de importancia:
 * 1. Le falta el cierre de ayer (solo si ya venía haciendo cierres): para que no se le olvide.
 * 2. Hoy le pagan N fiados: para estar pendiente de cobrar.
 * 3. Ayer vendió $X.
 */
export interface DatoDelDia {
  tipo: 'falta_cierre' | 'pagan_hoy' | 'vendio'
  texto: string
  aviso: boolean // en ámbar: algo que le falta hacer
}

export function elegirDato(datos: {
  cierreAyer: DatosCierre | undefined
  pagosAyer: DatosPago[]
  hayCierresAntes: boolean // algún cierre antes de ayer: si apenas empieza, no se le reclama nada
  paganHoy: number
}): DatoDelDia | null {
  const { cierreAyer, pagosAyer, hayCierresAntes, paganHoy } = datos
  if (!cierreAyer && hayCierresAntes) return { tipo: 'falta_cierre', texto: 'Le falta el cierre de ayer', aviso: true }
  if (paganHoy > 0) return { tipo: 'pagan_hoy', texto: paganHoy === 1 ? 'Hoy le paga 1 fiado' : `Hoy le pagan ${paganHoy} fiados`, aviso: false }
  if (cierreAyer && !cierreAyer.no_abrio) {
    const total = totalesDelDia(cierreAyer, pagosAyer).total
    if (total > 0) return { tipo: 'vendio', texto: `Ayer vendió ${pesos(total)}`, aviso: false }
  }
  return null
}

// Lee la base del celular y escoge el dato. Si algo falla, no se muestra nada (es solo un adorno).
export async function datoDelDia(fecha = hoy()): Promise<DatoDelDia | null> {
  try {
    const { db } = await import('./db')
    const { resumenDeTodos } = await import('./datosDeudores')
    const ayer = sumarDias(fecha, -1)
    const [cierreAyer, pagosAyer, anterior, deudores] = await Promise.all([
      db.cierres.where('fecha').equals(ayer).first(),
      db.pagos.where('fecha').equals(ayer).toArray(),
      db.cierres.where('fecha').below(ayer).first(),
      resumenDeTodos(fecha),
    ])
    return elegirDato({
      cierreAyer,
      pagosAyer: pagosAyer as DatosPago[],
      hayCierresAntes: !!anterior,
      paganHoy: deudores.filter((d) => pagaHoy(d, fecha)).length,
    })
  } catch {
    return null
  }
}
