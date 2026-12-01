import { Capacitor, registerPlugin } from '@capacitor/core'

/*
 * Sonido de monedas al abrir la app (pantalla de bienvenida). Viene apagado y se prende en
 * "Mi cuenta". Es un ajuste de este celular, como el recordatorio del cierre.
 *
 * El sonido no es un archivo: se arma en el momento con el sintetizador del navegador (Web Audio),
 * así no pesa, funciona sin internet y no depende de sonidos de terceros.
 * - En la APK no suena si el celular está en silencio o en vibración (lo pregunta "Timbre", una
 *   pieza nativa pequeña: android/.../TimbrePlugin.java).
 * - En el navegador, Chrome no deja sonar una página que acaba de abrir si la persona no ha
 *   tocado nada: ahí casi nunca suena al abrir, pero sí al probarlo desde "Mi cuenta".
 */
const CLAVE = 'cierre-de-caja.sonido'
const VOLUMEN = 0.16 // bajito: en la tienda puede haber clientes

export function sonidoActivo(): boolean {
  try {
    return localStorage.getItem(CLAVE) === '1'
  } catch {
    return false
  }
}

export function guardarSonido(activo: boolean): void {
  try {
    localStorage.setItem(CLAVE, activo ? '1' : '0')
  } catch {
    // sin almacenamiento: el ajuste dura mientras la app esté abierta
  }
}

const Timbre = registerPlugin<{ modo(): Promise<{ normal: boolean }> }>('Timbre')

// ¿Puede sonar? En la APK, solo con el timbre normal (no en silencio ni en vibración)
async function puedeSonar(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true
  try {
    return (await Timbre.modo()).normal
  } catch {
    return false // si no se puede saber, mejor no sonar
  }
}

type Contexto = AudioContext
const crearContexto = (): Contexto | null => {
  const Clase = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  return Clase ? new Clase() : null
}

// Un "tin" metálico: dos tonos agudos que se apagan rápido, como una moneda que cae en la caja
function moneda(ctx: Contexto, salida: AudioNode, cuando: number, tono = 1) {
  for (const [frecuencia, fuerza, dura] of [
    [2093 * tono, 1, 0.32],
    [3136 * tono, 0.55, 0.22],
    [4186 * tono, 0.25, 0.12],
  ] as const) {
    const osc = ctx.createOscillator()
    const volumen = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(frecuencia, cuando)
    volumen.gain.setValueAtTime(0.0001, cuando)
    volumen.gain.exponentialRampToValueAtTime(fuerza, cuando + 0.005)
    volumen.gain.exponentialRampToValueAtTime(0.0001, cuando + dura)
    osc.connect(volumen).connect(salida)
    osc.start(cuando)
    osc.stop(cuando + dura + 0.02)
  }
}

// "Tilín" final cuando sale el chulo: dos notas que suben (la caja cuadró)
function campanita(ctx: Contexto, salida: AudioNode, cuando: number) {
  for (const [frecuencia, retraso] of [
    [1318.5, 0],
    [1760, 0.09],
  ] as const) {
    const osc = ctx.createOscillator()
    const volumen = ctx.createGain()
    const inicio = cuando + retraso
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(frecuencia, inicio)
    volumen.gain.setValueAtTime(0.0001, inicio)
    volumen.gain.exponentialRampToValueAtTime(0.9, inicio + 0.01)
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.5)
    osc.connect(volumen).connect(salida)
    osc.start(inicio)
    osc.stop(inicio + 0.55)
  }
}

/*
 * Suena las monedas en los momentos indicados (en milisegundos desde ahora) y, si se pide, la
 * campanita al final. Devuelve una función para callarlo (al saltar la bienvenida).
 * Si no puede sonar, no hace nada.
 */
export async function sonarMonedas(monedas: number[], campanitaEn: number | null): Promise<() => void> {
  const callar = () => {}
  if (!(await puedeSonar())) return callar
  const ctx = crearContexto()
  if (!ctx) return callar
  try {
    if (ctx.state === 'suspended') await ctx.resume()
  } catch {
    // el navegador no dejó: queda en silencio
  }
  if (ctx.state !== 'running') {
    ctx.close().catch(() => {})
    return callar
  }
  const salida = ctx.createGain()
  salida.gain.value = VOLUMEN
  salida.connect(ctx.destination)
  const ahora = ctx.currentTime + 0.02
  monedas.forEach((ms, i) => moneda(ctx, salida, ahora + ms / 1000, 1 + i * 0.06))
  if (campanitaEn !== null) campanita(ctx, salida, ahora + campanitaEn / 1000)
  const fin = Math.max(...monedas, campanitaEn ?? 0) + 800
  const cerrar = setTimeout(() => ctx.close().catch(() => {}), fin)
  return () => {
    clearTimeout(cerrar)
    ctx.close().catch(() => {})
  }
}
