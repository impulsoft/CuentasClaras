import { computed, ref } from 'vue'
import { Capacitor } from '@capacitor/core'

/*
 * Instalar la app desde el navegador (PWA), con un botón en la pantalla de entrar y en "Mi cuenta".
 * El botón sale siempre en el navegador mientras la app no esté instalada:
 * - Si el navegador avisó con "beforeinstallprompt" que se puede instalar (Chrome o Edge, en la
 *   versión publicada), el botón abre la ventana del sistema "¿Instalar Cierre de Caja?".
 * - Si no (iPhone, Firefox, Samsung Internet, o el aviso todavía no ha llegado), se muestran los
 *   pasos para instalarla desde el menú del navegador.
 * No sale en la APK ni cuando la app ya está abierta como app instalada.
 */

interface AvisoInstalar extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const aviso = ref<AvisoInstalar | null>(null)
const instalada = ref(false)
// La ventana con los pasos (se muestra desde App.vue)
export const verPasos = ref(false)

const agente = typeof navigator === 'undefined' ? '' : navigator.userAgent
// El iPad nuevo se presenta como Mac, pero con pantalla táctil
export const esIphone =
  /iphone|ipad|ipod/i.test(agente) || (/macintosh/i.test(agente) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)

// Celular o computador, para decir "en este celular" o "en este computador"
export const enCelular = esIphone || /android/i.test(agente) || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches)

// Se llama una vez al arrancar (main.ts): el aviso del navegador puede llegar antes de abrir cualquier pantalla
export function prepararInstalar() {
  if (Capacitor.isNativePlatform()) return
  const nav = navigator as Navigator & { standalone?: boolean }
  instalada.value = !!window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // en lugar de la barrita del navegador, se usa el botón propio
    aviso.value = e as AvisoInstalar
  })
  window.addEventListener('appinstalled', () => {
    instalada.value = true
    aviso.value = null
  })
}

export const sePuedeInstalar = computed(() => !Capacitor.isNativePlatform() && !instalada.value)

/*
 * Abre la ventana de instalar del navegador o, si no se puede, los pasos.
 * Devuelve 'instalada' si la persona aceptó (para darle un aviso de "listo").
 */
export async function instalar(): Promise<'instalada' | 'cancelada' | 'pasos'> {
  const e = aviso.value
  if (!e) {
    verPasos.value = true
    return 'pasos'
  }
  aviso.value = null // el navegador deja usar el aviso una sola vez
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') {
    instalada.value = true
    return 'instalada'
  }
  return 'cancelada'
}
