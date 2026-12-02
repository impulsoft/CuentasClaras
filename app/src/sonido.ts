import { Capacitor, registerPlugin } from '@capacitor/core'

/*
 * Sonido de monedas al abrir la app (pantalla de bienvenida). Viene apagado y se prende en
 * "Mi cuenta". Es un ajuste de este celular, como el recordatorio del cierre.
 *
 * Es el sonido del video de la marca, acomodado a los tiempos de la animación de la app
 * (public/marca/bienvenida.mp3, 6 segundos, 77 KB; va dentro de la APK y la página lo guarda para
 * usarla sin internet): un zumbido mientras las letras se meten en las C, un golpe cuando se forma
 * la S, el "swoosh" de la flecha, un brillo y las monedas.
 * - En la APK no suena si el celular está en silencio o en vibración (lo pregunta "Timbre", una
 *   pieza nativa pequeña: android/.../TimbrePlugin.java).
 * - En el navegador, Chrome no deja sonar una página que acaba de abrir si la persona no ha
 *   tocado nada: ahí casi nunca suena al abrir, pero sí al probarlo desde "Mi cuenta".
 */
const CLAVE = 'cierre-de-caja.sonido'
const VOLUMEN = 0.3 // bajito: en la tienda puede haber clientes
const ARCHIVO = '/marca/bienvenida.mp3'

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

const crearContexto = (): AudioContext | null => {
  const Clase = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  return Clase ? new Clase() : null
}

// El archivo se trae una sola vez (después queda en memoria)
let archivo: Promise<ArrayBuffer | null> | null = null
function traerArchivo(): Promise<ArrayBuffer | null> {
  archivo ??= fetch(ARCHIVO)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null)
  return archivo
}

// En celulares viejos decodeAudioData solo funciona con funciones de respuesta, no como promesa
const decodificar = (ctx: AudioContext, datos: ArrayBuffer) =>
  new Promise<AudioBuffer>((bien, mal) => ctx.decodeAudioData(datos.slice(0), bien, mal))

/*
 * Suena el sonido de bienvenida cuadrado con la animación: "inicio" es el momento en que empezó
 * (performance.now()). Lo que se demore en cargar se salta, para que cada sonido caiga en su
 * momento. "desde" (en segundos) sirve para oír solo un pedazo (la prueba de "Mi cuenta").
 * Devuelve una función para callarlo (al saltar la bienvenida). Si no puede sonar, no hace nada.
 */
export async function sonarBienvenida(inicio: number, desde = 0): Promise<() => void> {
  const nada = () => {}
  const [puede, datos] = await Promise.all([puedeSonar(), traerArchivo()])
  if (!puede || !datos) return nada
  const ctx = crearContexto()
  if (!ctx) return nada
  try {
    if (ctx.state === 'suspended') await ctx.resume()
    if (ctx.state !== 'running') throw new Error('sin permiso para sonar')
    const sonido = await decodificar(ctx, datos)
    const ya = desde + (performance.now() - inicio) / 1000
    if (ya >= sonido.duration - 0.3) throw new Error('ya pasó')
    const fuente = ctx.createBufferSource()
    const volumen = ctx.createGain()
    fuente.buffer = sonido
    volumen.gain.value = VOLUMEN
    fuente.connect(volumen).connect(ctx.destination)
    fuente.start(ctx.currentTime, ya)
    fuente.onended = () => void ctx.close().catch(() => {})
    return () => {
      try {
        fuente.stop()
      } catch {
        // ya había terminado
      }
      ctx.close().catch(() => {})
    }
  } catch {
    // el navegador no dejó sonar, el celular no pudo leer el sonido o la animación ya terminó
    ctx.close().catch(() => {})
    return nada
  }
}
