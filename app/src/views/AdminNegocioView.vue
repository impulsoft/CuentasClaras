<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import {
  IconAlertTriangle,
  IconBrandWhatsapp,
  IconCalendarEvent,
  IconChartBar,
  IconChevronRight,
  IconCash,
  IconPhone,
  IconDownload,
  IconLock,
  IconLockOpen,
  IconPencil,
  IconTrash,
  IconUserPlus,
} from '@tabler/icons-vue'
import BarraVolver from '../components/BarraVolver.vue'
import CrearCuenta from '../components/CrearCuenta.vue'
import FilaCuenta from '../components/FilaCuenta.vue'
import GestionCuenta from '../components/GestionCuenta.vue'
import DescargarExcel from '../components/DescargarExcel.vue'
import FilaPagoSuscripcion from '../components/FilaPagoSuscripcion.vue'
import MesesSuscripcion from '../components/MesesSuscripcion.vue'
import HojaInferior from '../components/HojaInferior.vue'
import RegistrarPagoSuscripcion from '../components/RegistrarPagoSuscripcion.vue'
import { fechaCorta, fechaLarga, hoy, pesos } from '../calculos'
import { enlaceCobro, haceCuanto, necesitaAyuda, negocioDesactivado, NOMBRE_SUSCRIPCION, textoVencimiento, useAdminApi, type CuentaUsuario, type DetalleNegocio, type PagoSuscripcion } from '../admin'
import { ErrorApi } from '../api'
import { useDialogoStore } from '../stores/dialogo'

// RF-05, RF-08, RF-09, RF-12, RF-44, RF-46: un negocio visto por el admin
const props = defineProps<{ id: string }>()
const api = useAdminApi()
const dialogo = useDialogoStore()

const negocio = ref<DetalleNegocio | null>(null)
const error = ref('')

async function cargar() {
  error.value = ''
  try {
    negocio.value = await api.negocio(props.id)
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: el panel del admin necesita internet.' : 'No se pudo cargar el negocio.'
  }
}
onMounted(cargar)
watch(() => props.id, cargar)

const conAnio = (fecha: string) => `${fechaLarga(fecha)} de ${fecha.slice(0, 4)}`

/*
 * Encabezado: el estado del negocio con su color, lo que le queda de la mensualidad (barrita de
 * 30 días) y los atajos para llamar o escribirle por WhatsApp al dueño.
 */
const estado = computed(() => {
  const n = negocio.value!
  if (negocioDesactivado(n)) return { texto: 'Desactivado', tono: 'apagado' }
  if (n.estado === 'bloqueado') return { texto: 'Bloqueado', tono: 'mal' }
  const e = n.suscripcion.estado
  return { texto: NOMBRE_SUSCRIPCION[e], tono: e === 'activa' ? 'bien' : e === 'por_vencer' ? 'aviso' : 'mal' }
})
const restante = computed(() => Math.max(0, Math.min(100, ((negocio.value?.suscripcion.dias ?? 0) / 30) * 100)))
const telefono = computed(() => (negocio.value?.dueno?.telefono ?? negocio.value?.telefono ?? '').replace(/\D/g, ''))
// Si está por vencer o vencido, el WhatsApp ya lleva el recordatorio de pago escrito
const enlaceWhatsApp = computed(() => {
  const n = negocio.value!
  if (n.suscripcion.estado === 'por_vencer' || n.suscripcion.estado === 'vencida') return enlaceCobro(n)
  return telefono.value ? `https://wa.me/57${telefono.value}` : null
})
const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

// Acciones que solo cambian un estado, con su confirmación
async function hacer(accion: 'bloquear' | 'desbloquear') {
  const n = negocio.value!
  const textos = {
    bloquear: {
      titulo: `¿Bloquear ${n.nombre}?`,
      mensaje: 'El dueño podrá ver y descargar su información, pero no registrar cierres, fiados ni abonos.',
      aceptar: 'Bloquear',
      listo: 'Negocio bloqueado',
    },
    desbloquear: { titulo: `¿Desbloquear ${n.nombre}?`, mensaje: 'El dueño podrá volver a registrar.', aceptar: 'Desbloquear', listo: 'Negocio desbloqueado' },
  }[accion]
  const confirmo = await dialogo.confirmar({
    titulo: textos.titulo,
    mensaje: textos.mensaje,
    aceptar: textos.aceptar,
    cancelar: 'Cancelar',
    peligro: accion === 'bloquear',
  })
  if (!confirmo) return
  try {
    negocio.value = await api.accion(n.id, accion)
    dialogo.avisar(textos.listo)
  } catch {
    dialogo.avisar('No se pudo hacer el cambio. Revise la conexión.')
  }
}

/*
 * Cuentas del negocio: el dueño y las que se le agregaron (todas pueden lo mismo). Al tocar una se
 * corrige, se le da una contraseña temporal (RF-46) o se desactiva. Solo el admin las crea.
 */
const cuentaAbierta = ref<CuentaUsuario | null>(null)
const agregando = ref(false)
const activas = computed(() => negocio.value?.usuarios.filter((c) => c.activo).length ?? 0)

async function alCambiarCuenta(cuenta: CuentaUsuario) {
  cuentaAbierta.value = cuenta
  await cargar() // el estado del negocio depende de sus cuentas (desactivado si ninguna puede entrar)
}

async function alAgregar() {
  agregando.value = false
  await cargar()
}

// RF-05: corregir el nombre y el teléfono del negocio (los de cada persona se corrigen en su cuenta)
const editando = ref(false)
const datos = reactive({ nombre_negocio: '', telefono: '' })
const erroresEdicion = ref<ErrorApi | null>(null)

function abrirEdicion() {
  const n = negocio.value!
  Object.assign(datos, { nombre_negocio: n.nombre, telefono: n.telefono ?? '' })
  erroresEdicion.value = null
  editando.value = true
}

async function guardarEdicion() {
  erroresEdicion.value = null
  try {
    negocio.value = await api.editar(props.id, { ...datos })
    editando.value = false
    dialogo.avisar('Datos guardados')
  } catch (e) {
    erroresEdicion.value = e instanceof ErrorApi ? e : null
  }
}

const pagando = ref(false)
// Además de la cuadrícula por meses, la lista de todos los pagos (plegada)
const listaPagos = ref(false)
function alPagar(actualizado: DetalleNegocio) {
  negocio.value = actualizado
  pagando.value = false
}

// Un pago registrado por error se anula con su motivo; no se borra y el vencimiento se recalcula
async function anular(pago: PagoSuscripcion) {
  const n = negocio.value!
  const motivo = await dialogo.pedirTexto(
    `¿Anular el pago de ${pesos(pago.valor)} del ${fechaCorta(pago.fecha)} ${pago.fecha.slice(0, 4)}?`,
    'Escriba por qué se anula (por ejemplo: "lo registré dos veces")',
    '',
    'Anular pago',
  )
  if (!motivo) return
  try {
    negocio.value = await api.anularPago(n.id, pago.id, motivo)
    const quedo = negocio.value.suscripcion.estado
    dialogo.avisar(quedo === 'vencida' || quedo === 'sin_pago' ? 'Pago anulado. Ojo: la suscripción quedó vencida.' : 'Pago anulado')
  } catch {
    dialogo.avisar('No se pudo anular el pago. Revise la conexión.')
  }
}

/*
 * El dueño pidió cancelar el servicio y borrar su información (Ley 1581). Primero se le ofrece su
 * Excel; para borrar hay que escribir el nombre del negocio, así no se hace por un toque sin querer.
 */
const retirando = ref(false)
const descargando = ref(false)
const confirmacion = ref('')
const errorRetiro = ref('')
const borrando = ref(false)
// Igual que en la API: sin importar mayúsculas, tildes ni espacios de más
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
const nombreCoincide = computed(() => !!negocio.value && normalizar(confirmacion.value) === normalizar(negocio.value.nombre))

function abrirRetiro() {
  confirmacion.value = ''
  errorRetiro.value = ''
  retirando.value = true
}

// El Excel se abre en su propia ventana; al cerrarla se vuelve a la del retiro
function descargarAntes() {
  retirando.value = false
  descargando.value = true
}
function alCerrarExcel() {
  descargando.value = false
  retirando.value = true
}

async function retirar() {
  if (!nombreCoincide.value || borrando.value) return
  errorRetiro.value = ''
  borrando.value = true
  try {
    negocio.value = await api.retirar(props.id, confirmacion.value)
    retirando.value = false
    dialogo.avisar('Negocio retirado y datos borrados')
  } catch (e) {
    const sinConexion = e instanceof ErrorApi && e.sinConexion
    errorRetiro.value = sinConexion ? 'Sin conexión. Para retirar el negocio necesita internet.' : (e instanceof ErrorApi && e.de('confirmacion')) || 'No se pudo retirar. Intente de nuevo.'
  } finally {
    borrando.value = false
  }
}
</script>

<template>
  <div>
    <BarraVolver :titulo="negocio?.nombre ?? 'Negocio'" :volver-a="{ name: 'admin-negocios' }" />

    <main class="pantalla">
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>

      <template v-if="negocio">
        <p v-if="negocio.estado === 'bloqueado'" class="mensaje error" role="status">
          <IconLock :size="20" aria-hidden="true" />
          Negocio bloqueado: el dueño solo puede consultar su información. Al registrar un pago se desbloquea.
        </p>

        <!-- RN-34 -->
        <p v-if="negocio.datos_borrados_en" class="mensaje error" role="status">
          <IconAlertTriangle :size="20" aria-hidden="true" />
          Los datos de este negocio se borraron el {{ conAnio(negocio.datos_borrados_en.slice(0, 10)) }}.
        </p>
        <p v-else-if="negocio.datos_se_borran_el" class="mensaje error" role="status">
          <IconAlertTriangle :size="20" aria-hidden="true" />
          Si no renueva, sus datos se borrarán el {{ conAnio(negocio.datos_se_borran_el) }}. Llame al negocio para preguntarle qué hacer.
        </p>

        <!-- Encabezado: quién es, cómo va su mensualidad y lo que más se hace (RF-08, RF-09) -->
        <section class="portada" :class="estado.tono" aria-label="Resumen del negocio">
          <div class="portada-fila">
            <span class="portada-avatar" aria-hidden="true">{{ iniciales(negocio.nombre) }}</span>
            <span class="portada-nombres">
              <h2>{{ negocio.nombre }}</h2>
              <span>{{ negocio.dueno?.nombre ?? 'Sin dueño' }}</span>
            </span>
            <span class="portada-estado">{{ estado.texto }}</span>
          </div>

          <div class="portada-vence">
            <strong>{{ textoVencimiento(negocio.suscripcion.dias) }}</strong>
            <span v-if="negocio.suscripcion.vence_el">Al día hasta el {{ conAnio(negocio.suscripcion.vence_el) }}</span>
          </div>
          <span v-if="negocio.suscripcion.dias !== null" class="portada-barra" aria-hidden="true">
            <span :style="{ width: `${restante}%` }" />
          </span>

          <div class="portada-acciones">
            <button type="button" class="boton pagar" @click="pagando = true"><IconCash :size="22" aria-hidden="true" /> Registrar pago</button>
            <a v-if="telefono" class="redondo" :href="`tel:${telefono}`" aria-label="Llamar al dueño"><IconPhone :size="22" aria-hidden="true" /></a>
            <a v-if="enlaceWhatsApp" class="redondo" :href="enlaceWhatsApp" target="_blank" rel="noopener" aria-label="Escribirle por WhatsApp">
              <IconBrandWhatsapp :size="22" aria-hidden="true" />
            </a>
          </div>
          <span v-if="negocio.suscripcion.inicio_el" class="portada-cliente">Cliente desde el {{ conAnio(negocio.suscripcion.inicio_el) }}</span>
        </section>

        <!-- RF-07 / RF-44: sus números -->
        <section class="cifras" aria-label="Sus números">
          <div class="cifra">
            <span class="cifra-nombre">Último cierre</span>
            <strong :class="{ alerta: necesitaAyuda(negocio, hoy()) }">
              {{ negocio.actividad.ultimo_cierre ? haceCuanto(negocio.actividad.ultimo_cierre, hoy()) : 'Ninguno' }}
            </strong>
            <span class="cifra-nota">{{ negocio.actividad.ultimo_cierre ? fechaLarga(negocio.actividad.ultimo_cierre) : 'Todavía no ha cerrado' }}</span>
          </div>
          <div class="cifra">
            <span class="cifra-nombre">Usó la app</span>
            <strong>{{ negocio.actividad.ultima_conexion ? haceCuanto(negocio.actividad.ultima_conexion, hoy()) : 'Todavía no' }}</strong>
            <span class="cifra-nota">con internet</span>
          </div>
          <div class="cifra">
            <span class="cifra-nombre">Le deben sus clientes</span>
            <strong class="monto">{{ pesos(negocio.deudas.por_cobrar) }}</strong>
            <span class="cifra-nota">
              {{ negocio.deudas.deudores }} {{ negocio.deudas.deudores === 1 ? 'deudor' : 'deudores' }}<template v-if="negocio.deudas.vencidos">
                · {{ negocio.deudas.vencidos }} {{ negocio.deudas.vencidos === 1 ? 'vencido' : 'vencidos' }}</template
              >
            </span>
          </div>
          <div class="cifra">
            <span class="cifra-nombre">Mensualidad</span>
            <strong class="monto">{{ negocio.ultimo_valor ? pesos(negocio.ultimo_valor) : '–' }}</strong>
            <span class="cifra-nota">último pago</span>
          </div>
        </section>
        <p class="suave pequeno nota-deudores">Los nombres y teléfonos de los deudores solo los ve el dueño.</p>

        <!-- Consulta de sus cierres y análisis (solo lectura) -->
        <nav class="accesos" aria-label="Información del negocio">
          <RouterLink :to="{ name: 'admin-cierres', params: { id } }" class="acceso">
            <span class="acceso-icono" aria-hidden="true"><IconCalendarEvent :size="22" /></span>
            <span class="acceso-textos"><strong>Cierres</strong><span>Calendario del mes</span></span>
            <IconChevronRight class="acceso-flecha" :size="18" aria-hidden="true" />
          </RouterLink>
          <RouterLink :to="{ name: 'admin-analisis', params: { id } }" class="acceso">
            <span class="acceso-icono" aria-hidden="true"><IconChartBar :size="22" /></span>
            <span class="acceso-textos"><strong>Análisis</strong><span>Ventas y Excel</span></span>
            <IconChevronRight class="acceso-flecha" :size="18" aria-hidden="true" />
          </RouterLink>
        </nav>

        <!-- RF-09: los pagos de la suscripción, mes a mes -->
        <section class="tarjeta">
          <h2>Pagos por mes</h2>
          <template v-if="negocio.pagos.length">
            <MesesSuscripcion :pagos="negocio.pagos" :hoy="hoy()" :cliente-desde="negocio.suscripcion.inicio_el" @anular="anular" />
            <button v-if="negocio.pagos.length > 1" type="button" class="boton-texto ver-lista" :aria-expanded="listaPagos" @click="listaPagos = !listaPagos">
              {{ listaPagos ? 'Ocultar la lista de pagos' : `Ver los ${negocio.pagos.length} pagos en una lista` }}
            </button>
            <ul v-if="listaPagos" class="lista">
              <FilaPagoSuscripcion v-for="p in negocio.pagos" :key="p.id" :pago="p" @anular="anular" />
            </ul>
          </template>
          <p v-else class="suave">Todavía no hay pagos registrados. Toque «Registrar pago» arriba.</p>
        </section>

        <!-- RF-05: cada persona del negocio con su propia cuenta -->
        <section class="tarjeta">
          <div class="encabezado">
            <h2>Cuentas</h2>
            <span class="etiqueta" :class="activas ? 'cerrado' : 'no_abrio'">
              {{ activas === negocio.usuarios.length ? (activas === 1 ? 'Activa' : 'Todas activas') : `${activas} de ${negocio.usuarios.length} activas` }}
            </span>
          </div>
          <p class="suave pequeno">Cada persona entra con su propio usuario y puede hacer todo lo que hace el dueño. Toque una para corregirla, darle una contraseña temporal o desactivarla.</p>
          <ul class="cuentas">
            <FilaCuenta v-for="c in negocio.usuarios" :key="c.id" :cuenta="c" @abrir="cuentaAbierta = $event" />
          </ul>
          <button v-if="!negocio.datos_borrados_en" class="boton secundario" @click="agregando = true">
            <IconUserPlus :size="22" aria-hidden="true" /> Agregar una cuenta
          </button>
        </section>

        <!-- RF-05 / RF-11 / RF-12 -->
        <section class="tarjeta">
          <h2>Datos del negocio</h2>
          <dl class="ficha">
            <dt>Nombre</dt>
            <dd>{{ negocio.nombre }}</dd>
            <dt>Teléfono</dt>
            <dd>{{ negocio.telefono }}</dd>
          </dl>
          <div class="botones">
            <button class="boton secundario" @click="abrirEdicion"><IconPencil :size="22" aria-hidden="true" /> Corregir datos del negocio</button>
            <button v-if="negocio.estado === 'bloqueado'" class="boton secundario" @click="hacer('desbloquear')">
              <IconLockOpen :size="22" aria-hidden="true" /> Desbloquear negocio
            </button>
            <button v-else class="boton secundario peligro" @click="hacer('bloquear')"><IconLock :size="22" aria-hidden="true" /> Bloquear negocio</button>
          </div>
        </section>

        <!-- A pedido del dueño (Ley 1581): no se puede deshacer -->
        <section v-if="!negocio.datos_borrados_en" class="tarjeta">
          <h2>Cancelar el servicio</h2>
          <p class="suave">Si el dueño pide dejar de usar Cuentas Claras y que se borre su información, hágalo aquí.</p>
          <button class="boton secundario peligro" @click="abrirRetiro"><IconTrash :size="22" aria-hidden="true" /> Retirar negocio</button>
        </section>
      </template>
    </main>

    <HojaInferior :abierta="retirando" titulo="Retirar negocio" @cerrar="retirando = false" @enviar="retirar">
      <p class="mensaje error">
        <IconAlertTriangle :size="20" aria-hidden="true" />
        Se borran para siempre los cierres, pagos, fotos de comprobantes, fiados y deudores de {{ negocio?.nombre }}, y todas sus cuentas
        quedan desactivadas. No se puede deshacer.
      </p>
      <p><strong>1.</strong> Antes, descargue su información en Excel para entregársela al dueño.</p>
      <button type="button" class="boton secundario" @click="descargarAntes"><IconDownload :size="22" aria-hidden="true" /> Descargar Excel</button>
      <label class="campo">
        <span class="paso"><strong>2.</strong> Para confirmar, escriba el nombre del negocio: <strong>{{ negocio?.nombre }}</strong></span>
        <span class="control"><input v-model="confirmacion" autocomplete="off" autocapitalize="off" spellcheck="false" /></span>
        <span v-if="errorRetiro" class="error">{{ errorRetiro }}</span>
      </label>
      <template #acciones>
        <button type="button" class="boton secundario" @click="retirando = false">Cancelar</button>
        <button class="boton borrar" :disabled="!nombreCoincide || borrando">{{ borrando ? 'Borrando…' : 'Borrar todo' }}</button>
      </template>
    </HojaInferior>

    <DescargarExcel :abierta="descargando" :ruta="`/admin/negocios/${id}/excel`" inicial="todo" @cerrar="alCerrarExcel" />

    <RegistrarPagoSuscripcion :negocio="pagando ? negocio : null" @cerrar="pagando = false" @pagado="alPagar" />

    <GestionCuenta :cuenta="cuentaAbierta" @cerrar="cuentaAbierta = null" @cambiada="alCambiarCuenta" />
    <CrearCuenta :abierta="agregando" :negocio="negocio ? { id: negocio.id, nombre: negocio.nombre } : undefined" @cerrar="agregando = false" @creada="alAgregar" />

    <!-- RF-05 -->
    <HojaInferior :abierta="editando" titulo="Corregir datos del negocio" @cerrar="editando = false" @enviar="guardarEdicion">
      <label v-for="[clave, etiqueta] in [['nombre_negocio', 'Nombre del negocio'], ['telefono', 'Teléfono del negocio']] as const" :key="clave" class="campo">
        {{ etiqueta }}
        <span class="control"><input v-model="datos[clave]" autocomplete="off" :inputmode="clave === 'telefono' ? 'numeric' : undefined" /></span>
        <span v-if="erroresEdicion?.de(clave)" class="error">{{ erroresEdicion.de(clave) }}</span>
      </label>
      <template #acciones>
        <button type="button" class="boton secundario" @click="editando = false">Cancelar</button>
        <button class="boton">Guardar</button>
      </template>
    </HojaInferior>
  </div>
</template>

<style scoped>
/* ---------- Encabezado (portada) ---------- */
.portada {
  --tono: #ffffff;
  display: grid;
  /* La columna no crece más que la pantalla (sin esto, en 320 px se salía por la derecha) */
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  padding: 18px 16px 16px;
  color: #ffffff;
  border-radius: var(--radio-tarjeta);
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 100% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: auto, 20px 20px;
  box-shadow: 0 10px 24px var(--portada-sombra);
}

/* Vencido o bloqueado: el encabezado en rojo oscuro; desactivado, en gris */
.portada.mal {
  background-color: #8f2a2a;
  background-image:
    radial-gradient(circle at 100% 0%, rgb(226 75 74 / 0.45), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  box-shadow: 0 10px 24px rgb(143 42 42 / 0.25);
}

.portada.aviso {
  background-color: #8a5a0b;
  background-image:
    radial-gradient(circle at 100% 0%, rgb(239 159 39 / 0.5), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  box-shadow: 0 10px 24px rgb(138 90 11 / 0.25);
}

.portada.apagado {
  background-color: #4a524e;
  background-image: radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: 20px 20px;
  box-shadow: none;
}

/* Sin "gap" en flex (Android 7): márgenes */
.portada-fila {
  display: flex;
  align-items: center;
}

.portada-avatar {
  width: 48px;
  height: 48px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  font-weight: 700;
  border-radius: 14px;
  background: rgb(255 255 255 / 0.16);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
}

.portada-nombres {
  flex: 1;
  min-width: 0;
  display: grid;
}

.portada-nombres h2 {
  font-size: 1.2rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.portada-nombres span {
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.8);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.portada-estado {
  flex: none;
  margin-left: 10px;
  padding: 4px 12px;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--portada-tinta);
  background: #ffffff;
  border-radius: var(--radio-pildora);
}

.portada.mal .portada-estado {
  color: var(--error-tinta);
}

.portada.aviso .portada-estado {
  color: #8a5a0b;
}

.portada.apagado .portada-estado {
  color: var(--texto-suave);
}

.portada-vence {
  display: grid;
}

.portada-vence strong {
  font-size: 1.7rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.portada-vence span {
  font-size: 0.92rem;
  color: rgb(255 255 255 / 0.85);
}

/* Barrita: cuánto le queda de la mensualidad */
.portada-barra {
  display: block;
  height: 6px;
  margin-top: -4px;
  overflow: hidden;
  border-radius: 3px;
  background: rgb(255 255 255 / 0.2);
}

.portada-barra span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: #ffffff;
}

.portada-acciones {
  display: flex;
}

.pagar {
  flex: 1;
  min-width: 0;
  color: var(--portada-tinta);
  background: #ffffff;
  box-shadow: none;
}

.portada.mal .pagar {
  color: var(--error-tinta);
}

.portada.aviso .pagar {
  color: #8a5a0b;
}

.pagar:hover {
  background: var(--superficie-suave);
}

.redondo {
  width: 54px;
  height: 54px;
  flex: none;
  margin-left: 10px;
  display: grid;
  place-items: center;
  color: #ffffff;
  text-decoration: none;
  background: rgb(255 255 255 / 0.14);
  border: 1px solid rgb(255 255 255 / 0.22);
  border-radius: var(--radio-control);
}

.portada-cliente {
  font-size: 0.8rem;
  color: rgb(255 255 255 / 0.7);
}

/* Celulares pequeños: todo un poco más compacto para que quepa en una línea */
@media (max-width: 360px) {
  .portada {
    padding: 16px 14px 14px;
  }

  .portada-avatar {
    width: 42px;
    height: 42px;
    margin-right: 10px;
  }

  .portada-nombres h2 {
    font-size: 1.05rem;
  }

  .portada-estado {
    padding: 3px 10px;
  }

  .portada-vence strong {
    font-size: 1.45rem;
  }

  .portada-vence span {
    font-size: 0.85rem;
  }

  .redondo {
    width: 48px;
    height: 48px;
    margin-left: 8px;
  }
}

/* ---------- Cifras ---------- */
.cifras {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.cifra {
  display: grid;
  align-content: start;
  gap: 2px;
  padding: 14px;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
}

.cifra-nombre {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--texto-suave);
}

.cifra strong {
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.cifra strong.alerta {
  color: var(--error);
}

.cifra-nota {
  font-size: 0.75rem;
  color: var(--texto-tenue);
}

.nota-deudores {
  margin-top: -6px;
  text-align: center;
}

/* ---------- Accesos a cierres y análisis ---------- */
.accesos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.acceso {
  position: relative;
  display: grid;
  gap: 10px;
  padding: 14px;
  color: inherit;
  text-decoration: none;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  transition-property: transform;
  transition-duration: 150ms;
}

.acceso:active {
  transform: scale(0.97);
}

.acceso-icono {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  color: var(--primario-700);
  background: var(--primario-50);
}

.acceso-textos {
  display: grid;
}

.acceso-textos strong {
  font-weight: 600;
}

.acceso-textos span {
  font-size: 0.8rem;
  color: var(--texto-suave);
}

.acceso-flecha {
  position: absolute;
  top: 16px;
  right: 12px;
  color: var(--texto-tenue);
}

.encabezado {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.vence {
  display: grid;
  gap: 2px;
  padding: 16px 18px;
  border-radius: var(--radio-control);
  color: var(--primario-900);
  background: var(--primario-50);
}

.vence strong {
  font-size: 1.3rem;
}

.vence.por_vencer {
  color: var(--aviso-texto);
  background: var(--aviso-fondo);
}

.vence.vencida,
.vence.sin_pago {
  color: var(--error);
  background: var(--error-fondo);
}

h3 {
  color: var(--texto-suave);
}

.lista {
  list-style: none;
  margin: -6px 0 0;
  padding: 0;
}

.ver-lista {
  justify-self: center;
  min-height: 44px;
}

/* El paso 2 se lee igual que el paso 1 (la etiqueta de un campo es más pequeña) */
.paso {
  font-size: 1rem;
  font-weight: 400;
  color: var(--texto);
}

.borrar {
  color: var(--peligro-texto);
  background: var(--peligro-fondo);
  border-color: var(--peligro-fondo);
}

.borrar:disabled {
  opacity: 0.45;
}

.boton {
  text-decoration: none;
}

/* minmax(0, 1fr): con 1fr solo, a 320 px los dos botones empujaban la página de lado */
.dos-botones {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.dos-botones .boton {
  padding-left: 10px;
  padding-right: 10px;
}

.actividad {
  list-style: none;
  margin: 0;
  padding: 0;
}

.actividad li {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--linea);
}

.actividad strong {
  text-align: right;
}

/* 3 días o más sin cierre: se resalta para que el admin lo llame */
.actividad .alerta {
  color: var(--error);
}

.deudas {
  display: grid;
  gap: 2px;
}

.deudas strong {
  font-size: 1.5rem;
}

.ficha {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 6px 16px;
  margin: 0;
}

.ficha dt {
  color: var(--texto-suave);
}

.ficha dd {
  margin: 0;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.botones {
  display: grid;
  gap: 10px;
}

.peligro {
  color: var(--error);
}

.cuentas {
  list-style: none;
  margin: -6px 0 0;
  padding: 0;
}

</style>
