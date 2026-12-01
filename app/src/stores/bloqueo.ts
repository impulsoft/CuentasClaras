import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { MINUTOS_PIN, marcarActividad, minutosSinUso } from '../actividad'
import { tienePin } from '../pin'
import { useSesionStore } from './sesion'

/*
 * Bloqueo con PIN de la app del dueño (src/pin.ts):
 * - Si todavía no tiene PIN, se le pide crearlo (es obligatorio). Primero cambia la contraseña
 *   temporal y acepta los términos, si le toca.
 * - Tras 5 minutos sin usar la app (también al abrirla) se tapa todo con la pantalla del PIN.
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

  // Se llama al abrir la app, al volver a ella y cada 30 segundos
  function revisar(): void {
    if (aplica.value && !sinPin.value && !bloqueado.value && minutosSinUso() >= MINUTOS_PIN) bloqueado.value = true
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
