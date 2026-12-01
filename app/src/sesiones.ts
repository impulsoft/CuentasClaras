import { Capacitor } from '@capacitor/core'
import { pedir } from './api'

// Una sesión abierta (un dispositivo donde está abierta la cuenta), para "Mi cuenta" y Usuarios
export interface SesionAbierta {
  id: number
  dispositivo: string // "App en celular Android", "Chrome en Windows"...
  ultimo_uso: string | null
  abierta_el: string | null
  esta: boolean // es la sesión de este dispositivo
}

// Nombre con que se guarda la sesión al entrar, para reconocerla en la lista
export function nombreDispositivo(agente = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  if (Capacitor.getPlatform() === 'android') return 'App en celular Android'
  const navegador = /Edg\//.test(agente)
    ? 'Edge'
    : /SamsungBrowser\//.test(agente)
      ? 'Samsung Internet'
      : /Firefox\//.test(agente)
        ? 'Firefox'
        : /Chrome\//.test(agente)
          ? 'Chrome'
          : /Safari\//.test(agente)
            ? 'Safari'
            : 'Navegador'
  const equipo = /Android/.test(agente)
    ? 'celular Android'
    : /iPhone|iPad/.test(agente)
      ? 'iPhone'
      : /Windows/.test(agente)
        ? 'Windows'
        : /Mac OS/.test(agente)
          ? 'Mac'
          : /Linux/.test(agente)
            ? 'Linux'
            : ''
  return equipo ? `${navegador} en ${equipo}` : navegador
}

export const esCelular = (dispositivo: string) => /celular|android|iphone/i.test(dispositivo)

export const misSesiones = (token: string | null) => pedir<SesionAbierta[]>('/sesiones', { token })

export const cerrarMisOtrasSesiones = (token: string | null) => pedir<{ cerradas: number }>('/sesiones/otras', { metodo: 'DELETE', token })
