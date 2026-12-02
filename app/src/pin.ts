/*
 * PIN de 4 números del dueño (obligatorio): protege la app si alguien toma el celular.
 * Se pide al volver a la app tras 5 minutos sin usarla (src/stores/bloqueo.ts).
 *
 * El PIN no se guarda tal cual: se guarda cifrado (PBKDF2 con sal, como una contraseña), solo
 * en este celular y para esta cuenta. Tras 5 errores ya no se acepta y hay que escribir la
 * contraseña de la cuenta (con internet). Al salir de la cuenta se borra.
 */
const CLAVE = 'cierre-de-caja.pin'
export const LARGO_PIN = 4
export const INTENTOS_PIN = 5
const VUELTAS = 120_000 // hace lento adivinarlo aunque alguien copie lo guardado

export interface PinGuardado {
  usuarioId: number
  sal: string
  cifrado: string
  fallidos: number
  huella: boolean // desbloquear también con la huella o la cara (src/huella.ts)
  credencial?: string // en el navegador: la llave que el celular creó para desbloquear (no es la huella)
}

function leer(): PinGuardado | null {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as PinGuardado | null
    return guardado && typeof guardado.cifrado === 'string' ? guardado : null
  } catch {
    return null
  }
}

function escribir(valor: PinGuardado | null): void {
  try {
    if (valor) localStorage.setItem(CLAVE, JSON.stringify(valor))
    else localStorage.removeItem(CLAVE)
  } catch {
    // sin almacenamiento: el PIN dura mientras la app esté abierta (no debería pasar en la APK)
  }
}

const aTexto = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const aBytes = (texto: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))

async function cifrar(pin: string, sal: Uint8Array<ArrayBuffer>): Promise<string> {
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: VUELTAS }, llave, 256)
  return aTexto(new Uint8Array(bits))
}

// Comparación que tarda lo mismo acierte o no
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diferencia = 0
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diferencia === 0
}

export const pinValido = (pin: string) => new RegExp(`^\\d{${LARGO_PIN}}$`).test(pin)

// PIN muy fácil de adivinar: 1234, 0000, 1111, 4321...
export function pinFacil(pin: string): boolean {
  const d = pin.split('').map(Number)
  const todosIguales = d.every((x) => x === d[0])
  const seguido = d.every((x, i) => i === 0 || x === d[i - 1]! + 1) || d.every((x, i) => i === 0 || x === d[i - 1]! - 1)
  return todosIguales || seguido
}

export function tienePin(usuarioId: number): boolean {
  return leer()?.usuarioId === usuarioId
}

export async function crearPin(usuarioId: number, pin: string, huella = false): Promise<void> {
  const sal = crypto.getRandomValues(new Uint8Array(16))
  // Al cambiar el PIN conservando la huella, la llave del navegador sigue sirviendo
  const credencial = huella ? leer()?.credencial : undefined
  escribir({ usuarioId, sal: aTexto(sal), cifrado: await cifrar(pin, sal), fallidos: 0, huella, credencial })
}

/*
 * Revisa el PIN. Devuelve cuántos intentos quedan (o 'bien').
 * Los errores se guardan: cerrar y abrir la app no da más intentos.
 */
export async function revisarPin(pin: string): Promise<'bien' | number> {
  const guardado = leer()
  if (!guardado || guardado.fallidos >= INTENTOS_PIN) return 0
  const bien = iguales(await cifrar(pin, aBytes(guardado.sal)), guardado.cifrado)
  escribir({ ...guardado, fallidos: bien ? 0 : guardado.fallidos + 1 })
  return bien ? 'bien' : INTENTOS_PIN - guardado.fallidos - 1
}

export function intentosRestantes(): number {
  const guardado = leer()
  return guardado ? Math.max(0, INTENTOS_PIN - guardado.fallidos) : 0
}

export function usaHuella(): boolean {
  return leer()?.huella === true
}

export function cambiarHuella(activa: boolean, credencial?: string): void {
  const guardado = leer()
  if (guardado) escribir({ ...guardado, huella: activa, credencial: activa ? (credencial ?? guardado.credencial) : undefined })
}

export function credencialGuardada(): string | undefined {
  return leer()?.credencial
}

// Al desbloquear con la huella o con la contraseña, los errores del PIN vuelven a cero
export function reiniciarIntentos(): void {
  const guardado = leer()
  if (guardado) escribir({ ...guardado, fallidos: 0 })
}

export function borrarPin(): void {
  escribir(null)
}
