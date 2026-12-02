import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { MINUTOS_PIN, marcarActividad, minutosSinUso } from '../actividad'
import { tienePin } from '../pin'
import { useSesionStore } from './sesion'

/*
 * Entrar a la app del dueño con PIN, huella o Face ID (src/pin.ts y src/huella.ts), como en una
 * app de banco:
 * - La primera vez en un celular entra con usuario y contraseña y ahí mismo crea su PIN (es
 *   obligatorio) y, si quiere, activa la huella o Face ID. Antes cambia la contraseña temporal y
 *   acepta los términos, si le toca.
 * - De ahí en adelante, cada vez que abre la app entra solo con el PIN, la huella o el Face ID
 *   (sin contraseña). También si vuelve a la app tras 5 minutos sin usarla; si solo cambia un
 *   momento a otra app (WhatsApp, la cámara), no.
 * - Justo después de entrar con la contraseña no se pide: ya demostró que es él.
 * El admin no usa PIN: a él se le cierra la sesión tras 30 minutos sin usar el panel.
 */
export const useBloqueoStore = defineStore('bloqueo', () => {
  const sesion = useSesionStore()
  const bloqueado = ref(false)
  const cambiando = ref(false) // "Cambiar mi PIN" desde Mi cuenta
  const cambios = ref(0) // para volver a leer si tiene PIN después de crearlo

  const aplica = computed(
    () =>
      sesion.conSesion &&
      !sesion.esAdmin &&
      !sesion.usuario?.debe_cambiar_contrasena &&
      !sesion.usuario?.debe_aceptar_terminos,
  )
  const sinPin = computed(() => {
    void cambios.value
    return aplica.value && !tienePin(sesion.usuario!.id)
  })
  const visible = computed(() => aplica.value && (sinPin.value || bloqueado.value || cambiando.value))

  // La primera revisión es al abrir la app: ahí se pide entrar siempre (si ya tiene PIN)
  let recienAbierta = true

  // Se llama al abrir la app, al volver a ella y cada 30 segundos
  function revisar(): void {
    const alAbrir = recienAbierta
    recienAbierta = false
    if (aplica.value && !sinPin.value && !bloqueado.value && (alAbrir || minutosSinUso() >= MINUTOS_PIN)) bloqueado.value = true
  }

  // PIN correcto, huella o contraseña: se quita la pantalla y el tiempo sin uso vuelve a empezar
  function desbloquear(): void {
    bloqueado.value = false
    cambiando.value = false
    cambios.value++
    marcarActividad(Date.now(), true)
  }

  function cambiarPin(): void {
    cambiando.value = true
  }

  function cancelarCambio(): void {
    cambiando.value = false
  }

  return { bloqueado, cambiando, sinPin, visible, revisar, desbloquear, cambiarPin, cancelarCambio }
})
