/*
 * Cuándo fue la última vez que se usó la app en este dispositivo (un toque, una tecla).
 * Sirve para dos cosas de seguridad:
 * - Admin: tras 30 minutos sin usar el panel, la sesión se cierra (también la cierra el servidor).
 * - Dueño: al abrir la app y al volver tras 5 minutos sin usarla, entra con su PIN o huella
 *   (src/stores/bloqueo.ts).
 * Se guarda en el dispositivo para que cuente también con la app cerrada.
 */
const CLAVE = 'cierre-de-caja.actividad'

export const MINUTOS_ADMIN = 30
export const MINUTOS_PIN = 5

let ultima = leer()
let guardadaEn = 0

function leer(): number {
  try {
    const valor = Number(localStorage.getItem(CLAVE))
    return Number.isFinite(valor) && valor > 0 ? valor : Date.now()
  } catch {
    return Date.now()
  }
}

// Se llama con cada toque o tecla. Se guarda como mucho cada 10 segundos (no hace falta más),
// salvo que se pida guardar ya (al entrar o al desbloquear)
export function marcarActividad(ahora = Date.now(), ya = false): void {
  ultima = ahora
  if (!ya && ahora - guardadaEn < 10_000) return
  guardadaEn = ahora
  try {
    localStorage.setItem(CLAVE, String(ahora))
  } catch {
    // sin almacenamiento: cuenta mientras la app esté abierta
  }
}

// Al volver a la app (o al abrirla) se lee lo guardado, por si se usó en otra pestaña
export function minutosSinUso(ahora = Date.now()): number {
  ultima = Math.max(ultima, leer())
  return (ahora - ultima) / 60_000
}
