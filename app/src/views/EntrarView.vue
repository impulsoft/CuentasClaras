<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  IconAlertTriangle,
  IconCalendarCheck,
  IconCamera,
  IconChevronRight,
  IconCircleCheck,
  IconCloudCheck,
  IconDeviceMobileDown,
  IconEye,
  IconEyeOff,
  IconLock,
  IconMail,
  IconSettings,
  IconShieldLock,
  IconUser,
  IconUsers,
} from '@tabler/icons-vue'
import HojaInferior from '../components/HojaInferior.vue'
import { enCelular, instalar, sePuedeInstalar } from '../instalar'
import { useDialogoStore } from '../stores/dialogo'
import { useSesionStore } from '../stores/sesion'
import { ErrorApi, pedir } from '../api'

// Botón "Instalar la app" (PWA): solo sale si el navegador la puede instalar y aún no está instalada
const dialogo = useDialogoStore()
async function instalarApp() {
  if ((await instalar()) === 'instalada') dialogo.avisar('Listo: la app quedó instalada')
}

const sesion = useSesionStore()
const router = useRouter()

const usuario = ref('')
const contrasena = ref('')
const verContrasena = ref(false)
const error = ref('')
const listo = ref('')

/*
 * "¿Olvidó su contraseña?", dos formas en la misma ventana:
 * - por correo (la principal): le llega un enlace para poner una contraseña nueva. Sirve para
 *   el admin y los dueños que tengan correo registrado.
 * - con el código de recuperación que el admin creó en Cuenta.
 * Si no tiene correo ni código, el administrador le da una contraseña temporal.
 */
const recuperando = ref(false)
const modo = ref<'correo' | 'codigo'>('correo')
const recuperar = reactive({ usuario: '', codigo: '', nueva: '' })
const erroresRecuperar = ref<ErrorApi | null>(null)
const enviandoRecuperar = ref(false)
const enlaceEnviado = ref('')

function abrirRecuperar() {
  Object.assign(recuperar, { usuario: usuario.value, codigo: '', nueva: '' })
  modo.value = 'correo'
  enlaceEnviado.value = ''
  erroresRecuperar.value = null
  recuperando.value = true
}

function cambiarModo(nuevo: 'correo' | 'codigo') {
  modo.value = nuevo
  enlaceEnviado.value = ''
  erroresRecuperar.value = null
}

const errorDe = (e: unknown) =>
  e instanceof ErrorApi ? (e.sinConexion ? new ErrorApi('Para esto necesita internet.', 0) : e) : new ErrorApi('Ocurrió un error. Intente de nuevo.', 500)

async function enviarRecuperar() {
  if (enlaceEnviado.value) {
    recuperando.value = false
    return
  }
  erroresRecuperar.value = null
  enviandoRecuperar.value = true
  try {
    if (modo.value === 'correo') {
      const respuesta = await pedir<{ mensaje: string }>('/recuperar/enlace', { metodo: 'POST', cuerpo: { usuario: recuperar.usuario } })
      enlaceEnviado.value = respuesta.mensaje
    } else {
      const respuesta = await pedir<{ mensaje: string }>('/recuperar', { metodo: 'POST', cuerpo: { ...recuperar } })
      usuario.value = recuperar.usuario
      contrasena.value = ''
      error.value = ''
      listo.value = respuesta.mensaje
      recuperando.value = false
    }
  } catch (e) {
    erroresRecuperar.value = errorDe(e)
  } finally {
    enviandoRecuperar.value = false
  }
}
const enviando = ref(false)

// RF-01: el primer ingreso en cada dispositivo necesita internet
async function entrar() {
  error.value = ''
  enviando.value = true
  try {
    await sesion.iniciar(usuario.value, contrasena.value)
    router.replace('/')
  } catch (e) {
    if (e instanceof ErrorApi) {
      error.value = e.sinConexion
        ? 'Para entrar por primera vez en este celular necesita internet.'
        : (e.de('usuario') ?? e.message)
    } else {
      error.value = 'Ocurrió un error. Intente de nuevo.'
    }
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="entrada">
    <!-- Marca: arriba en el celular; en el computador, el panel de la izquierda con lo que hace la app -->
    <aside class="marca">
      <!-- Discreto: abre "Recuperar la contraseña" (lo mismo que el enlace debajo de "Entrar") -->
      <button type="button" class="ajustes" aria-label="Recuperar la contraseña" @click="abrirRecuperar">
        <IconSettings :size="22" aria-hidden="true" />
      </button>
      <div class="marca-contenido">
        <img class="logo" src="/marca/logo.png" alt="" aria-hidden="true" />
        <h1>Cuentas Claras</h1>
        <p class="lema">Su cuaderno de caja, ahora en el celular.</p>
        <ul class="beneficios">
          <li>
            <span class="beneficio-icono" aria-hidden="true"><IconCalendarCheck :size="22" /></span>
            <span><strong>El cierre del día en minutos</strong>Base, efectivo y pagos, todo cuadrado.</span>
          </li>
          <li>
            <span class="beneficio-icono" aria-hidden="true"><IconCamera :size="22" /></span>
            <span><strong>Pagos Nequi con una foto</strong>La app lee el comprobante por usted.</span>
          </li>
          <li>
            <span class="beneficio-icono" aria-hidden="true"><IconUsers :size="22" /></span>
            <span><strong>Fiados y deudores al día</strong>Sepa quién le debe y cuándo le paga.</span>
          </li>
        </ul>
      </div>
      <!-- Escena en 3D que flota: el cierre del día, un pago Nequi y una moneda (solo en pantallas anchas) -->
      <div class="escena" aria-hidden="true">
        <div class="escena-giro">
          <div class="pieza pieza-cierre">
            <span class="pieza-titulo">Cierre de hoy</span>
            <strong class="pieza-valor">$230.000</strong>
            <span class="pieza-barra"><i class="efectivo" /><i class="nequi" /></span>
            <span class="pieza-nota"><i class="punto efectivo" />Efectivo $187.000</span>
            <span class="pieza-nota"><i class="punto nequi" />Nequi $43.000</span>
          </div>
          <div class="pieza pieza-nequi">
            <span class="pieza-titulo">Pago Nequi</span>
            <strong>+ $43.000</strong>
          </div>
          <div class="pieza pieza-fiado">
            <span class="pieza-titulo">Abonó Carlos P.</span>
            <strong>$20.000</strong>
          </div>
          <div class="pieza moneda"><span>$</span></div>
        </div>
      </div>
      <p class="lema-movil">Su cuaderno de caja, ahora en el celular.</p>
      <p class="pie"><IconCloudCheck :size="18" aria-hidden="true" /> Funciona sin internet y se guarda solo.</p>
    </aside>

    <main class="lado-formulario">
      <div class="caja">
        <form class="tarjeta formulario" @submit.prevent="entrar">
          <div class="saludo">
            <h2>Bienvenido</h2>
            <p class="suave">Entre con el usuario y la contraseña que le dio el administrador.</p>
          </div>

          <label class="campo">
            Usuario
            <span class="control">
              <IconUser class="icono" :size="22" aria-hidden="true" />
              <input v-model="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ej.: tienda.jose" required />
            </span>
          </label>

          <label class="campo">
            Contraseña
            <span class="control">
              <IconLock class="icono" :size="22" aria-hidden="true" />
              <input
                v-model="contrasena"
                class="con-boton"
                :type="verContrasena ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="Su contraseña"
                required
              />
              <button
                type="button"
                class="ver"
                :aria-label="verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="verContrasena = !verContrasena"
              >
                <IconEyeOff v-if="verContrasena" :size="22" />
                <IconEye v-else :size="22" />
              </button>
            </span>
          </label>

          <!-- La sesión se cerró sola (venció, se cerró desde otro lado o por tiempo sin uso) -->
          <p v-if="sesion.aviso && !error && !listo" class="mensaje aviso" role="status">
            <IconShieldLock :size="20" aria-hidden="true" />{{ sesion.aviso }}
          </p>
          <p v-if="listo && !error" class="mensaje exito" role="status"><IconCircleCheck :size="20" aria-hidden="true" />{{ listo }}</p>
          <p v-if="error" class="mensaje error" role="alert">
            <IconAlertTriangle :size="20" aria-hidden="true" />
            {{ error }}
          </p>

          <button class="boton entrar" :disabled="enviando">{{ enviando ? 'Entrando…' : 'Entrar' }}</button>
        </form>

        <p class="ayuda">
          <button type="button" class="boton-texto" @click="abrirRecuperar">¿Olvidó su contraseña?</button>
        </p>

        <!-- Acceso directo para instalar la app (PWA) -->
        <button v-if="sePuedeInstalar" type="button" class="instalar" @click="instalarApp">
          <span class="instalar-icono" aria-hidden="true"><IconDeviceMobileDown :size="24" /></span>
          <strong class="instalar-titulo">Instalar la app</strong>
          <span class="instalar-texto">{{ enCelular ? 'Ábrala desde la pantalla de inicio, como cualquier aplicación.' : 'Ábrala desde el escritorio, sin buscar la página.' }}</span>
          <IconChevronRight class="instalar-flecha" :size="20" aria-hidden="true" />
        </button>

        <!-- Celular: lo que hace la app, debajo del formulario -->
        <ul class="beneficios-movil">
          <li>
            <span class="beneficio-icono-movil" aria-hidden="true"><IconCalendarCheck :size="20" /></span>
            Cierre del día
          </li>
          <li>
            <span class="beneficio-icono-movil" aria-hidden="true"><IconCamera :size="20" /></span>
            Nequi con foto
          </li>
          <li>
            <span class="beneficio-icono-movil" aria-hidden="true"><IconUsers :size="20" /></span>
            Fiados al día
          </li>
        </ul>
        <p class="pie-movil"><IconCloudCheck :size="16" aria-hidden="true" /> Funciona sin internet y se guarda solo.</p>
      </div>
    </main>

    <HojaInferior :abierta="recuperando" titulo="Recuperar la contraseña" @cerrar="recuperando = false" @enviar="enviarRecuperar">
      <!-- Enlace enviado: qué hacer ahora -->
      <template v-if="enlaceEnviado">
        <p class="enviado">
          <span class="icono-correo" aria-hidden="true"><IconMail :size="26" /></span>
          <span>{{ enlaceEnviado }}</span>
        </p>
        <p class="suave pequeno">El enlace vence en 30 minutos. Si no tiene un correo registrado, pídale al administrador una contraseña temporal.</p>
      </template>

      <template v-else>
        <p v-if="modo === 'correo'" class="suave pequeno">Escriba su usuario. Le enviaremos a su correo un enlace para poner una contraseña nueva.</p>
        <p v-else class="suave pequeno">Para administradores: escriba el código que guardó (lo creó en Cuenta) y una contraseña nueva.</p>

        <label class="campo">
          Usuario
          <span class="control">
            <IconUser class="icono" :size="22" aria-hidden="true" />
            <input v-model="recuperar.usuario" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ej.: tienda.jose" />
          </span>
          <span v-if="erroresRecuperar?.de('usuario')" class="error">{{ erroresRecuperar.de('usuario') }}</span>
        </label>

        <template v-if="modo === 'codigo'">
          <label class="campo">
            Código de recuperación
            <span class="control">
              <input v-model="recuperar.codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej.: K7M2-9QXP-4HTR" />
            </span>
            <span v-if="erroresRecuperar?.de('codigo')" class="error">{{ erroresRecuperar.de('codigo') }}</span>
          </label>
          <label class="campo">
            Contraseña nueva
            <span class="control">
              <input v-model="recuperar.nueva" type="password" autocomplete="new-password" placeholder="Mínimo 8 letras o números" />
            </span>
            <span v-if="erroresRecuperar?.de('nueva')" class="error">{{ erroresRecuperar.de('nueva') }}</span>
          </label>
        </template>

        <p v-if="erroresRecuperar && Object.keys(erroresRecuperar.errores).length === 0" class="mensaje error" role="alert">
          <IconAlertTriangle :size="20" aria-hidden="true" />{{ erroresRecuperar.message }}
        </p>

        <button v-if="modo === 'correo'" type="button" class="boton-texto otro-modo" @click="cambiarModo('codigo')">Tengo un código de recuperación</button>
        <button v-else type="button" class="boton-texto otro-modo" @click="cambiarModo('correo')">Mejor, enviarme un enlace al correo</button>
      </template>

      <template #acciones>
        <button v-if="enlaceEnviado" class="boton">Entendido</button>
        <template v-else>
          <button type="button" class="boton secundario" @click="recuperando = false">Cancelar</button>
          <button class="boton" :disabled="enviandoRecuperar">
            {{ enviandoRecuperar ? 'Enviando…' : modo === 'correo' ? 'Enviar enlace' : 'Guardar' }}
          </button>
        </template>
      </template>
    </HojaInferior>
  </div>
</template>

<style scoped>
/*
 * Celular: la marca arriba (verde) y la tarjeta encima. Computador (900 px o más): dos columnas,
 * la marca con lo que hace la app a la izquierda y el formulario a la derecha.
 * Sin "gap" en flex (Android 7): las separaciones van con márgenes.
 */
.entrada {
  min-height: 100vh;
}

/* ---------- Marca ---------- */
.marca {
  position: relative;
  overflow: hidden;
  padding: 40px 24px 80px;
  padding-top: max(40px, env(safe-area-inset-top));
  text-align: center;
  color: #ffffff;
  /* Fondo dibujado (sin fotos: no pesa y funciona sin internet): brillos de luz y un patrón de puntos */
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 15% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(circle at 100% 100%, rgb(4 52 44 / 0.7), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.1) 1px, transparent 1.6px);
  background-size: auto, auto, 22px 22px;
}

.marca-contenido {
  position: relative;
  display: grid;
  justify-items: center;
}

.logo {
  width: 64px;
  height: 64px;
  display: grid;
  place-items: center;
  margin-bottom: 14px;
  border-radius: 22%; /* el logo es un cuadro redondeado: se recorta lo negro de las esquinas */
  object-fit: cover;
  box-shadow: 0 12px 24px rgb(0 0 0 / 0.35);
  animation: inclinar-logo 7s ease-in-out infinite;
}

@keyframes inclinar-logo {
  0%,
  100% {
    transform: perspective(400px) rotateX(10deg) rotateY(-16deg) translateY(0);
  }
  50% {
    transform: perspective(400px) rotateX(-6deg) rotateY(16deg) translateY(-5px);
  }
}

.marca h1 {
  font-size: 1.75rem;
  letter-spacing: -0.03em;
}

.lema {
  margin-top: 4px;
  color: rgb(255 255 255 / 0.8);
}

/* Lo que hace la app y el pie: solo en el computador */
.beneficios,
.pie {
  display: none;
}

/* Rueda de ajustes arriba a la derecha, poco llamativa */
.ajustes {
  position: absolute;
  z-index: 1;
  top: 12px;
  top: max(12px, env(safe-area-inset-top));
  right: 12px;
  width: 44px;
  height: 44px;
  padding: 0;
  display: grid;
  place-items: center;
  color: rgb(255 255 255 / 0.45);
  background: none;
  border: none;
  border-radius: 50%;
  cursor: pointer;
}

.ajustes:hover,
.ajustes:active {
  color: rgb(255 255 255 / 0.8);
  background: rgb(255 255 255 / 0.1);
}

/* ---------- Escena en 3D (solo en pantallas anchas) ---------- */
.escena {
  display: none;
}

@media (min-width: 1360px) {
  /* Más espacio para el panel verde: el texto a la izquierda y la escena a la derecha */
  .entrada {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr) !important;
  }

  .marca-contenido {
    max-width: 400px !important;
  }

  .escena {
    display: block;
    position: absolute;
    top: 50%;
    right: 9%;
    width: 280px;
    height: 330px;
    margin-top: -165px;
    perspective: 1000px;
  }
}

/* Toda la escena se inclina despacio de un lado al otro */
.escena-giro {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  animation: girar-escena 12s ease-in-out infinite alternate;
}

@keyframes girar-escena {
  from {
    transform: rotateX(16deg) rotateY(-26deg);
  }
  to {
    transform: rotateX(8deg) rotateY(-6deg);
  }
}

/* Cada pieza flota a su propia distancia (translateZ) y a su propio ritmo */
.pieza {
  position: absolute;
  display: grid;
  color: var(--sobre-blanco);
  background: #ffffff;
  border-radius: 16px;
  box-shadow: 0 18px 40px rgb(4 30 24 / 0.35);
  will-change: transform;
  /* Siempre blancas (también en modo oscuro): su letra no cambia */
  --texto: #000000;
  --texto-suave: #4a5759;
}

.pieza-titulo {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--texto-suave);
}

.pieza-cierre {
  top: 40px;
  left: 0;
  width: 230px;
  padding: 18px 18px 16px;
  animation: flotar-cierre 6s ease-in-out infinite;
}

@keyframes flotar-cierre {
  0%,
  100% {
    transform: translate3d(0, 0, 40px);
  }
  50% {
    transform: translate3d(0, -10px, 40px);
  }
}

.pieza-valor {
  margin: 2px 0 10px;
  font-size: 1.7rem;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.pieza-barra {
  display: flex;
  height: 7px;
  margin-bottom: 10px;
  overflow: hidden;
  border-radius: 4px;
}

.pieza-barra .efectivo {
  width: 81%;
  background: var(--medio-efectivo);
}

.pieza-barra .nequi {
  width: 19%;
  margin-left: 2px;
  background: var(--medio-nequi);
}

.pieza-nota {
  display: flex;
  align-items: center;
  font-size: 0.78rem;
  line-height: 1.7;
  color: var(--texto-suave);
}

.pieza-nota .punto {
  width: 8px;
  height: 8px;
  margin-right: 7px;
  border-radius: 2px;
}

.punto.efectivo {
  background: var(--medio-efectivo);
}

.punto.nequi {
  background: var(--medio-nequi);
}

.pieza-nequi {
  top: 0;
  right: -30px;
  padding: 12px 16px;
  color: #ffffff;
  background: #5b52c7;
  animation: flotar-nequi 5s ease-in-out infinite;
}

.pieza-nequi .pieza-titulo {
  color: rgb(255 255 255 / 0.8);
}

@keyframes flotar-nequi {
  0%,
  100% {
    transform: translate3d(0, 0, 110px);
  }
  50% {
    transform: translate3d(0, 8px, 110px);
  }
}

.pieza-fiado {
  bottom: 10px;
  right: -40px;
  padding: 12px 16px;
  animation: flotar-fiado 7s ease-in-out infinite;
}

@keyframes flotar-fiado {
  0%,
  100% {
    transform: translate3d(0, 0, 80px);
  }
  50% {
    transform: translate3d(0, -12px, 80px);
  }
}

/* Moneda que gira sobre sí misma */
.moneda {
  bottom: 30px;
  left: -26px;
  width: 64px;
  height: 64px;
  place-items: center;
  font-size: 1.6rem;
  font-weight: 700;
  color: #3d2f0e;
  background: #c5a35d;
  border-radius: 50%;
  box-shadow: inset 0 0 0 5px #a8873f, 0 14px 30px rgb(4 30 24 / 0.35);
  animation: girar-moneda 5s linear infinite;
}

@keyframes girar-moneda {
  from {
    transform: translate3d(0, 0, 130px) rotateY(0deg);
  }
  to {
    transform: translate3d(0, 0, 130px) rotateY(360deg);
  }
}

/*
 * Con "reducir movimiento" (por ejemplo, Windows con los efectos de animación apagados) la regla
 * general de style.css las detiene. Estas son lentas y suaves, sin parpadeos ni saltos, así que
 * siguen, solo que más despacio (como el panel del día, PanelLateral.vue).
 */
@media (prefers-reduced-motion: reduce) {
  .logo.logo {
    animation-duration: 10s !important;
  }

  .escena-giro.escena-giro {
    animation-duration: 20s !important;
  }

  .pieza-cierre.pieza-cierre {
    animation-duration: 9s !important;
  }

  .pieza-nequi.pieza-nequi {
    animation-duration: 8s !important;
  }

  .pieza-fiado.pieza-fiado {
    animation-duration: 10s !important;
  }

  .moneda.moneda {
    animation-duration: 9s !important;
  }
}

/* ---------- Formulario ---------- */
.lado-formulario {
  position: relative;
  margin-top: -52px;
  padding: 0 16px 40px;
}

.caja {
  max-width: 440px;
  margin: 0 auto;
}

.formulario {
  padding: 24px 20px;
  box-shadow: 0 1px 2px rgb(16 24 20 / 0.04), 0 12px 32px rgb(16 24 20 / 0.08);
}

.saludo {
  display: grid;
  gap: 4px;
  margin-bottom: 2px;
}

.saludo h2 {
  font-size: 1.4rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.saludo p {
  font-size: 0.95rem;
}

.entrar {
  width: 100%;
  margin-top: 4px;
}

.ayuda {
  margin-top: 12px;
  text-align: center;
}

.ayuda .boton-texto {
  font-size: 0.95rem;
}

/* Tarjetita "Instalar la app". El botón no es contenedor flex (Android 7): ícono y flecha con posición absoluta */
.instalar {
  position: relative;
  display: block;
  width: 100%;
  min-height: 72px;
  margin-top: 18px;
  padding: 14px 40px 14px 72px;
  font: inherit;
  text-align: left;
  color: var(--texto);
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  cursor: pointer;
  transition-property: border-color, transform;
  transition-duration: 150ms;
}

.instalar:hover {
  border-color: var(--primario-200);
}

.instalar:active {
  transform: scale(0.98);
}

.instalar-icono {
  position: absolute;
  left: 14px;
  top: 50%;
  width: 44px;
  height: 44px;
  margin-top: -22px;
  display: grid;
  place-items: center;
  color: var(--boton-texto);
  background: var(--boton-fondo);
  border-radius: 13px;
}

.instalar-titulo {
  display: block;
  font-weight: 700;
}

.instalar-texto {
  display: block;
  font-size: 0.85rem;
  line-height: 1.35;
  color: var(--texto-suave);
}

.instalar-flecha {
  position: absolute;
  right: 14px;
  top: 50%;
  margin-top: -10px;
  color: var(--texto-tenue);
}

/* ---------- Celular (hasta 899 px) ---------- */
.lema-movil,
.beneficios-movil,
.pie-movil {
  display: none;
}

@media (max-width: 899px) {
  .marca {
    padding: 14px 16px 72px;
    padding-top: max(14px, env(safe-area-inset-top));
  }

  /* Barra pequeña: logo y nombre a la izquierda, la rueda a la derecha */
  .marca-contenido {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding-right: 44px;
  }

  .logo {
    width: 40px;
    height: 40px;
    flex: none;
    margin: 0 10px 0 0;
    border-radius: 12px;
    animation: none;
  }

  .marca h1 {
    font-size: 1.15rem;
    letter-spacing: -0.02em;
  }

  .lema {
    display: none;
  }

  .ajustes {
    top: 14px;
    top: max(14px, env(safe-area-inset-top));
  }

  /* La escena 3D del computador, en pequeño: se escala desde arriba al centro */
  .escena {
    display: block;
    position: relative;
    width: 280px;
    height: 330px;
    margin: 14px auto -110px;
    perspective: 1000px;
    transform: scale(0.64);
    transform-origin: top center;
  }

  .lema-movil {
    position: relative;
    display: block;
    text-align: center;
    font-size: 0.98rem;
    color: rgb(255 255 255 / 0.85);
  }

  /* Beneficios: tres tarjetitas en una fila */
  .beneficios-movil {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    list-style: none;
    margin: 20px 0 0;
    padding: 0;
  }

  .beneficios-movil li {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 12px 6px;
    text-align: center;
    font-size: 0.78rem;
    font-weight: 600;
    line-height: 1.25;
    color: var(--texto-suave);
    background: var(--superficie);
    border: 1px solid var(--linea);
    border-radius: 14px;
  }

  .beneficio-icono-movil {
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 11px;
    color: var(--primario-700);
    background: var(--primario-50);
  }

  .pie-movil {
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: 16px;
    font-size: 0.82rem;
    color: var(--texto-tenue);
  }

  .pie-movil svg {
    margin-right: 6px;
    color: var(--primario-600);
  }
}

/* Celulares angostos (360 px o menos): la escena más pequeña para que el formulario se vea pronto */
@media (max-width: 360px) {
  .escena {
    margin: 8px auto -150px;
    transform: scale(0.52);
  }

  .lema-movil {
    font-size: 0.9rem;
  }

  .marca {
    padding-bottom: 66px;
  }
}

/* ---------- Computador: dos columnas ---------- */
@media (min-width: 900px) {
  .entrada {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  }

  .marca {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 100vh;
    padding: 56px 56px 40px;
    text-align: left;
  }

  .marca-contenido {
    justify-items: start;
    margin: auto 0;
    max-width: 440px;
  }

  .marca h1 {
    font-size: 2.4rem;
  }

  .lema {
    font-size: 1.1rem;
  }

  .beneficios {
    display: block;
    list-style: none;
    margin: 40px 0 0;
    padding: 0;
  }

  .beneficios li {
    display: flex;
    align-items: flex-start;
    margin-bottom: 22px;
  }

  .beneficios strong {
    display: block;
    font-weight: 600;
  }

  .beneficios li > span:last-child {
    color: rgb(255 255 255 / 0.75);
    font-size: 0.95rem;
  }

  .beneficios li > span:last-child strong {
    color: #ffffff;
    font-size: 1rem;
  }

  .beneficio-icono {
    width: 42px;
    height: 42px;
    flex: none;
    margin-right: 14px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: rgb(255 255 255 / 0.12);
  }

  .pie {
    position: relative;
    display: flex;
    align-items: center;
    font-size: 0.88rem;
    color: rgb(255 255 255 / 0.7);
  }

  .pie svg {
    margin-right: 8px;
  }

  .lado-formulario {
    display: grid;
    place-items: center;
    margin-top: 0;
    padding: 48px;
  }

  .caja {
    width: 100%;
    max-width: 420px;
  }

  /* En el computador el formulario va sobre el fondo, sin tarjeta: más limpio */
  .formulario {
    padding: 0;
    background: none;
    border: none;
    box-shadow: none;
  }

  .saludo h2 {
    font-size: 1.8rem;
  }

  .ayuda {
    margin-top: 16px;
  }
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

.ver:hover {
  background: var(--superficie-suave);
}

/* Espacio para el botón del ojo (con una clase y no con :has, que los WebViews viejos no tienen, RNF-03) */
.control input.con-boton {
  padding-right: 52px;
}

.otro-modo {
  justify-self: center;
  font-size: 0.92rem;
}

/* Enlace enviado: ícono de correo y el mensaje. Sin "gap" en flex (Android 7) */
.enviado {
  display: flex;
  align-items: flex-start;
  font-weight: 500;
}

.icono-correo {
  width: 48px;
  height: 48px;
  flex: none;
  margin-right: 14px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  color: var(--primario-700);
  background: var(--primario-50);
}
</style>
