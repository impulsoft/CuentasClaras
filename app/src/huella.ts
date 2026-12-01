import { Capacitor } from '@capacitor/core'
import { NativeBiometric } from '@capgo/capacitor-native-biometric'

/*
 * Desbloquear la app con la huella (solo en la APK y si el celular tiene lector con una huella
 * registrada). Es opcional: el PIN siempre sirve. La huella nunca sale del celular: Android
 * solo le dice a la app si fue el dueño del celular o no.
 */
export async function huellaDisponible(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    return (await NativeBiometric.isAvailable({ useFallback: false })).isAvailable
  } catch {
    return false
  }
}

// Muestra la ventana de Android para poner el dedo. true si la reconoció
export async function pedirHuella(): Promise<boolean> {
  try {
    await NativeBiometric.verifyIdentity({
      title: 'Desbloquear Cuentas Claras',
      subtitle: 'Ponga su dedo en el lector de huella',
      negativeButtonText: 'Usar el PIN',
    })
    return true
  } catch {
    return false // la canceló o no la reconoció: queda el PIN
  }
}
