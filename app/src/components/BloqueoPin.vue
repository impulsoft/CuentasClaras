<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { IconBackspace, IconEye, IconEyeOff, IconFaceId, IconFingerprint, IconLock, IconShieldLock } from '@tabler/icons-vue'
import { ErrorApi, pedir } from '../api'
import { activarDesbloqueo, desbloqueoDisponible, pedirHuella, type MetodoDesbloqueo } from '../huella'
import { crearPin, intentosRestantes, LARGO_PIN, pinFacil, reiniciarIntentos, revisarPin, usaHuella } from '../pin'
import { useBloqueoStore } from '../stores/bloqueo'
import { useDialogoStore } from '../stores/dialogo'
import { useSesionStore } from '../stores/sesion'
import { useSalir } from '../composables/salir'

/*
 * Pantalla del PIN (dueños): tapa toda la app.
 * - Crear el PIN (obligatorio): se escribe dos veces; no se aceptan los muy fáciles (1234, 0000...).
 *   Si el celular tiene huella o cara (o Face ID, Touch ID, Windows Hello), se ofrece usarla también.
 * - Desbloquear: con el PIN o la huella (o la cara). Tras 5 errores pide la contraseña de la cuenta (con
 *   internet) y luego un PIN nuevo; los datos del celular quedan intactos.
 * - Cambiar el PIN (desde Mi cuenta): primero el actual, luego el nuevo.
 */
const sesion = useSesionStore()
const bloqueo = useBloqueoStore()
const dialogo = useDialogoStore()
const salir = useSalir()

type Paso = 'pin' | 'crear' | 'repetir' | 'huella' | 'contrasena'
const paraCambiar = bloqueo.cambiando && !bloqueo.sinPin
const nuevoTrasOlvido = ref(false) // ya confirmó con la contraseña: crea un PIN nuevo
const paso = ref<Paso>(bloqueo.sinPin ? 'crear' : intentosRestantes() > 0 ? 'pin' : 'contrasena')
const digitos = ref('')
const primero = ref('')
const mensaje = ref(paso.value === 'contrasena' ? 'Se equivocó 5 veces con el PIN. Escriba la contraseña de su cuenta.' : '')
const error = ref(false)
const ocupado = ref(false)
const conHuella = ref(false) // el celular tiene huella o cara y el dueño la activó
const metodo = ref<MetodoDesbloqueo | null>(null) // cómo se llama en este celular: "su huella", "Face ID"...
const primerNombre = (sesion.usuario?.nombre ?? '').trim().split(/\s+/)[0] ?? ''

const titulo = computed(() => {
  if (paso.value === 'crear') return paraCambiar || nuevoTrasOlvido.value ? 'Escoja su PIN nuevo' : 'Cree su PIN de seguridad'
  if (paso.value === 'repetir') return 'Escríbalo otra vez'
  if (paso.value === 'huella') return `¿Usar también ${metodo.value?.nombre ?? 'su huella'}?`
  if (paso.value === 'contrasena') return 'Confirme que es usted'
  return paraCambiar ? 'Escriba su PIN actual' : primerNombre ? `Hola, ${primerNombre}` : 'Escriba su PIN'
})
const explicacion = computed(() => {
  if (paso.value === 'crear')
    return 'Son 4 números. Se los pediremos al volver a la app después de 5 minutos, para que nadie más vea sus ventas si toma su celular.'
  if (paso.value === 'repetir') return 'Para estar seguros de que lo escribió bien.'
  if (paso.value === 'huella') return `Puede desbloquear la app con ${metodo.value?.nombre ?? 'su huella'}, sin escribir el PIN.`
  if (paso.value === 'contrasena') return 'Escriba la contraseña de su cuenta (la misma con la que entra). Necesita internet.'
  return 'Escriba su PIN para seguir.'
})

function avisar(texto: string, esError = true) {
  mensaje.value = texto
  error.value = esError
}

function tecla(numero: string) {
  if (ocupado.value || digitos.value.length >= LARGO_PIN) return
  digitos.value += numero
  if (digitos.value.length === LARGO_PIN) setTimeout(procesar, 120) // que alcance a verse el último punto
}

function borrar() {
  digitos.value = digitos.value.slice(0, -1)
}

function listo(texto: string) {
  reiniciarIntentos()
  bloqueo.desbloquear()
  if (texto) dialogo.avisar(texto)
}

async function procesar() {
  const pin = digitos.value
  digitos.value = ''
  ocupado.value = true
  try {
    if (paso.value === 'pin') {
      const resultado = await revisarPin(pin)
      if (resultado === 'bien') {
        if (paraCambiar) {
          paso.value = 'crear'
          avisar('', false)
        } else listo('')
      } else if (resultado > 0) {
        avisar(`PIN incorrecto. Le ${resultado === 1 ? 'queda 1 intento' : `quedan ${resultado} intentos`}.`)
      } else {
        paso.value = 'contrasena'
        avisar('Se equivocó 5 veces con el PIN. Escriba la contraseña de su cuenta.')
      }
    } else if (paso.value === 'crear') {
      if (pinFacil(pin)) return avisar('Ese PIN es muy fácil de adivinar. Escoja otro.')
      primero.value = pin
      paso.value = 'repetir'
      avisar('', false)
    } else if (paso.value === 'repetir') {
      if (pin !== primero.value) {
        paso.value = 'crear'
        return avisar('Los dos PIN no son iguales. Créelo otra vez.')
      }
      const conservarHuella = paraCambiar && usaHuella()
      await crearPin(sesion.usuario!.id, pin, conservarHuella)
      if (!conservarHuella && (metodo.value = await desbloqueoDisponible())) {
        paso.value = 'huella'
        avisar('', false)
      } else listo(paraCambiar ? 'PIN cambiado' : 'PIN creado')
    }
  } finally {
    ocupado.value = false
  }
}

// ---------- Huella o cara ----------
async function activarHuella() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    if (await activarDesbloqueo(sesion.usuario!)) listo(`Listo: puede desbloquear con ${metodo.value?.nombre ?? 'su huella'}`)
    else avisar('No se pudo comprobar. Puede activarlo después en "Mi cuenta".')
  } finally {
    ocupado.value = false
  }
}

async function desbloquearConHuella() {
  if (ocupado.value) return
  ocupado.value = true
  try {
    if (await pedirHuella()) listo('')
  } finally {
    ocupado.value = false
  }
}

// ---------- Contraseña de la cuenta (PIN olvidado o 5 errores) ----------
const contrasena = ref('')
const verContrasena = ref(false)

async function comprobar() {
  if (!contrasena.value) return avisar('Escriba la contraseña de su cuenta.')
  ocupado.value = true
  try {
    await pedir('/contrasena/verificar', { metodo: 'POST', cuerpo: { contrasena: contrasena.value }, token: sesion.token })
    reiniciarIntentos()
    contrasena.value = ''
    nuevoTrasOlvido.value = true
    paso.value = 'crear'
    avisar('', false)
  } catch (e) {
    if (e instanceof ErrorApi && e.sinConexion) avisar('No hay internet. Conéctese para comprobar su contraseña.')
    else if (e instanceof ErrorApi && e.estado === 422) avisar(e.de('contrasena') ?? e.message)
    else if (e instanceof ErrorApi && e.estado !== 401) avisar(e.message)
    // 401: la sesión se cerró por seguridad y la app ya lleva a la pantalla de entrar
  } finally {
    ocupado.value = false
  }
}

function olvideMiPin() {
  paso.value = 'contrasena'
  avisar('', false)
}

// Con el computador también se puede escribir con el teclado
function conTeclado(e: KeyboardEvent) {
  if (paso.value === 'contrasena' || paso.value === 'huella') return
  if (/^\d$/.test(e.key)) tecla(e.key)
  else if (e.key === 'Backspace') borrar()
}

onMounted(async () => {
  window.addEventListener('keydown', conTeclado)
  if (!paraCambiar && usaHuella()) {
    metodo.value = await desbloqueoDisponible()
    conHuella.value = !!metodo.value
  }
  // Si usa huella o cara, la ventana sale de una vez (si el navegador no lo deja sin un toque, queda el botón)
  if (conHuella.value && paso.value === 'pin') desbloquearConHuella()
})
onBeforeUnmount(() => window.removeEventListener('keydown', conTeclado))

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
</script>

<template>
  <div class="bloqueo" role="dialog" aria-modal="true" :aria-label="titulo">
    <div class="cabeza">
      <span class="candado" aria-hidden="true">
        <IconShieldLock v-if="paso === 'contrasena'" :size="30" />
        <IconFaceId v-else-if="paso === 'huella' && metodo?.cara" :size="30" />
        <IconFingerprint v-else-if="paso === 'huella'" :size="30" />
        <IconLock v-else :size="30" />
      </span>
      <h2>{{ titulo }}</h2>
      <p class="explicacion">{{ explicacion }}</p>

      <div v-if="paso !== 'contrasena' && paso !== 'huella'" class="puntos" :class="{ error: error && !digitos }" aria-hidden="true">
        <i v-for="n in LARGO_PIN" :key="n" :class="{ lleno: n <= digitos.length }" />
      </div>
      <p class="mensaje-pin" :class="{ error }" role="status" aria-live="polite">{{ mensaje }}</p>
    </div>

    <!-- Teclado de números (botones grandes, como el de un cajero) -->
    <div v-if="paso === 'pin' || paso === 'crear' || paso === 'repetir'" class="cuerpo">
      <div class="teclado">
        <button v-for="n in TECLAS" :key="n" type="button" class="tecla" :disabled="ocupado" @click="tecla(n)">{{ n }}</button>
        <button v-if="conHuella && paso === 'pin'" type="button" class="tecla suave" :aria-label="`Usar ${metodo?.nombre}`" @click="desbloquearConHuella">
          <IconFaceId v-if="metodo?.cara" :size="30" />
          <IconFingerprint v-else :size="30" />
        </button>
        <span v-else />
        <button type="button" class="tecla" :disabled="ocupado" @click="tecla('0')">0</button>
        <button type="button" class="tecla suave" aria-label="Borrar" :disabled="!digitos" @click="borrar"><IconBackspace :size="28" /></button>
      </div>

      <button v-if="paso === 'pin' && !paraCambiar" type="button" class="boton-texto enlace" @click="olvideMiPin">Olvidé mi PIN</button>
      <button v-if="paraCambiar" type="button" class="boton-texto enlace" @click="bloqueo.cancelarCambio()">Cancelar</button>
    </div>

    <!-- ¿Usar también la huella (o la cara)? -->
    <div v-else-if="paso === 'huella'" class="cuerpo">
      <div class="opciones">
        <button type="button" class="boton" :disabled="ocupado" @click="activarHuella">
          <IconFaceId v-if="metodo?.cara" :size="22" aria-hidden="true" />
          <IconFingerprint v-else :size="22" aria-hidden="true" />
          Sí, usar {{ metodo?.mio ?? 'mi huella' }}
        </button>
        <button type="button" class="boton secundario" @click="listo(paraCambiar ? 'PIN cambiado' : 'PIN creado')">Ahora no</button>
      </div>
    </div>

    <!-- Contraseña de la cuenta -->
    <form v-else class="cuerpo" @submit.prevent="comprobar">
      <div class="opciones">
        <label class="campo">
          Contraseña de su cuenta
          <span class="control">
            <IconLock class="icono" :size="22" aria-hidden="true" />
            <input
              v-model="contrasena"
              class="con-boton"
              :type="verContrasena ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="Su contraseña"
            />
            <button type="button" class="ver" :aria-label="verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'" @click="verContrasena = !verContrasena">
              <IconEyeOff v-if="verContrasena" :size="22" />
              <IconEye v-else :size="22" />
            </button>
          </span>
        </label>
        <button class="boton" :disabled="ocupado">{{ ocupado ? 'Comprobando…' : 'Comprobar' }}</button>
        <p class="suave pequeno ayuda">¿Tampoco recuerda la contraseña? Pídale al administrador una contraseña temporal.</p>
        <button type="button" class="boton-texto enlace" @click="salir">Salir de la cuenta</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.bloqueo {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 90; /* debajo de la bienvenida (100), encima de todo lo demás */
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  background: var(--fondo);
}

/* ---------- Parte verde de arriba ---------- */
.cabeza {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px 24px 24px;
  padding-top: max(40px, env(safe-area-inset-top));
  text-align: center;
  color: #ffffff;
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 100% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: auto, 20px 20px;
  border-radius: 0 0 28px 28px;
}

.candado {
  width: 64px;
  height: 64px;
  margin-bottom: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 20px;
  background: rgb(255 255 255 / 0.14);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
}

.cabeza h2 {
  font-size: 1.5rem;
  font-weight: 700;
}

.explicacion {
  max-width: 340px;
  margin: 6px 0 0;
  font-size: 0.92rem;
  line-height: 1.4;
  color: rgb(255 255 255 / 0.82);
}

/* Los 4 puntos del PIN. Sin "gap" en flex (Android 7): márgenes */
.puntos {
  display: flex;
  margin-top: 22px;
}

.puntos i {
  width: 16px;
  height: 16px;
  margin: 0 9px;
  border: 2px solid rgb(255 255 255 / 0.85);
  border-radius: 50%;
  transition-property: background-color, transform;
  transition-duration: 120ms;
}

.puntos i.lleno {
  background: #ffffff;
  transform: scale(1.1);
}

.puntos.error {
  animation: temblar 320ms ease-in-out;
}

@keyframes temblar {
  20%,
  60% {
    transform: translateX(-8px);
  }
  40%,
  80% {
    transform: translateX(8px);
  }
}

.mensaje-pin {
  min-height: 1.4em;
  margin: 14px 0 0;
  font-size: 0.92rem;
  font-weight: 600;
  color: rgb(255 255 255 / 0.9);
}

.mensaje-pin.error {
  color: #ffd38a;
}

/* ---------- Teclado y opciones ---------- */
.cuerpo {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 24px 24px 28px;
  padding-bottom: max(28px, env(safe-area-inset-bottom));
}

.teclado {
  display: grid;
  grid-template-columns: repeat(3, 76px);
  grid-auto-rows: 76px;
  gap: 14px 22px;
}

.tecla {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  font: inherit;
  font-size: 1.75rem;
  font-weight: 600;
  color: var(--texto);
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: 50%;
  box-shadow: var(--sombra-1);
  cursor: pointer;
  transition-property: background-color, transform;
  transition-duration: 120ms;
}

.tecla svg {
  display: block;
  margin: 0 auto;
}

.tecla:active:not(:disabled) {
  transform: scale(0.94);
  background: var(--primario-50);
}

.tecla.suave {
  color: var(--texto-suave);
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}

.tecla:disabled {
  cursor: default;
}

.tecla.suave:disabled {
  opacity: 0.35;
}

.enlace {
  margin-top: 18px;
  font-size: 1rem;
}

.opciones {
  display: grid;
  gap: 12px;
  width: 100%;
  max-width: 380px;
}

.ayuda {
  margin: 0;
  text-align: center;
}

.con-boton {
  padding-right: 52px;
}

.ver {
  position: absolute;
  right: 4px;
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  color: var(--texto-suave);
  background: none;
  border: none;
  border-radius: 12px;
  cursor: pointer;
}

/* Celulares bajitos o angostos: teclas un poco más pequeñas para que todo quepa */
@media (max-height: 640px), (max-width: 340px) {
  .cabeza {
    padding-top: max(24px, env(safe-area-inset-top));
  }

  .teclado {
    grid-template-columns: repeat(3, 66px);
    grid-auto-rows: 66px;
    gap: 10px 18px;
  }
}
</style>
