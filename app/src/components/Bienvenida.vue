<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { IconAlertTriangle, IconCalendarDollar, IconTrendingUp } from '@tabler/icons-vue'
import { datoDelDia, saludoPara, type DatoDelDia } from '../bienvenida'
import { sonarMonedas, sonidoActivo } from '../sonido'
import { useSesionStore } from '../stores/sesion'

/*
 * Pantalla de bienvenida animada (unos 3,5 segundos), como el video de la marca:
 * 1. Aparece "CUENTAS CLARAS" letra por letra, sobre negro (igual que la pantalla de arranque de la APK).
 * 2. Las letras se recogen hacia las dos "C".
 * 3. Las C se funden y aparece el logo, girando, con un brillo azul.
 * 4. Caen las tres monedas doradas en su sitio.
 * 5. Abajo, el saludo (o la frase) y el dato del día.
 * Al tocarla se salta. Solo se animan transform y opacity (fluido en Android 7); la app ya va
 * cargando debajo. Las piezas del logo están en public/marca (logo sin monedas y cada moneda).
 *
 * Con la sesión abierta saluda por el nombre, muestra el negocio y un dato útil del día
 * (src/bienvenida.ts); por eso dura medio segundo más. En la APK el celular vibra suave con cada
 * moneda y, si lo prendió en "Mi cuenta", suenan las monedas y una campanita (src/sonido.ts).
 */
const emit = defineEmits<{ listo: [] }>()

const sesion = useSesionStore()
const conSaludo = sesion.conSesion
const saludo = saludoPara(sesion.usuario?.nombre, new Date().getHours())
const negocio = sesion.usuario?.negocio?.nombre ?? (sesion.esAdmin ? 'Panel del administrador' : '')
const dato = ref<DatoDelDia | null>(null)
const ICONOS = { falta_cierre: IconAlertTriangle, pagan_hoy: IconCalendarDollar, vendio: IconTrendingUp }

const DURACION = conSaludo ? 4000 : 3500 // lo que dura toda la animación, con la salida
const SALIDA_RAPIDA = 260 // al tocarla
const MONEDAS = [2150, 2270, 2390] // cuándo cae cada moneda en el logo (ver .m1, .m2 y .m3)
const CAMPANITA = 2550 // el logo ya está completo

const PALABRAS = [
  { clase: 'cuentas', letras: 'CUENTAS'.split('') },
  { clase: 'claras', letras: 'CLARAS'.split('') },
]

// Cada "C" va hacia el centro del logo: se mide dónde está (sin contar lo que se mueve al entrar)
const escena = ref<HTMLElement | null>(null)
const desplazamientos = ref<Record<string, string>>({})
function medirLasC() {
  const caja = escena.value
  const nombre = caja?.querySelector<HTMLElement>('.nombre')
  if (!caja || !nombre) return
  const estilos: Record<string, string> = {}
  caja.querySelectorAll<HTMLElement>('.letra.c').forEach((c) => {
    // offsetLeft/offsetTop no cambian con transform: es la posición quieta de la letra
    const x = nombre.offsetLeft + c.offsetLeft + c.offsetWidth / 2
    const y = nombre.offsetTop + c.offsetTop + c.offsetHeight / 2
    estilos[c.dataset.palabra!] = `--dx: ${caja.offsetWidth / 2 - x}px; --dy: ${caja.offsetHeight / 2 - y}px`
  })
  desplazamientos.value = estilos
}

const saliendo = ref(false)
let reloj: ReturnType<typeof setTimeout> | undefined
let golpes: ReturnType<typeof setTimeout>[] = []
let callarSonido: (() => void) | null = null
let callado = false

function callarGolpes() {
  golpes.forEach(clearTimeout)
  golpes = []
  callado = true
  callarSonido?.()
  callarSonido = null
}

function terminar() {
  clearTimeout(reloj)
  callarGolpes()
  emit('listo')
}

function saltar() {
  if (saliendo.value) return
  saliendo.value = true
  clearTimeout(reloj)
  callarGolpes()
  reloj = setTimeout(terminar, SALIDA_RAPIDA)
}

const conTecla = (e: KeyboardEvent) => {
  if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') saltar()
}

onMounted(() => {
  medirLasC()
  reloj = setTimeout(terminar, DURACION)
  window.addEventListener('keydown', conTecla)
  // Vibración suave por cada moneda (solo en la APK; si el celular no puede, no pasa nada)
  if (Capacitor.isNativePlatform()) {
    golpes = MONEDAS.map((ms) => setTimeout(() => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}), ms))
  }
  // Sonido de monedas (si lo prendió en "Mi cuenta")
  if (sonidoActivo()) {
    sonarMonedas(MONEDAS, CAMPANITA).then((callar) => {
      if (callado) callar()
      else callarSonido = callar
    })
  }
  // El dato del día es para el dueño: sale de lo guardado en el celular
  if (conSaludo && !sesion.esAdmin) datoDelDia().then((d) => (dato.value = d))
})
onBeforeUnmount(() => {
  clearTimeout(reloj)
  callarGolpes()
  window.removeEventListener('keydown', conTecla)
})
</script>

<template>
  <!-- Es solo un adorno: los lectores de pantalla siguen con la app que carga debajo -->
  <div class="bienvenida" :class="{ saliendo, largo: conSaludo }" aria-hidden="true" @click="saltar">
    <span class="brillo" />

    <div class="centro">
      <div ref="escena" class="escena">
        <!-- 1 y 2: el nombre, que se recoge en sus dos C -->
        <div class="nombre">
          <span v-for="p in PALABRAS" :key="p.clase" class="palabra" :class="p.clase">
            <span
              v-for="(letra, i) in p.letras"
              :key="i"
              class="letra"
              :class="{ c: i === 0 }"
              :data-palabra="p.clase"
              :style="i === 0 ? `--i: ${i}; ${desplazamientos[p.clase] ?? ''}` : `--i: ${i}`"
              >{{ letra }}</span
            >
          </span>
        </div>

        <!-- 3 y 4: el logo y las monedas que caen -->
        <div class="logo">
          <span class="logo-brillo" />
          <img class="logo-base" src="/marca/logo-sin-monedas.png" alt="" />
          <img class="moneda m1" src="/marca/moneda-1.png" alt="" />
          <img class="moneda m2" src="/marca/moneda-2.png" alt="" />
          <img class="moneda m3" src="/marca/moneda-3.png" alt="" />
        </div>
      </div>

      <template v-if="conSaludo">
        <span class="lema">{{ saludo }}</span>
        <span v-if="negocio" class="negocio">{{ negocio }}</span>
        <span v-if="dato" class="dato" :class="{ aviso: dato.aviso }">
          <component :is="ICONOS[dato.tipo]" :size="18" :stroke-width="2.2" />
          {{ dato.texto }}
        </span>
      </template>
      <span v-else class="lema">Su cuaderno de caja, ahora en el celular.</span>
    </div>
  </div>
</template>

<style scoped>
/*
 * Cada pieza lleva su duración en --d (una o varias, separadas por coma): así, con "reducir
 * movimiento" (que en style.css deja todas las animaciones en 0), esta se devuelve con una sola
 * regla al final. Es corta, suave y sin destellos fuertes.
 */
.bienvenida {
  --d: 380ms;
  --azul: #2b9fae; /* el azul del logo */
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: #ffffff;
  background: #000000; /* igual que la pantalla de arranque de la APK */
  cursor: pointer;
  animation: irse var(--d) cubic-bezier(0.4, 0, 1, 1) 3.1s both;
}

/* Con saludo y dato del día se queda medio segundo más, para alcanzar a leerlo */
.bienvenida.largo {
  animation-delay: 3.6s;
}

.bienvenida.saliendo {
  --d: 260ms;
  animation: irse-ya var(--d) cubic-bezier(0.4, 0, 1, 1) both;
}

/* Dos nombres con lo mismo: al tocar, la salida empieza en ese momento (no salta al final) */
@keyframes irse {
  to {
    opacity: 0;
    transform: scale(1.04);
  }
}

@keyframes irse-ya {
  to {
    opacity: 0;
    transform: scale(1.04);
  }
}

/* Un resplandor azul muy suave detrás del logo cuando aparece */
.brillo {
  --d: 900ms;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: radial-gradient(circle at 50% 44%, rgb(43 159 174 / 0.22), transparent 55%);
  animation: aparecer var(--d) ease-out 1.25s both;
}

@keyframes aparecer {
  from {
    opacity: 0;
  }
}

.centro {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0 24px;
  text-align: center;
}

.escena {
  position: relative;
  width: 220px;
  height: 220px;
  margin-bottom: 22px;
  perspective: 800px;
}

/* ---------- 1 y 2: CUENTAS CLARAS ---------- */
.nombre {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 320px;
  margin: -62px 0 0 -160px;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 3rem;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: 0.01em;
}

.palabra {
  display: flex;
}

.letra {
  --d: 420ms, 380ms;
  display: inline-block;
  /* Entra subiendo, una tras otra; después (salvo la C) se recoge hacia la C y desaparece.
     La segunda animación solo se queda al final (forwards): así no tapa la primera mientras espera */
  animation:
    letra-entra 420ms cubic-bezier(0.22, 1, 0.36, 1) calc(100ms + var(--i) * 40ms) both,
    letra-recoge 380ms cubic-bezier(0.55, 0, 0.75, 0.4) calc(0.8s + var(--i) * 18ms) forwards;
}

/* Relieve, como en el video */
.cuentas .letra {
  color: #ffffff;
  text-shadow:
    0 1px 0 #d5d5d5,
    0 2px 0 #b9b9b9,
    0 3px 0 #9c9c9c,
    0 5px 10px rgb(0 0 0 / 0.6);
}

.claras .letra {
  color: var(--azul);
  text-shadow:
    0 1px 0 #238795,
    0 2px 0 #1c6f7a,
    0 3px 0 #155760,
    0 5px 10px rgb(0 0 0 / 0.6);
}

@keyframes letra-entra {
  from {
    opacity: 0;
    transform: translateY(0.45em) scale(0.92);
  }
}

@keyframes letra-recoge {
  to {
    opacity: 0;
    transform: translateX(calc(var(--i) * -0.62em)) scale(0.4);
  }
}

/* Las dos C se van al centro, se encogen y se funden en el logo */
.letra.c {
  --d: 420ms, 340ms;
  animation:
    letra-entra 420ms cubic-bezier(0.22, 1, 0.36, 1) 100ms both,
    c-se-junta 340ms cubic-bezier(0.55, 0, 0.75, 0.4) 1.15s forwards;
}

@keyframes c-se-junta {
  to {
    opacity: 0;
    transform: translate(var(--dx, 0), var(--dy, 0)) scale(0.35);
  }
}

/* ---------- 3: el logo ---------- */
.logo {
  --d: 620ms;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  animation: logo-aparece var(--d) cubic-bezier(0.22, 1, 0.36, 1) 1.25s both;
}

@keyframes logo-aparece {
  from {
    opacity: 0;
    transform: scale(0.5) rotateY(-70deg);
  }
}

.logo-base {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 24%;
}

/* Un pulso de luz azul alrededor del logo, cuando termina de aparecer */
.logo-brillo {
  --d: 900ms;
  position: absolute;
  top: 6%;
  right: 6%;
  bottom: 6%;
  left: 6%;
  border-radius: 22%;
  box-shadow: 0 0 40px 10px rgb(43 159 174 / 0.55);
  opacity: 0;
  animation: pulso var(--d) ease-out 1.7s both;
}

@keyframes pulso {
  40% {
    opacity: 1;
  }
  to {
    opacity: 0.25;
  }
}

/* ---------- 4: las monedas caen en su sitio (posiciones medidas sobre el logo) ---------- */
.moneda {
  --d: 480ms;
  position: absolute;
  animation: caer var(--d) cubic-bezier(0.5, 0, 0.75, 0) both;
}

.m1 {
  left: 53.43%;
  top: 9.97%;
  width: 12.76%;
  animation-delay: 1.7s;
}

.m2 {
  left: 54.39%;
  top: 21.45%;
  width: 8.13%;
  animation-delay: 1.82s;
}

.m3 {
  left: 58.05%;
  top: 27.67%;
  width: 9.57%;
  animation-delay: 1.94s;
}

@keyframes caer {
  0% {
    opacity: 0;
    transform: translateY(-260%) rotate(-25deg);
  }
  25% {
    opacity: 1;
  }
  80% {
    transform: translateY(8%) rotate(0deg);
  }
  100% {
    transform: translateY(0) rotate(0deg);
  }
}

/* ---------- 5: saludo, negocio y dato del día ---------- */
.lema {
  --d: 520ms;
  font-size: 1.05rem;
  color: rgb(255 255 255 / 0.85);
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 2.2s both;
}

.negocio {
  --d: 520ms;
  margin-top: 2px;
  font-size: 0.9rem;
  color: rgb(255 255 255 / 0.6);
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 2.32s both;
}

.dato {
  --d: 520ms;
  display: flex;
  align-items: center;
  margin-top: 16px;
  padding: 9px 16px;
  font-size: 0.95rem;
  font-weight: 600;
  background: rgb(255 255 255 / 0.1);
  border: 1px solid rgb(255 255 255 / 0.18);
  border-radius: 999px;
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 2.5s both;
}

.dato svg {
  flex: none;
  margin-right: 7px;
}

.dato.aviso {
  color: #2b210a;
  background: #c5a35d;
  border-color: #c5a35d;
}

@keyframes subir {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
}

/* Celulares angostos: el nombre un poco más pequeño */
@media (max-width: 360px) {
  .nombre {
    font-size: 2.6rem;
  }
}

/* "Reducir movimiento": style.css deja las animaciones en 0; aquí se devuelve la duración de cada pieza */
@media (prefers-reduced-motion: reduce) {
  .bienvenida.bienvenida,
  .bienvenida.bienvenida * {
    animation-duration: var(--d) !important;
  }
}
</style>
