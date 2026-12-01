import { beforeEach, describe, expect, it } from 'vitest'
import { borrarPin, crearPin, intentosRestantes, pinFacil, pinValido, reiniciarIntentos, revisarPin, tienePin } from './pin'

// Las pruebas corren sin navegador: un localStorage sencillo en memoria
const memoria = new Map<string, string>()
globalThis.localStorage = {
  getItem: (clave: string) => memoria.get(clave) ?? null,
  setItem: (clave: string, valor: string) => void memoria.set(clave, valor),
  removeItem: (clave: string) => void memoria.delete(clave),
  clear: () => memoria.clear(),
  key: (i: number) => [...memoria.keys()][i] ?? null,
  get length() {
    return memoria.size
  },
} as Storage

describe('PIN del dueño', () => {
  beforeEach(() => borrarPin())

  it('solo acepta 4 números', () => {
    expect(pinValido('4821')).toBe(true)
    expect(pinValido('482')).toBe(false)
    expect(pinValido('48a1')).toBe(false)
  })

  it('reconoce los PIN fáciles de adivinar', () => {
    for (const facil of ['1234', '0000', '7777', '4321', '6789']) expect(pinFacil(facil)).toBe(true)
    for (const bueno of ['4821', '1357', '9024']) expect(pinFacil(bueno)).toBe(false)
  })

  it('se guarda cifrado y es de la cuenta que lo creó', async () => {
    await crearPin(7, '4821')
    expect(tienePin(7)).toBe(true)
    expect(tienePin(8)).toBe(false)
    expect(localStorage.getItem('cierre-de-caja.pin')).not.toContain('4821')
  })

  it('acepta el PIN correcto y cuenta los errores', async () => {
    await crearPin(7, '4821')
    expect(await revisarPin('1111')).toBe(4)
    expect(await revisarPin('2222')).toBe(3)
    expect(await revisarPin('4821')).toBe('bien')
    expect(intentosRestantes()).toBe(5) // al acertar, los errores vuelven a cero
  })

  it('tras 5 errores ya no acepta ni el PIN correcto', async () => {
    await crearPin(7, '4821')
    for (let i = 0; i < 5; i++) await revisarPin('0000')
    expect(intentosRestantes()).toBe(0)
    expect(await revisarPin('4821')).toBe(0)
    reiniciarIntentos() // después de confirmar con la contraseña
    expect(await revisarPin('4821')).toBe('bien')
  })
})
