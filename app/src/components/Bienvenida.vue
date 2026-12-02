<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { IconAlertTriangle, IconCalendarDollar, IconTrendingUp } from '@tabler/icons-vue'
import { datoDelDia, saludoPara, type DatoDelDia } from '../bienvenida'
import { sonarBienvenida, sonidoActivo } from '../sonido'
import { useSesionStore } from '../stores/sesion'

/*
 * Pantalla de bienvenida animada (unos 5 segundos), como el video de la marca:
 * 1. Aparece "CUENTAS CLARAS" letra por letra, sobre negro (igual que la pantalla de arranque de la APK).
 * 2. Las letras se meten dentro de su "C" (por detrás de ella).
 * 3. Las dos C se van al centro, crecen una encima de la otra y giran juntas como una moneda:
 *    cuando quedan de canto, aparece girando la S del logo (public/marca/s-sola.png), con un
 *    destello. Así nunca se ven pedazos de letra.
 * 4. Sube la flecha por la S y queda el signo $ del logo, con un destello azul.
 * 5. Aparece el marco y caen las tres monedas doradas en su sitio.
 * 6. Abajo, el saludo (o la frase) y el dato del día.
 * Al tocarla se salta. Casi todo es transform y opacity (fluido en Android 7); la app ya va
 * cargando debajo. Las piezas del logo están en public/marca: marco, contenido (la S con la
 * flecha), flecha y cada moneda; juntas forman el logo.
 *
 * Con la sesión abierta saluda por el nombre, muestra el negocio y un dato útil del día
 * (src/bienvenida.ts); por eso dura medio segundo más. En la APK el celular vibra suave con cada
 * moneda y, si lo prendió en "Mi cuenta", suena el sonido del video, cuadrado con cada paso
 * (src/sonido.ts).
 */
const emit = defineEmits<{ listo: [] }>()

const sesion = useSesionStore()
const conSaludo = sesion.conSesion
const saludo = saludoPara(sesion.usuario?.nombre, new Date().getHours())
const negocio = sesion.usuario?.negocio?.nombre ?? (sesion.esAdmin ? 'Panel del administrador' : '')
const dato = ref<DatoDelDia | null>(null)
const ICONOS = { falta_cierre: IconAlertTriangle, pagan_hoy: IconCalendarDollar, vendio: IconTrendingUp }

const DURACION = conSaludo ? 5900 : 5400 // lo que dura toda la animación, con la salida
const SALIDA_RAPIDA = 260 // al tocarla
const MONEDAS = [4230, 4350, 4470] // cuándo cae cada moneda en el logo (ver .m1, .m2 y .m3): vibra el celular

const PALABRAS = [
  { clase: 'cuentas', letras: 'CUENTAS'.split('') },
  { clase: 'claras', letras: 'CLARAS'.split('') },
]

/*
 * Cada "C" va a donde queda su mitad de la S del logo (en fracciones de la escena): la blanca
 * arriba y la azul abajo, una encima de la otra, centradas. Ahí giran y aparece la S.
 */
const MITADES: Record<string, { x: number; y: number }> = {
  cuentas: { x: 0.488, y: 0.44 },
  claras: { x: 0.488, y: 0.738 },
}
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
    const mitad = MITADES[c.dataset.palabra!]!
    const ancho = caja.offsetWidth
    const alto = caja.offsetHeight
    estilos[c.dataset.palabra!] = `--dx: ${mitad.x * ancho - x}px; --dy: ${mitad.y * alto - y}px`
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
  const inicio = performance.now() // la animación empieza ahora: el sonido se cuadra con este momento
  medirLasC()
  reloj = setTimeout(terminar, DURACION)
  window.addEventListener('keydown', conTecla)
  // Vibración suave por cada moneda (solo en la APK; si el celular no puede, no pasa nada)
  if (Capacitor.isNativePlatform()) {
    golpes = MONEDAS.map((ms) => setTimeout(() => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}), ms))
  }
  // Sonido (si lo prendió en "Mi cuenta"): lo que tarde en cargar se salta, así no se atrasa
  if (sonidoActivo()) {
    sonarBienvenida(inicio).then((callar) => {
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
        <!-- 1 a 3: el nombre, que se mete en sus dos C; las C forman la S -->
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

        <!-- 4 y 5: la S del logo con su flecha, el marco y las monedas que caen -->
        <div class="logo">
          <img class="marco" src="/marca/marco.png" alt="" />
          <span class="logo-brillo" />
          <img class="s-sola" src="/marca/s-sola.png" alt="" />
          <img class="contenido" src="/marca/contenido.png" alt="" />
          <img class="flecha" src="/marca/flecha.png" alt="" />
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
 * Los tiempos van amarrados al sonido (public/marca/bienvenida.mp3) y a la vibración (MONEDAS):
 *   0,1 s   entran las letras                 0,8 s  las letras se meten en su C (zumbido)
 *   1,15 s  las C van al centro y crecen      2,15 s las C giran; 2,45 s aparece la S (golpe)
 *   2,75 s  sube la flecha (swoosh)           3,15 s queda la S del logo; 3,35 s destello (brillo)
 *   3,7 s   aparece el marco                  3,85 s caen las monedas (suenan al caer)
 *   4,4 s   saludo y dato del día             5,0 s  se va (5,5 s con saludo)
 *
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
  animation: irse var(--d) cubic-bezier(0.4, 0, 1, 1) 5s both;
}

/* Con saludo y dato del día se queda medio segundo más, para alcanzar a leerlo */
.bienvenida.largo {
  animation-delay: 5.5s;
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

/* Un resplandor azul muy suave detrás, desde que se forma la S */
.brillo {
  --d: 900ms;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: radial-gradient(circle at 50% 44%, rgb(43 159 174 / 0.22), transparent 55%);
  animation: aparecer var(--d) ease-out 2.2s both;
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
  --s: 1.6; /* cuánto crecen las C de camino al centro */
  position: relative;
  width: 220px;
  height: 220px;
  margin-bottom: 22px;
}

/* ---------- 1 a 3: CUENTAS CLARAS ---------- */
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
  --d: 420ms, calc(var(--i) * 130ms);
  display: inline-block;
  /* Entra subiendo, una tras otra; después se corre hacia su C y se mete por detrás de ella (la
     más cercana primero). La segunda animación solo se queda al final (forwards): así no tapa la
     primera mientras espera */
  animation:
    letra-entra 420ms cubic-bezier(0.22, 1, 0.36, 1) calc(100ms + var(--i) * 40ms) both,
    letra-se-mete calc(var(--i) * 130ms) cubic-bezier(0.45, 0, 0.8, 0.6) 0.8s forwards;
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

@keyframes letra-se-mete {
  75% {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: translateX(calc(var(--i) * -0.6em));
  }
}

/* Las C quedan por encima: las letras pasan por detrás de ellas. Son más gruesas y con brillo,
   como en el video: plateada la de arriba y azul la de abajo (el degradado va dentro de la letra;
   el relieve va con drop-shadow porque text-shadow taparía el degradado) */
.letra.c {
  position: relative;
  z-index: 2;
  font-weight: 900;
  color: transparent;
  text-shadow: none;
  -webkit-background-clip: text;
  background-clip: text;
}

.cuentas .letra.c {
  background-image: linear-gradient(180deg, #ffffff 22%, #e9eeef 48%, #b7c1c3 62%, #f4f6f6 78%);
  filter: drop-shadow(0 1px 0 #9aa4a6) drop-shadow(0 2px 0 #6f7a7c) drop-shadow(0 6px 8px rgb(0 0 0 / 0.65));
}

.claras .letra.c {
  background-image: linear-gradient(180deg, #7fe0ea 22%, #34aebc 46%, #1d7f8b 64%, #3fb5c3 80%);
  filter: drop-shadow(0 1px 0 #176670) drop-shadow(0 2px 0 #0f4a52) drop-shadow(0 6px 8px rgb(0 0 0 / 0.65));
}

/* Las dos C: van al centro y crecen; después giran juntas hasta quedar de canto (no se ven) */
.letra.c {
  --d: 420ms, 900ms, 300ms, 1ms;
  animation:
    letra-entra 420ms cubic-bezier(0.22, 1, 0.36, 1) 100ms both,
    c-al-centro 900ms cubic-bezier(0.65, 0, 0.35, 1) 1.15s forwards,
    c-gira 300ms cubic-bezier(0.55, 0, 0.9, 0.5) 2.15s forwards,
    c-se-va 1ms linear 2.45s forwards;
}

@keyframes c-al-centro {
  to {
    transform: translate(var(--dx, 0), var(--dy, 0)) scale(var(--s));
  }
}

@keyframes c-gira {
  from {
    transform: translate(var(--dx, 0), var(--dy, 0)) scale(var(--s)) perspective(600px) rotateY(0deg);
  }
  to {
    transform: translate(var(--dx, 0), var(--dy, 0)) scale(var(--s)) perspective(600px) rotateY(90deg);
  }
}

/* La S del logo: sigue el giro (aparece de canto y queda de frente), con un destello */
.s-sola {
  --d: 480ms, 100ms;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  animation:
    s-aparece 480ms cubic-bezier(0.2, 0.8, 0.3, 1) 2.45s both,
    c-se-va 100ms linear 3.45s forwards;
}

@keyframes s-aparece {
  from {
    opacity: 0;
    transform: perspective(600px) rotateY(-90deg) scale(0.94);
    filter: brightness(1.8);
  }
  15% {
    opacity: 1;
  }
  60% {
    filter: brightness(1.25);
  }
  to {
    transform: perspective(600px) rotateY(0deg) scale(1);
    filter: brightness(1);
  }
}

@keyframes c-se-va {
  to {
    opacity: 0;
  }
}

/* ---------- 4 y 5: el logo, por piezas (todas del mismo tamaño, una encima de otra) ---------- */
.logo {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
}

.logo img {
  position: absolute;
}

.marco,
.contenido,
.flecha {
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

/* La flecha sube desde abajo, cruzando la S */
.flecha {
  --d: 450ms, 120ms;
  animation:
    flecha-sube 450ms cubic-bezier(0.22, 1, 0.36, 1) 2.75s both,
    c-se-va 120ms linear 3.42s forwards;
}

@keyframes flecha-sube {
  from {
    opacity: 0;
    transform: translateY(55%);
  }
  30% {
    opacity: 1;
  }
}

/* La S del logo reemplaza a las dos C y destella */
.contenido {
  --d: 260ms, 700ms;
  animation:
    aparecer 260ms ease-out 3.15s both,
    destello 700ms ease-out 3.35s both;
}

@keyframes destello {
  35% {
    filter: brightness(1.35);
  }
}

/* Luz azul detrás de la S cuando destella */
.logo-brillo {
  --d: 750ms;
  position: absolute;
  top: 18%;
  right: 22%;
  bottom: 14%;
  left: 22%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(43 159 174 / 0.75), transparent);
  opacity: 0;
  animation: pulso var(--d) ease-out 3.35s both;
}

@keyframes pulso {
  35% {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

/* El marco aparece alrededor de la S, justo antes de las monedas */
.marco {
  --d: 500ms;
  animation: marco-aparece var(--d) cubic-bezier(0.22, 1, 0.36, 1) 3.7s both;
}

@keyframes marco-aparece {
  from {
    opacity: 0;
    transform: scale(0.86);
  }
}

/* ---------- 5: las monedas caen en su sitio (posiciones medidas sobre el logo) ---------- */
.moneda {
  --d: 480ms;
  animation: caer var(--d) cubic-bezier(0.5, 0, 0.75, 0) both;
}

.m1 {
  left: 53.43%;
  top: 9.97%;
  width: 12.76%;
  animation-delay: 3.85s;
}

.m2 {
  left: 54.39%;
  top: 21.45%;
  width: 8.13%;
  animation-delay: 3.97s;
}

.m3 {
  left: 58.05%;
  top: 27.67%;
  width: 9.57%;
  animation-delay: 4.09s;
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

/* ---------- 6: saludo, negocio y dato del día ---------- */
.lema {
  --d: 520ms;
  font-size: 1.05rem;
  color: rgb(255 255 255 / 0.85);
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 4.4s both;
}

.negocio {
  --d: 520ms;
  margin-top: 2px;
  font-size: 0.9rem;
  color: rgb(255 255 255 / 0.6);
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 4.52s both;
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
  animation: subir var(--d) cubic-bezier(0.22, 1, 0.36, 1) 4.7s both;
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

/* Pantallas grandes (tabletas y computadores): toda la animación más grande */
@media (min-width: 700px) and (min-height: 640px) {
  .centro {
    transform: scale(1.45);
  }
}

/* Celulares angostos: el nombre un poco más pequeño (y las C crecen un poco más para formar la S) */
@media (max-width: 360px) {
  .nombre {
    font-size: 2.6rem;
  }

  .escena {
    --s: 1.75;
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
