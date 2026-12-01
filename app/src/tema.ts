import { ref } from 'vue'

/*
 * Modo claro u oscuro. Se escoge en "Mi cuenta" (es un ajuste de este dispositivo):
 * - Automático (lo normal): igual que el celular o el computador; si este cambia, la app también.
 * - Claro u Oscuro: fijo.
 * Pone data-tema="claro" u "oscuro" en <html>; los colores de cada modo están en style.css.
 * Se aplica en main.ts antes de mostrar la app, para que no se vea un destello blanco.
 * (En Android 7 el WebView no sabe si el celular está en oscuro: ahí "Automático" queda claro.)
 */
export type Tema = 'auto' | 'claro' | 'oscuro'

const CLAVE = 'cierre-de-caja.tema'
const consulta = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null

function leer(): Tema {
  try {
    const guardado = localStorage.getItem(CLAVE)
    return guardado === 'claro' || guardado === 'oscuro' ? guardado : 'auto'
  } catch {
    return 'auto'
  }
}

// Lo que escogió la persona (para "Mi cuenta")
export const temaEscogido = ref<Tema>(leer())
// Cómo se está viendo ahora (para el botón rápido de la barra de arriba)
export const oscuroActivo = ref(false)

export function esOscuro(tema: Tema = temaEscogido.value): boolean {
  return tema === 'oscuro' || (tema === 'auto' && !!consulta?.matches)
}

export function aplicarTema(): void {
  if (typeof document === 'undefined') return
  const oscuro = esOscuro()
  oscuroActivo.value = oscuro
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro'
  // Color de la barra del navegador y del celular: el de la barra de arriba de la app
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#152022' : '#ffffff')
}

export function escogerTema(tema: Tema): void {
  temaEscogido.value = tema
  try {
    if (tema === 'auto') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, tema)
  } catch {
    // sin almacenamiento: dura mientras la app esté abierta
  }
  aplicarTema()
}

// Botón rápido de la barra de arriba: pasa al modo contrario y lo deja fijo (como en "Mi cuenta")
export function alternarTema(): void {
  escogerTema(oscuroActivo.value ? 'claro' : 'oscuro')
}

// En "Automático", si el celular o el computador cambian a oscuro (o a claro), la app también
export function seguirAlSistema(): void {
  const alCambiar = () => temaEscogido.value === 'auto' && aplicarTema()
  if (consulta?.addEventListener) consulta.addEventListener('change', alCambiar)
  else consulta?.addListener?.(alCambiar) // WebViews viejos
}
