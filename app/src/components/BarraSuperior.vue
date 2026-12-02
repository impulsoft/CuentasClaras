<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Capacitor } from '@capacitor/core'
import {
  IconBell,
  IconBuildingStore,
  IconCamera,
  IconDeviceMobileDown,
  IconFaceId,
  IconFingerprint,
  IconKey,
  IconLifebuoy,
  IconLock,
  IconLogout,
  IconMoon,
  IconShieldCheck,
  IconSun,
  IconUserCircle,
  IconVolume,
} from '@tabler/icons-vue'
import HojaInferior from './HojaInferior.vue'
import ListaSesiones from './ListaSesiones.vue'
import { useSesionStore } from '../stores/sesion'
import { useDialogoStore } from '../stores/dialogo'
import { useSincronizacionStore } from '../stores/sincronizacion'
import { useComprobantesStore } from '../stores/comprobantes'
import { CIERRES_PARA_APRENDER, guardarAjuste, horaAntes, horaDelCierre, leerAjuste, programarRecordatorios, textoHora, type HoraDelCierre } from '../recordatorio'
import { useAdminApi } from '../admin'
import { fechaCorta } from '../calculos'
import { enCelular, instalar, sePuedeInstalar } from '../instalar'
import { guardarSonido, sonarBienvenida, sonidoActivo } from '../sonido'
import { alternarTema, escogerTema, oscuroActivo, temaEscogido, type Tema } from '../tema'
import { useBloqueoStore } from '../stores/bloqueo'
import { activarDesbloqueo, desbloqueoDisponible, type MetodoDesbloqueo } from '../huella'
import { cambiarHuella, usaHuella } from '../pin'
import { cerrarMisOtrasSesiones, misSesiones, type SesionAbierta } from '../sesiones'

// Barra verde de arriba: el negocio y el botón "Cuenta" (cambiar contraseña, RF-47, y salir, RF-02)
const props = defineProps<{ titulo: string; admin?: boolean }>()
const emit = defineEmits<{ salir: [] }>()
const sesion = useSesionStore()
const dialogo = useDialogoStore()
const router = useRouter()
const abierta = ref(false)

// Recordatorio diario del cierre: solo para el dueño y en la APK (el navegador no deja programar avisos)
const conRecordatorio = !props.admin && Capacitor.isNativePlatform()
const recordatorio = reactive(leerAjuste())
// Hora fija del cierre: de 12:00 m. a 11:30 p. m., cada media hora (lo normal es "Automático")
const HORAS = Array.from({ length: 24 }, (_, i) => {
  const minutos = 12 * 60 + i * 30
  const valor = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
  return { valor, texto: textoHora(valor) }
})
// A qué hora salen los avisos (aprendida o fija), para explicarlo debajo
const horaAvisos = ref<HoraDelCierre | null>(null)
const explicacionAvisos = computed(() => {
  const h = horaAvisos.value
  if (!h) return ''
  // Las horas ya terminan en "m." ("8:40 p. m."): las frases no llevan otro punto al final
  const avisos = `le avisamos a las ${textoHora(horaAntes(h.hora))} y otra vez a las ${textoHora(h.hora)}`
  if (h.origen === 'aprendida') return `Usted suele hacer el cierre a las ${textoHora(h.hora)}. Por eso ${avisos}`
  if (h.origen === 'por_defecto')
    return `La app está aprendiendo a qué hora hace el cierre (lo sabrá después de ${CIERRES_PARA_APRENDER} cierres). Mientras tanto ${avisos}`
  return `Le avisamos a las ${textoHora(horaAntes(h.hora))} (15 minutos antes) y otra vez a las ${textoHora(h.hora)}`
})
async function leerHoraAvisos() {
  horaAvisos.value = conRecordatorio ? await horaDelCierre({ ...recordatorio }) : null
}

// PIN y huella (o cara) del dueño (src/pin.ts, src/huella.ts): cambiar el PIN y prender o apagar la huella
const bloqueo = useBloqueoStore()
const metodo = ref<MetodoDesbloqueo | null>(null) // null: este celular no tiene huella ni cara
const huella = ref(usaHuella())
onMounted(async () => {
  if (!props.admin) metodo.value = await desbloqueoDisponible()
})

function cambiarPin() {
  abierta.value = false
  bloqueo.cambiarPin()
}

async function cambiarUsoHuella() {
  const nombre = metodo.value?.nombre ?? 'su huella'
  if (!huella.value) {
    cambiarHuella(false)
    return dialogo.avisar(`Ya no entra con ${nombre}: solo con el PIN`)
  }
  // Para prenderla, primero se comprueba que el celular sí reconoce al dueño
  if (await activarDesbloqueo(sesion.usuario!)) {
    dialogo.avisar(`Listo: puede entrar con ${nombre}`)
  } else {
    huella.value = false
    dialogo.avisar('No se pudo comprobar. Intente de nuevo.')
  }
}

// Dónde está abierta la cuenta (se trae al abrir "Mi cuenta"; sin internet no se muestra)
const sesiones = ref<SesionAbierta[] | null>(null)
watch(abierta, async (siAbierta) => {
  if (!siAbierta) return
  // La barra se carga antes de que el dueño cree su PIN y prenda la huella: se vuelve a leer aquí
  huella.value = usaHuella()
  void leerHoraAvisos() // la hora aprendida cambia con cada cierre
  try {
    sesiones.value = await misSesiones(sesion.token)
  } catch {
    sesiones.value = null
  }
})

async function cerrarOtras() {
  const otras = (sesiones.value ?? []).filter((s) => !s.esta).length
  const confirmo = await dialogo.confirmar({
    titulo: '¿Cerrar la sesión en los otros dispositivos?',
    mensaje: `Se cierra en ${otras === 1 ? 'el otro dispositivo' : `los otros ${otras} dispositivos`}. Aquí sigue abierta. Úselo si perdió un celular o entró en un equipo ajeno.`,
    aceptar: 'Cerrar en los otros',
    cancelar: 'Cancelar',
    peligro: true,
  })
  if (!confirmo) return
  try {
    await cerrarMisOtrasSesiones(sesion.token)
    sesiones.value = (sesiones.value ?? []).filter((s) => s.esta)
    dialogo.avisar('Sesión cerrada en los otros dispositivos')
  } catch {
    dialogo.avisar('No se pudo. Revise la conexión.')
  }
}

// Apariencia: automático (como el celular), claro u oscuro
const TEMAS: { valor: Tema; texto: string }[] = [
  { valor: 'auto', texto: 'Automático' },
  { valor: 'claro', texto: 'Claro' },
  { valor: 'oscuro', texto: 'Oscuro' },
]

// Sonido al abrir la app: apagado de entrada; al prenderlo suena un pedazo para probarlo
const sonido = ref(sonidoActivo())
function cambiarSonido() {
  guardarSonido(sonido.value)
  if (sonido.value) void sonarBienvenida(performance.now(), 3.3) // el brillo y las monedas
  dialogo.avisar(sonido.value ? 'Sonido al abrir la app prendido' : 'Sonido al abrir la app apagado')
}

/*
 * Acceso directo a la cámara para un pago Nequi (RF-17), desde cualquier pantalla del dueño: la
 * foto sigue el mismo camino que "Pago Nequi > Tomar foto" (la ventana del pago se abre de una vez
 * y los datos aparecen al leerla). No sale para el admin ni si el negocio solo puede consultar.
 */
const sync = useSincronizacionStore()
const comprobantes = useComprobantesStore()
const entradaCamara = ref<HTMLInputElement | null>(null)

async function alTomarFoto(evento: Event) {
  const entrada = evento.target as HTMLInputElement
  const archivo = entrada.files?.[0]
  entrada.value = '' // para poder tomar otra foto después
  if (archivo) await comprobantes.agregar('foto', archivo)
}

async function cambiarRecordatorio() {
  guardarAjuste({ ...recordatorio })
  await programarRecordatorios()
  await leerHoraAvisos()
  const h = horaAvisos.value
  dialogo.avisar(recordatorio.activo && h ? `Le recordaremos el cierre a las ${textoHora(horaAntes(h.hora))}` : 'Recordatorio apagado')
}

/*
 * Código de recuperación del admin: si olvida la contraseña, en la pantalla de entrar usa este
 * código y pone una nueva, sin ayuda de nadie. Se muestra una sola vez; uno nuevo anula el anterior.
 */
const codigoCreadoEl = computed(() => sesion.usuario?.codigo_recuperacion_en ?? null)
const codigo = ref<string | null>(null)

async function crearCodigo() {
  if (codigoCreadoEl.value) {
    const confirmo = await dialogo.confirmar({
      titulo: '¿Crear un código nuevo?',
      mensaje: 'El código que tiene guardado dejará de servir. Guarde el nuevo en su lugar.',
      aceptar: 'Crear código nuevo',
      cancelar: 'Cancelar',
    })
    if (!confirmo) return
  }
  try {
    codigo.value = (await useAdminApi().crearCodigo()).codigo
    abierta.value = false
    await sesion.actualizar() // para que aquí diga desde cuándo lo tiene
  } catch {
    dialogo.avisar('No se pudo crear el código. Revise la conexión.')
  }
}

function cambiarContrasena() {
  abierta.value = false
  router.push({ name: 'contrasena' })
}

// Instalar la app (PWA): se cierra "Mi cuenta" para que se vea la ventana del navegador o los pasos del iPhone
async function instalarApp() {
  abierta.value = false
  if ((await instalar()) === 'instalada') dialogo.avisar('Listo: la app quedó instalada')
}

function salir() {
  abierta.value = false
  emit('salir')
}

// El panel del admin lo usa para el aviso "Cree su código de recuperación"
defineExpose({ crearCodigo })
</script>

<template>
  <header class="barra">
    <div class="contenido">
      <span class="logo" aria-hidden="true">
        <IconShieldCheck v-if="admin" :size="24" :stroke-width="2" />
        <IconBuildingStore v-else :size="24" :stroke-width="2" />
      </span>
      <div class="textos">
        <h1>{{ titulo }}</h1>
        <slot />
      </div>
      <!-- Acceso rápido: cambiar entre oscuro y claro (también se escoge en Mi cuenta > Apariencia) -->
      <button class="salir" :aria-label="oscuroActivo ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'" @click="alternarTema">
        <IconSun v-if="oscuroActivo" :size="24" aria-hidden="true" />
        <IconMoon v-else :size="24" aria-hidden="true" />
        <span>{{ oscuroActivo ? 'Claro' : 'Oscuro' }}</span>
      </button>
      <template v-if="!admin && !sync.soloConsulta">
        <button class="salir" aria-label="Tomar foto de un pago Nequi" :disabled="comprobantes.leyendo" @click="entradaCamara?.click()">
          <IconCamera :size="24" aria-hidden="true" />
          <span>Nequi</span>
        </button>
        <input ref="entradaCamara" type="file" accept="image/*" capture="environment" hidden @change="alTomarFoto" />
      </template>
      <button class="salir" @click="abierta = true">
        <IconUserCircle :size="24" aria-hidden="true" />
        <span>Cuenta</span>
      </button>
    </div>
  </header>

  <HojaInferior :abierta="abierta" titulo="Mi cuenta" @cerrar="abierta = false">
    <div class="quien">
      <strong>{{ sesion.usuario?.nombre }}</strong>
      <span class="suave">Usuario: {{ sesion.usuario?.usuario }}</span>
    </div>
    <section v-if="conRecordatorio" class="recuadro recordatorio">
      <label class="casilla">
        <input v-model="recordatorio.activo" type="checkbox" @change="cambiarRecordatorio" />
        <span>
          <IconBell :size="20" aria-hidden="true" class="campana" />
          Recordarme hacer el cierre todos los días
        </span>
      </label>
      <label v-if="recordatorio.activo" class="campo">
        A qué hora hace el cierre
        <span class="control">
          <select v-model="recordatorio.hora" @change="cambiarRecordatorio">
            <option value="auto">Automático (según sus cierres)</option>
            <option v-for="h in HORAS" :key="h.valor" :value="h.valor">{{ h.texto }}</option>
          </select>
        </span>
      </label>
      <p v-if="recordatorio.activo" class="suave pequeno">
        {{ explicacionAvisos }} Si ya hizo el cierre ese día, no le llegan los avisos.
      </p>
    </section>
    <!-- Cómo entra a la app en este celular: PIN y huella o Face ID (src/stores/bloqueo.ts) -->
    <section v-if="!admin" class="recuadro recordatorio">
      <strong>Entrar a la app</strong>
      <p class="suave pequeno">
        Cada vez que abre la app entra con su PIN{{ huella && metodo ? ` o ${metodo.nombre}` : '' }}, sin escribir la contraseña.
      </p>
      <button type="button" class="boton secundario" @click="cambiarPin"><IconLock :size="22" aria-hidden="true" /> Cambiar mi PIN</button>
      <template v-if="metodo">
        <label class="casilla">
          <input v-model="huella" type="checkbox" @change="cambiarUsoHuella" />
          <span>
            <IconFaceId v-if="metodo.cara" :size="20" aria-hidden="true" class="campana" />
            <IconFingerprint v-else :size="20" aria-hidden="true" class="campana" />
            Entrar también con {{ metodo.nombre }}
          </span>
        </label>
        <p v-if="huella" class="suave pequeno">Para usar otro dedo u otra cara, agréguelo en los ajustes de seguridad del celular.</p>
      </template>
    </section>
    <section class="recuadro apariencia">
      <strong id="titulo-apariencia">Apariencia</strong>
      <div class="temas" role="radiogroup" aria-labelledby="titulo-apariencia">
        <button
          v-for="t in TEMAS"
          :key="t.valor"
          type="button"
          role="radio"
          class="tema"
          :class="{ activo: temaEscogido === t.valor }"
          :aria-checked="temaEscogido === t.valor"
          @click="escogerTema(t.valor)"
        >
          {{ t.texto }}
        </button>
      </div>
      <p class="suave pequeno">{{ temaEscogido === 'auto' ? 'Igual que su celular o computador.' : temaEscogido === 'oscuro' ? 'Fondo oscuro, más descansado de noche.' : 'Fondo blanco.' }}</p>
    </section>
    <section class="recuadro recordatorio">
      <label class="casilla">
        <input v-model="sonido" type="checkbox" @change="cambiarSonido" />
        <span>
          <IconVolume :size="20" aria-hidden="true" class="campana" />
          Sonido al abrir la app
        </span>
      </label>
      <p v-if="sonido" class="suave pequeno">Suena bajito. Si el celular está en silencio o en vibración, no suena.</p>
    </section>
    <section v-if="sesiones && sesiones.length" class="recuadro codigo">
      <strong>Dónde está abierta su cuenta</strong>
      <ListaSesiones :sesiones="sesiones" />
      <button v-if="sesiones.length > 1" type="button" class="boton secundario salir-cuenta" @click="cerrarOtras">
        <IconLogout :size="22" aria-hidden="true" /> Cerrar sesión en los otros dispositivos
      </button>
    </section>
    <button type="button" class="boton secundario" @click="cambiarContrasena"><IconKey :size="22" aria-hidden="true" /> Cambiar contraseña</button>
    <button v-if="sePuedeInstalar" type="button" class="boton secundario" @click="instalarApp">
      <IconDeviceMobileDown :size="22" aria-hidden="true" /> Instalar la app en este {{ enCelular ? 'celular' : 'computador' }}
    </button>
    <section v-if="admin" class="recuadro codigo">
      <strong><IconLifebuoy :size="20" aria-hidden="true" class="campana" /> Código de recuperación</strong>
      <p class="suave pequeno">
        Si olvida su contraseña, con este código pone una nueva desde la pantalla de entrar.
        {{ codigoCreadoEl ? `Tiene uno creado el ${fechaCorta(codigoCreadoEl.slice(0, 10))} ${codigoCreadoEl.slice(0, 4)}.` : 'Todavía no tiene uno.' }}
      </p>
      <button type="button" class="boton secundario" @click="crearCodigo">{{ codigoCreadoEl ? 'Crear un código nuevo' : 'Crear mi código' }}</button>
    </section>
    <button type="button" class="boton secundario salir-cuenta" @click="salir"><IconLogout :size="22" aria-hidden="true" /> Salir</button>
  </HojaInferior>

  <!-- El código se muestra una sola vez -->
  <HojaInferior :abierta="!!codigo" titulo="Su código de recuperación" @cerrar="codigo = null" @enviar="codigo = null">
    <p>Escríbalo en un papel y guárdelo en un lugar seguro, o tómele una foto. Si olvida la contraseña, en la pantalla de entrar toque la rueda de ajustes (arriba a la derecha).</p>
    <p class="clave-grande">{{ codigo }}</p>
    <p class="suave pequeno">No se vuelve a mostrar y sirve una sola vez. Si lo pierde, cree uno nuevo aquí mismo.</p>
    <template #acciones>
      <button class="boton listo-codigo">Ya lo guardé</button>
    </template>
  </HojaInferior>
</template>

<style scoped>
/* Barra blanca con línea fina abajo: el verde queda para las acciones */
.barra {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--superficie);
  color: var(--texto);
  border-bottom: 1px solid var(--linea);
  padding: 10px 12px 10px 16px;
  padding-top: max(10px, env(safe-area-inset-top));
}

.contenido {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
}

.logo {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 12px;
  color: var(--primario-700);
  background: var(--primario-50);
}

.textos {
  flex: 1;
  min-width: 0;
}

h1 {
  font-size: 1.12rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.salir {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 52px;
  min-height: 48px;
  padding: 4px 8px;
  font: inherit;
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--texto-suave);
  background: none;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition-property: background-color;
  transition-duration: 150ms;
}

.salir:hover {
  color: var(--texto);
  background: var(--superficie-suave);
}

.salir:disabled {
  opacity: 0.5;
  cursor: default;
}

/* Los dos botones de la barra (Nequi y Cuenta) van juntos; el título se acorta si no cabe */
.salir + input + .salir,
.salir + .salir {
  margin-left: -6px;
}

/* Celulares angostos: los botones de la barra (Oscuro, Nequi, Cuenta) más angostos, para que quepa el nombre */
@media (max-width: 360px) {
  .salir {
    min-width: 44px;
    padding: 4px 3px;
  }

  .contenido {
    gap: 8px;
  }
}

/* En el celular (hasta 430 px) el ícono de la tienda (solo adorno) se quita para que quepa el nombre del negocio */
@media (max-width: 430px) {
  .logo {
    display: none;
  }
}

/* Apariencia: tres botones como un interruptor (sin "gap" en flex: grid) */
.apariencia {
  display: grid;
  gap: 10px;
}

.apariencia p {
  margin: 0;
}

.temas {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  background: var(--superficie-suave);
  border-radius: 12px;
}

.tema {
  min-height: 42px;
  font: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--texto-suave);
  background: none;
  border: none;
  border-radius: 9px;
  cursor: pointer;
}

.tema.activo {
  color: var(--texto);
  background: var(--superficie);
  box-shadow: var(--sombra-2);
}

.quien {
  display: grid;
  padding-bottom: 4px;
}

.salir-cuenta {
  color: var(--error);
}

.recordatorio,
.codigo {
  display: grid;
  gap: 12px;
}

.codigo p {
  margin: 0;
}

/* "Ya lo guardé" ocupa todo el ancho (es el único botón) */
.listo-codigo {
  grid-column: 1 / -1;
}

.campana {
  margin-right: 4px;
  vertical-align: -3px;
  color: var(--primario-700);
}
</style>
