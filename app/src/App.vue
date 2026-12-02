<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSesionStore } from './stores/sesion'
import { useSincronizacionStore } from './stores/sincronizacion'
import VentanaDialogo from './components/VentanaDialogo.vue'
import ConfirmarComprobante from './components/ConfirmarComprobante.vue'
import PasosInstalar from './components/PasosInstalar.vue'
import BloqueoPin from './components/BloqueoPin.vue'
import { useBloqueoStore } from './stores/bloqueo'
import Bienvenida from './components/Bienvenida.vue'
import { bienvenidaEnPantalla, tocaBienvenida } from './bienvenida'
import { MINUTOS_ADMIN, marcarActividad, minutosSinUso } from './actividad'
import { cancelarRecordatorios, programarRecordatorios } from './recordatorio'

const sesion = useSesionStore()
const sync = useSincronizacionStore()
const router = useRouter()
const route = useRoute()
const bloqueo = useBloqueoStore()

// Pantalla de bienvenida animada al abrir la app (ver src/bienvenida.ts)
bienvenidaEnPantalla.value = tocaBienvenida()

// Al abrir, refresca los datos del usuario si hay internet (rol, términos, negocio)
onMounted(() => sesion.actualizar())

/*
 * Tiempo sin uso (src/actividad.ts). Cada toque o tecla cuenta como uso.
 * Admin: tras 30 minutos sin usar el panel se cierra la sesión (el servidor también la rechaza),
 * para que un computador olvidado no se quede mostrando los negocios.
 * Dueño: tras 5 minutos sin usar la app se pide el PIN (src/stores/bloqueo.ts).
 */
const marcar = () => marcarActividad()
const EVENTOS_DE_USO = ['pointerdown', 'keydown', 'wheel'] as const
function revisarTiempoSinUso() {
  if (sesion.conSesion && sesion.esAdmin && minutosSinUso() >= MINUTOS_ADMIN) sesion.cerrarPorInactividad(MINUTOS_ADMIN)
  bloqueo.revisar()
}
const alVolver = () => document.visibilityState === 'visible' && revisarTiempoSinUso()
let revisor: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  EVENTOS_DE_USO.forEach((evento) => window.addEventListener(evento, marcar, { passive: true }))
  document.addEventListener('visibilitychange', alVolver)
  revisor = setInterval(revisarTiempoSinUso, 30_000)
  revisarTiempoSinUso()
})
onBeforeUnmount(() => {
  EVENTOS_DE_USO.forEach((evento) => window.removeEventListener(evento, marcar))
  document.removeEventListener('visibilitychange', alVolver)
  clearInterval(revisor)
})

// Si la sesión se cierra (o el servidor la invalida), vuelve a la pantalla de entrada
watch(
  () => sesion.conSesion,
  (conSesion) => {
    if (!conSesion && !route.meta.publica) router.replace({ name: 'entrar' })
  },
)

// RF-46: si el servidor dice que la contraseña es temporal, se pide cambiarla
watch(
  () => sesion.usuario?.debe_cambiar_contrasena,
  (debe) => {
    if (debe && route.name !== 'contrasena') router.replace({ name: 'contrasena' })
  },
)

// RF-30: el dueño con los términos aceptados sincroniza en segundo plano
const sincroniza = computed(
  () => sesion.conSesion && !sesion.esAdmin && !sesion.usuario?.debe_aceptar_terminos && !sesion.usuario?.debe_cambiar_contrasena,
)
watch(
  sincroniza,
  (activo) => {
    if (activo) sync.iniciar()
    else sync.reiniciar()
    // Recordatorio diario del cierre (solo en la APK): se programa con la sesión del dueño y se quita al salir
    if (activo) programarRecordatorios()
    else cancelarRecordatorios()
  },
  { immediate: true },
)
</script>

<template>
  <RouterView />
  <!-- Revisar el pago Nequi leído de una foto: va aquí para que el botón de la cámara de la barra
       de arriba funcione desde cualquier pantalla del dueño (Caja, Deudores, Análisis) -->
  <ConfirmarComprobante v-if="sesion.conSesion && !sesion.esAdmin" />
  <PasosInstalar />
  <BloqueoPin v-if="bloqueo.visible" />
  <VentanaDialogo />
  <Bienvenida v-if="bienvenidaEnPantalla" @listo="bienvenidaEnPantalla = false" />
</template>
