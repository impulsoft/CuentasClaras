import { Capacitor } from '@capacitor/core'
import { BiometryType, NativeBiometric } from '@capgo/capacitor-native-biometric'
import { esIphone } from './instalar'
import { cambiarHuella, credencialGuardada } from './pin'

/*
 * Desbloquear la app con la huella o la cara, en vez de escribir el PIN. Es opcional: el PIN
 * siempre sirve. La huella o la cara nunca salen del celular: el celular solo le dice a la app
 * si fue el dueño o no.
 * - En la APK: con el lector de huella o el reconocimiento de cara de Android.
 * - En el navegador (PWA): con el desbloqueo del celular o computador: huella o cara en Android,
 *   Face ID o Touch ID en iPhone, Touch ID en Mac y Windows Hello en Windows. Para eso el
 *   celular crea una "llave" solo para esta app (la misma tecnología con la que se entra sin
 *   contraseña a Google); aquí se guarda cuál es, para pedirla al desbloquear.
 */

export interface MetodoDesbloqueo {
  nombre: string // "su huella", "Face ID"... (para las frases: "¿Usar también su huella?")
  mio: string // para el botón: "Sí, usar mi huella"
  cara: boolean // para mostrar el ícono de la cara en lugar del de la huella
}

const HUELLA: MetodoDesbloqueo = { nombre: 'su huella', mio: 'mi huella', cara: false }
const CARA: MetodoDesbloqueo = { nombre: 'su cara', mio: 'mi cara', cara: true }
const HUELLA_O_CARA: MetodoDesbloqueo = { nombre: 'su huella o su cara', mio: 'mi huella o mi cara', cara: false }

const enApk = () => Capacitor.isNativePlatform()

// ---------- Qué hay en este celular ----------

// Cómo puede desbloquear en este celular (null: no tiene huella ni cara, o el navegador no lo permite)
export async function desbloqueoDisponible(): Promise<MetodoDesbloqueo | null> {
  if (enApk()) {
    try {
      const r = await NativeBiometric.isAvailable({ useFallback: false })
      if (!r.isAvailable) return null
      if (r.biometryType === BiometryType.FACE_AUTHENTICATION || r.biometryType === BiometryType.FACE_ID) return CARA
      if (r.biometryType === BiometryType.FINGERPRINT || r.biometryType === BiometryType.TOUCH_ID) return HUELLA
      return HUELLA_O_CARA
    } catch {
      return null
    }
  }
  if (!(await navegadorLoPermite())) return null
  return metodoDelNavegador()
}

async function navegadorLoPermite(): Promise<boolean> {
  try {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      !!window.PublicKeyCredential &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    )
  } catch {
    return false
  }
}

function metodoDelNavegador(): MetodoDesbloqueo {
  const agente = navigator.userAgent
  if (esIphone) return { nombre: 'Face ID o Touch ID', mio: 'Face ID o Touch ID', cara: true }
  if (/android/i.test(agente)) return HUELLA_O_CARA
  if (/macintosh/i.test(agente)) return { nombre: 'Touch ID', mio: 'Touch ID', cara: false }
  if (/windows/i.test(agente)) return { nombre: 'Windows Hello', mio: 'Windows Hello', cara: true }
  return HUELLA_O_CARA
}

// ---------- Activar y pedir ----------

/*
 * Prende el desbloqueo: primero comprueba que el celular sí reconoce al dueño.
 * En el navegador, además, crea la llave de esta app. true si quedó activo.
 */
export async function activarDesbloqueo(usuario: { id: number; usuario: string; nombre: string }): Promise<boolean> {
  if (enApk()) {
    if (!(await pedirEnApk())) return false
    cambiarHuella(true)
    return true
  }
  const credencial = await crearLlave(usuario)
  if (!credencial) return false
  cambiarHuella(true, credencial)
  return true
}

// Muestra la ventana del celular para poner el dedo o mirar la pantalla. true si reconoció al dueño
export async function pedirHuella(): Promise<boolean> {
  if (enApk()) return pedirEnApk()
  const credencial = credencialGuardada()
  return credencial ? usarLlave(credencial) : false
}

async function pedirEnApk(): Promise<boolean> {
  const metodo = (await desbloqueoDisponible()) ?? HUELLA
  try {
    await NativeBiometric.verifyIdentity({
      title: 'Desbloquear Cuentas Claras',
      subtitle: metodo === CARA ? 'Mire la pantalla del celular' : metodo === HUELLA ? 'Ponga su dedo en el lector de huella' : 'Use su huella o su cara',
      negativeButtonText: 'Usar el PIN',
      maxAttempts: 3, // un dedo mojado no cierra la ventana al primer intento
    })
    return true
  } catch {
    return false // la canceló o no la reconoció: queda el PIN
  }
}

// ---------- Navegador: la llave de esta app ----------

const aTexto = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const aBytes = (texto: string) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0))
const alAzar = (n: number) => crypto.getRandomValues(new Uint8Array(n))

async function crearLlave(usuario: { id: number; usuario: string; nombre: string }): Promise<string | null> {
  try {
    const credencial = (await navigator.credentials.create({
      publicKey: {
        challenge: alAzar(32),
        rp: { name: 'Cuentas Claras' },
        // Un número al azar (no el de la cuenta): así la llave no dice nada de la persona
        user: { id: alAzar(16), name: usuario.usuario, displayName: usuario.nombre || usuario.usuario },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        attestation: 'none',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    return credencial ? aTexto(credencial.rawId) : null
  } catch {
    return null // la canceló o el celular no reconoció al dueño
  }
}

async function usarLlave(credencial: string): Promise<boolean> {
  try {
    const respuesta = (await navigator.credentials.get({
      publicKey: {
        challenge: alAzar(32),
        allowCredentials: [{ type: 'public-key', id: aBytes(credencial), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null
    if (!respuesta) return false
    // El celular marca si de verdad comprobó al dueño (huella, cara o su clave del celular)
    const datos = new Uint8Array((respuesta.response as AuthenticatorAssertionResponse).authenticatorData)
    return (datos[32]! & 0x04) !== 0
  } catch {
    return false // la canceló, no lo reconoció o la llave ya no existe: queda el PIN
  }
}
