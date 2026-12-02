import { beforeEach, describe, expect, it, vi } from 'vitest'

// En el navegador (no en la APK) y en un celular Android
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }))
vi.mock('@capgo/capacitor-native-biometric', () => ({ NativeBiometric: {}, BiometryType: {} }))
vi.mock('./instalar', () => ({ esIphone: false }))

const { activarDesbloqueo, desbloqueoDisponible, pedirHuella } = await import('./huella')
const { borrarPin, cambiarHuella, crearPin, credencialGuardada, usaHuella } = await import('./pin')

// localStorage sencillo en memoria
const memoria = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (c: string) => memoria.get(c) ?? null,
  setItem: (c: string, v: string) => void memoria.set(c, v),
  removeItem: (c: string) => void memoria.delete(c),
})

// Lector simulado: crea una llave y, al pedirla, dice si comprobó al dueño
const LLAVE = new Uint8Array([7, 7, 7, 7])
let comprobado = true
const crear = vi.fn(async () => ({ rawId: LLAVE.buffer }))
const obtener = vi.fn(async () => {
  const datos = new Uint8Array(37)
  datos[32] = comprobado ? 0x05 : 0x01 // 0x04: el celular comprobó al dueño
  return { response: { authenticatorData: datos.buffer } }
})
const conLector = { isUserVerifyingPlatformAuthenticatorAvailable: async () => true }
vi.stubGlobal('PublicKeyCredential', conLector)
vi.stubGlobal('window', { isSecureContext: true, PublicKeyCredential: conLector })
vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 14)', credentials: { create: crear, get: obtener } })

const ROSA = { id: 5, usuario: 'tienda.rosa', nombre: 'Rosa Martínez' }

describe('Huella o cara en el navegador (PWA)', () => {
  beforeEach(async () => {
    borrarPin()
    comprobado = true
    crear.mockClear()
    obtener.mockClear()
    await crearPin(ROSA.id, '4821')
  })

  it('se ofrece con el nombre que corresponde al celular', async () => {
    expect((await desbloqueoDisponible())?.nombre).toBe('su huella o su cara')
  })

  it('no se ofrece si el celular no tiene huella ni cara', async () => {
    conLector.isUserVerifyingPlatformAuthenticatorAvailable = async () => false
    expect(await desbloqueoDisponible()).toBeNull()
    conLector.isUserVerifyingPlatformAuthenticatorAvailable = async () => true
  })

  it('al activarla crea una llave del celular que exige comprobar al dueño', async () => {
    expect(await activarDesbloqueo(ROSA)).toBe(true)
    const opciones = (crear.mock.calls[0] as unknown as [CredentialCreationOptions])[0].publicKey!
    expect(opciones.authenticatorSelection).toMatchObject({ authenticatorAttachment: 'platform', userVerification: 'required' })
    expect(usaHuella()).toBe(true)
    expect(credencialGuardada()).toBe(btoa('\x07\x07\x07\x07'))
  })

  it('desbloquea con esa llave solo si el celular comprobó al dueño', async () => {
    await activarDesbloqueo(ROSA)
    expect(await pedirHuella()).toBe(true)
    const pedida = (obtener.mock.calls[0] as unknown as [CredentialRequestOptions])[0].publicKey!
    expect(new Uint8Array(pedida.allowCredentials![0]!.id as Uint8Array)).toEqual(LLAVE)
    expect(pedida.userVerification).toBe('required')

    comprobado = false
    expect(await pedirHuella()).toBe(false)
  })

  it('si la cancela o falla, queda el PIN', async () => {
    await activarDesbloqueo(ROSA)
    obtener.mockRejectedValueOnce(new Error('NotAllowedError'))
    expect(await pedirHuella()).toBe(false)

    crear.mockRejectedValueOnce(new Error('NotAllowedError'))
    cambiarHuella(false)
    expect(await activarDesbloqueo(ROSA)).toBe(false)
    expect(usaHuella()).toBe(false)
  })

  it('al apagarla se olvida la llave; al cambiar el PIN conservándola, sigue sirviendo', async () => {
    await activarDesbloqueo(ROSA)
    await crearPin(ROSA.id, '9024', true)
    expect(credencialGuardada()).toBeDefined()
    expect(await pedirHuella()).toBe(true)

    cambiarHuella(false)
    expect(credencialGuardada()).toBeUndefined()
    expect(await pedirHuella()).toBe(false)
  })
})
