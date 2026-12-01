<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  IconBan,
  IconBrandWhatsapp,
  IconCash,
  IconCheck,
  IconDeviceMobile,
  IconPhone,
  IconPlus,
  IconShoppingBag,
  IconTrash,
  IconUserEdit,
} from '@tabler/icons-vue'
import BarraVolver from '../components/BarraVolver.vue'
import HojaInferior from '../components/HojaInferior.vue'
import { fechaCorta, fechaLarga, hoy, pesos } from '../calculos'
import { NOMBRE_ESTADO, normalizarTelefono, pagaHoy, telefonoLegible, textoPlazo, type FiadoConSaldo } from '../deudas'
import { anularAbono, anularFiado, borrarDatosDeudor, corregirDeudor, corregirFiado, deudorConTelefono, marcarPagado, resumenDe } from '../datosDeudores'
import { useConsulta } from '../datos'
import type { Abono, Fiado } from '../db'
import { useSesionStore } from '../stores/sesion'
import { useSincronizacionStore } from '../stores/sincronizacion'
import { useDialogoStore } from '../stores/dialogo'

// RF-37: datos del deudor, lo que se llevó, sus abonos y el saldo
const props = defineProps<{ id: string }>()
const router = useRouter()
const sesion = useSesionStore()
const sync = useSincronizacionStore()
const dialogo = useDialogoStore()

// null = cargando; undefined = no existe (p. ej. se unió con otro al sincronizar, RN-32)
const resumen = useConsulta(() => resumenDe(props.id), null as Awaited<ReturnType<typeof resumenDe>> | null, [() => props.id])
const r = computed(() => resumen.value ?? undefined)
const negocioId = computed(() => sesion.usuario!.negocio!.id)
const anonimo = computed(() => !!r.value?.deudor.anonimizado_en)

const estadoSaldo = computed(() => {
  const d = r.value
  if (!d) return ''
  if (d.estado === 'pagado') return d.pagoEl ? `Pagó todo el ${fechaLarga(d.pagoEl)}` : 'No debe nada'
  if (!d.pagaEl) return ''
  // "Debía pagar el 1 de septiembre (venció hace 81 días)"; "Fecha acordada de pago: hoy"
  const plazo = textoPlazo(d.pagaEl, d.estado === 'vencido', hoy())
  if (d.estado === 'vencido') return `Debía pagar el ${fechaLarga(d.pagaEl)} (${plazo})`
  if (plazo === 'paga hoy' || plazo === 'paga mañana') return `Fecha acordada de pago: ${plazo.replace('paga ', '')}`
  return `Fecha acordada de pago: ${fechaLarga(d.pagaEl)}`
})

// Color de la portada: roja si está vencido, ámbar si paga hoy, verde en los demás casos
const tono = computed(() => {
  const d = r.value
  if (!d) return ''
  if (d.estado === 'vencido') return 'mal'
  return pagaHoy(d, hoy()) ? 'aviso' : ''
})
// Iniciales para el cuadrito: "Carlos Pérez" → "CP"
const iniciales = computed(
  () =>
    (r.value?.nombre ?? '')
      .split(' ')
      .filter((p) => /^[a-záéíóúñ]/i.test(p))
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || '?',
)
// Cuánto lleva pagado de lo que debía (barrita de la portada)
const porcentajePagado = computed(() => {
  const d = r.value
  return d && d.debia > 0 ? Math.min(100, Math.max(0, ((d.debia - d.saldo) / d.debia) * 100)) : 0
})

// RF-42: llamar o escribir por WhatsApp para recordarle el pago
const telefono = computed(() => r.value?.deudor.telefono ?? null)
const enlaceWhatsapp = computed(() => {
  const d = r.value
  if (!d || !telefono.value) return ''
  const negocio = sesion.usuario?.negocio?.nombre ?? 'la tienda'
  const texto = `Hola ${d.nombre.split(' ')[0]}, le escribo de ${negocio}. Le recuerdo que tiene un saldo pendiente de ${pesos(d.saldo)}. ¡Gracias!`
  return `https://wa.me/57${telefono.value}?text=${encodeURIComponent(texto)}`
})

// RF-39 / RN-29
async function pagado() {
  const d = r.value!
  const confirmo = await dialogo.confirmar({
    titulo: '¿Pagó todo?',
    mensaje: `Se registra un abono de ${pesos(d.saldo)} con la fecha de hoy y ${d.nombre} queda a paz y salvo.`,
    aceptar: 'Sí, pagó todo',
    cancelar: 'Cancelar',
  })
  if (!confirmo) return
  await marcarPagado(negocioId.value, props.id)
  sync.programar()
  dialogo.avisar(`${d.nombre} quedó a paz y salvo`)
}

// ---------- Corregir un fiado (RF-40) o anularlo (RF-50) ----------
const fiadoAbierto = ref<FiadoConSaldo | null>(null)
const descripcion = ref('')
const fechaPago = ref('')
const errorFiado = ref('')

function abrirFiado(f: FiadoConSaldo) {
  if (sync.soloConsulta) return
  fiadoAbierto.value = f
  descripcion.value = f.fiado.descripcion
  fechaPago.value = f.fiado.fecha_pago
  errorFiado.value = ''
}

async function guardarFiado() {
  const f = fiadoAbierto.value!.fiado
  if (!descripcion.value.trim()) return (errorFiado.value = 'Escriba qué se llevó.')
  if (!fechaPago.value || fechaPago.value < f.fecha) return (errorFiado.value = 'La fecha de pago no puede ser antes del día en que se fió.') // RN-24
  await corregirFiado(f.id, { descripcion: descripcion.value, fecha_pago: fechaPago.value })
  fiadoAbierto.value = null
  sync.programar()
  dialogo.avisar('Fiado corregido')
}

async function anularEsteFiado() {
  const f = fiadoAbierto.value!.fiado
  fiadoAbierto.value = null
  const motivo = await dialogo.pedirTexto(`¿Anular el fiado de ${pesos(f.valor)}?`, 'Motivo', 'Se anotó mal', 'Anular fiado')
  if (!motivo) return
  await anularFiado(f.id, motivo)
  sync.programar()
  dialogo.avisar('Fiado anulado')
}

// ---------- Anular un abono (RF-50) ----------
async function anularEsteAbono(abono: Abono) {
  if (sync.soloConsulta) return
  const motivo = await dialogo.pedirTexto(`¿Anular el abono de ${pesos(abono.valor)}?`, 'Motivo', 'Valor equivocado', 'Anular abono')
  if (!motivo) return
  const modifico = await anularAbono(abono.id, motivo)
  sync.programar()
  dialogo.avisar(modifico ? `Abono anulado; cambió el cierre del ${fechaLarga(abono.fecha)}` : 'Abono anulado')
}

// ---------- Corregir nombre y teléfono (RF-40) ----------
const corrigiendo = ref(false)
const nombre = ref('')
const nuevoTelefono = ref('')
const errorDatos = ref('')

function abrirDatos() {
  nombre.value = r.value!.deudor.nombre ?? ''
  nuevoTelefono.value = telefonoLegible(telefono.value)
  errorDatos.value = ''
  corrigiendo.value = true
}

async function guardarDatos() {
  const numeros = normalizarTelefono(nuevoTelefono.value)
  if (!nombre.value.trim()) return (errorDatos.value = 'Escriba el nombre.')
  if (numeros.length !== 10) return (errorDatos.value = 'Escriba los 10 números del celular.')
  const otro = await deudorConTelefono(numeros)
  if (otro && otro.id !== props.id) return (errorDatos.value = `Ese número ya es de ${otro.nombre}.`) // RN-32
  await corregirDeudor(props.id, { nombre: nombre.value, telefono: numeros })
  corrigiendo.value = false
  sync.programar()
  dialogo.avisar('Datos corregidos')
}

// ---------- Borrar datos (RF-53, RN-42): se permite aunque el negocio esté bloqueado (RN-13) ----------
async function borrarDatos() {
  const d = r.value!
  const confirmo = await dialogo.confirmar({
    titulo: '¿Borrar los datos de esta persona?',
    mensaje: `Se borran el nombre y el teléfono de ${d.nombre} y quedará como "Cliente anónimo". Los valores de sus fiados y abonos se conservan. Esto no se puede deshacer.`,
    aceptar: 'Borrar datos',
    cancelar: 'Cancelar',
    peligro: true,
  })
  if (!confirmo) return
  await borrarDatosDeudor(props.id)
  sync.programar()
  dialogo.avisar('Datos borrados')
}

const esFiado = (registro: Fiado | Abono): registro is Fiado => 'descripcion' in registro
</script>

<template>
  <div>
    <BarraVolver :titulo="r?.nombre ?? 'Deudor'" :volver-a="{ name: 'deudores' }" />

    <main class="pantalla">
      <section v-if="resumen === undefined" class="tarjeta">
        <p>Este deudor ya no está en la lista.</p>
        <button class="boton secundario" @click="router.replace({ name: 'deudores' })">Ver deudores</button>
      </section>

      <template v-else-if="r">
        <!-- Portada: quién es, cuánto debe y lo que más se hace (RF-37, RF-42) -->
        <section class="portada" :class="tono" aria-label="Saldo">
          <div class="portada-fila">
            <span class="portada-avatar" aria-hidden="true">{{ iniciales }}</span>
            <span class="portada-nombres">
              <strong>{{ r.nombre }}</strong>
              <span v-if="telefono">Tel. {{ telefonoLegible(telefono) }}</span>
              <span v-else-if="anonimo">Sus datos se borraron a pedido suyo</span>
              <span v-else>Sin teléfono</span>
            </span>
            <span class="portada-estado">{{ pagaHoy(r, hoy()) ? 'Paga hoy' : NOMBRE_ESTADO[r.estado] }}</span>
          </div>

          <div class="portada-saldo">
            <span class="portada-nombre">Saldo pendiente</span>
            <strong class="portada-valor monto">{{ pesos(r.saldo) }}</strong>
            <span v-if="estadoSaldo" class="portada-detalle">{{ estadoSaldo }}</span>
          </div>

          <!-- Cuánto lleva pagado de lo que debía -->
          <div v-if="r.saldo > 0 && r.debia > r.saldo" class="pagado">
            <span class="pagado-barra" aria-hidden="true"><i :style="{ width: `${porcentajePagado}%` }" /></span>
            <span class="pagado-texto">Ha pagado {{ pesos(r.debia - r.saldo) }} de {{ pesos(r.debia) }}</span>
          </div>

          <div v-if="(!sync.soloConsulta && r.saldo > 0) || telefono" class="portada-acciones">
            <RouterLink v-if="!sync.soloConsulta && r.saldo > 0" :to="{ name: 'abono', params: { id } }" class="abonar">
              <IconCash :size="22" aria-hidden="true" />
              Registrar abono
            </RouterLink>
            <!-- RF-42 -->
            <a v-if="telefono" class="redondo" :href="`tel:${telefono}`" aria-label="Llamar"><IconPhone :size="22" aria-hidden="true" /></a>
            <a v-if="telefono" class="redondo" :href="enlaceWhatsapp" target="_blank" rel="noopener" aria-label="Escribirle por WhatsApp">
              <IconBrandWhatsapp :size="22" aria-hidden="true" />
            </a>
          </div>
        </section>

        <!-- Otras acciones. Los botones no son contenedores flex (Android 7): ícono y texto en bloques -->
        <div v-if="!sync.soloConsulta && (r.saldo > 0 || !anonimo)" class="atajos">
          <button v-if="r.saldo > 0" type="button" class="atajo" @click="pagado">
            <span class="atajo-icono" aria-hidden="true"><IconCheck :size="22" /></span>
            <strong>Pagó todo</strong>
            <span>Queda a paz y salvo</span>
          </button>
          <RouterLink v-if="!anonimo" :to="{ name: 'nuevo-fiado', query: { deudor: id } }" class="atajo">
            <span class="atajo-icono" aria-hidden="true"><IconPlus :size="22" /></span>
            <strong>Otro fiado</strong>
            <span>Anotar algo más</span>
          </RouterLink>
        </div>

        <!-- Movimientos: lo que se llevó y lo que ha abonado -->
        <section class="tarjeta movimientos-tarjeta" aria-labelledby="titulo-movimientos">
          <h2 id="titulo-movimientos">Movimientos</h2>

          <h3 class="grupo-titulo">Lo que se llevó fiado</h3>
          <ul v-if="r.fiados.length" class="movimientos">
            <li v-for="f in r.fiados" :key="f.fiado.id">
              <button type="button" class="fila" :disabled="sync.soloConsulta" @click="abrirFiado(f)">
                <span class="fila-icono fiado" aria-hidden="true"><IconShoppingBag :size="20" /></span>
                <span class="fila-titulo">{{ f.fiado.descripcion }}</span>
                <span class="fila-dato">
                  {{ fechaCorta(f.fiado.fecha) }} ·
                  <template v-if="f.saldo === 0"><b class="ok">Pagado</b></template>
                  <template v-else-if="f.abonado > 0">abonó {{ pesos(f.abonado) }}, falta {{ pesos(f.saldo) }}</template>
                  <template v-else>paga el {{ fechaCorta(f.fiado.fecha_pago) }}</template>
                </span>
                <span class="fila-valor monto">{{ pesos(f.fiado.valor) }}</span>
              </button>
            </li>
          </ul>
          <p v-else class="vacio">No tiene fiados.</p>

          <h3 class="grupo-titulo">Abonos</h3>
          <ul v-if="r.abonos.length" class="movimientos">
            <li v-for="a in r.abonos" :key="a.id">
              <button type="button" class="fila" :disabled="sync.soloConsulta" @click="anularEsteAbono(a)">
                <span class="fila-icono" :class="a.pago_id ? 'nequi' : 'abono'" aria-hidden="true">
                  <IconDeviceMobile v-if="a.pago_id" :size="20" />
                  <IconCash v-else :size="20" />
                </span>
                <span class="fila-titulo">{{ a.nota ?? 'Abono' }}</span>
                <span class="fila-dato">{{ fechaCorta(a.fecha) }}{{ a.pago_id ? ' · por Nequi' : ' · en efectivo' }}</span>
                <span class="fila-valor monto abono">− {{ pesos(a.valor) }}</span>
              </button>
            </li>
          </ul>
          <p v-else class="vacio">Todavía no ha abonado.</p>

          <div class="linea-saldo">
            <span>Saldo</span>
            <strong class="monto">{{ pesos(r.saldo) }}</strong>
          </div>
          <p v-if="!sync.soloConsulta && (r.fiados.length || r.abonos.length)" class="suave pequeno ayuda">
            Toque un fiado para corregirlo o anularlo, o un abono para anularlo.
          </p>
        </section>

        <!-- RN-36: lo anulado queda tachado -->
        <section v-if="r.anulados.length" class="tarjeta" aria-labelledby="titulo-anulados">
          <h2 id="titulo-anulados" class="titulo-anulados">Anulados</h2>
          <ul class="movimientos anulados">
            <li v-for="registro in r.anulados" :key="registro.id" class="fila">
              <span class="fila-icono" aria-hidden="true"><IconBan :size="20" /></span>
              <span class="fila-titulo">{{ esFiado(registro) ? registro.descripcion : (registro.nota ?? 'Abono') }}</span>
              <span class="fila-dato">{{ fechaCorta(registro.fecha) }} · Motivo: {{ registro.motivo_anulacion }}</span>
              <span class="fila-valor monto">{{ pesos(registro.valor) }}</span>
            </li>
          </ul>
        </section>

        <div class="pie">
          <button v-if="!anonimo && !sync.soloConsulta" class="boton-texto" @click="abrirDatos">
            <IconUserEdit :size="20" aria-hidden="true" /> Corregir nombre o teléfono
          </button>
          <button v-if="!anonimo && r.saldo === 0" class="boton-texto peligro" @click="borrarDatos">
            <IconTrash :size="20" aria-hidden="true" /> Borrar datos
          </button>
          <p v-if="!anonimo && r.saldo > 0" class="suave pequeno">Si la persona pide borrar sus datos, se puede hacer cuando ya no deba nada.</p>
        </div>
      </template>
    </main>

    <!-- Corregir fiado -->
    <HojaInferior :abierta="!!fiadoAbierto" :titulo="fiadoAbierto ? `Fiado del ${fechaLarga(fiadoAbierto.fiado.fecha)}` : ''" @cerrar="fiadoAbierto = null" @enviar="guardarFiado">
      <template v-if="fiadoAbierto">
        <div class="recuadro valor-fijo">
          <span class="suave">Valor fiado</span>
          <strong class="monto">{{ pesos(fiadoAbierto.fiado.valor) }}</strong>
          <span class="suave pequeno">El valor no se cambia. Si está mal, anule este fiado y regístrelo de nuevo.</span>
        </div>
        <label class="campo">
          ¿Qué se llevó?
          <textarea v-model="descripcion" maxlength="255" />
        </label>
        <label class="campo">
          ¿Cuándo va a pagar?
          <input v-model="fechaPago" type="date" :min="fiadoAbierto.fiado.fecha" />
        </label>
        <p v-if="errorFiado" class="mensaje error" role="alert">{{ errorFiado }}</p>
        <button type="button" class="boton-texto peligro" @click="anularEsteFiado"><IconTrash :size="20" aria-hidden="true" /> Anular este fiado</button>
      </template>
      <template #acciones>
        <button type="button" class="boton secundario" @click="fiadoAbierto = null">Cancelar</button>
        <button class="boton">Guardar</button>
      </template>
    </HojaInferior>

    <!-- Corregir nombre y teléfono -->
    <HojaInferior :abierta="corrigiendo" titulo="Corregir datos" @cerrar="corrigiendo = false" @enviar="guardarDatos">
      <label class="campo">
        Nombre del cliente
        <span class="control"><input v-model="nombre" autocomplete="off" maxlength="120" /></span>
      </label>
      <label class="campo">
        Número de celular
        <span class="control"><input v-model="nuevoTelefono" type="tel" inputmode="numeric" autocomplete="off" /></span>
      </label>
      <p v-if="errorDatos" class="mensaje error" role="alert">{{ errorDatos }}</p>
      <template #acciones>
        <button type="button" class="boton secundario" @click="corrigiendo = false">Cancelar</button>
        <button class="boton">Guardar</button>
      </template>
    </HojaInferior>
  </div>
</template>

<style scoped>
/* ---------- Portada: verde; roja si está vencido, ámbar si paga hoy ---------- */
.portada {
  display: grid;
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

.portada-nombres strong {
  font-size: 1.1rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.portada-nombres span {
  font-size: 0.85rem;
  color: rgb(255 255 255 / 0.8);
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

.portada-saldo {
  display: grid;
}

.portada-nombre,
.portada-detalle {
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.85);
}

.portada-valor {
  font-size: 2.3rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.pagado {
  display: grid;
}

.pagado-barra {
  display: block;
  height: 6px;
  margin-bottom: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: rgb(255 255 255 / 0.2);
}

.pagado-barra i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: #ffffff;
}

.pagado-texto {
  font-size: 0.82rem;
  color: rgb(255 255 255 / 0.8);
}

.portada-acciones {
  display: flex;
}

.abonar {
  flex: 1;
  min-width: 0;
  min-height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 10px;
  font-weight: 700;
  color: var(--portada-tinta);
  text-decoration: none;
  background: #ffffff;
  border-radius: var(--radio-control);
  transition-property: transform, background-color;
  transition-duration: 150ms;
}

.abonar svg {
  flex: none;
  margin-right: 6px;
}

.portada.mal .abonar {
  color: var(--error-tinta);
}

.portada.aviso .abonar {
  color: #8a5a0b;
}

.abonar:hover {
  background: var(--superficie-suave);
}

.abonar:active {
  transform: scale(0.98);
}

.redondo {
  width: 54px;
  height: 54px;
  flex: none;
  display: grid;
  place-items: center;
  color: #ffffff;
  text-decoration: none;
  background: rgb(255 255 255 / 0.14);
  border: 1px solid rgb(255 255 255 / 0.22);
  border-radius: var(--radio-control);
}

.redondo + .redondo {
  margin-left: 10px;
}

/* ---------- Atajos: pagó todo y otro fiado ---------- */
.atajos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
}

.atajo {
  display: block;
  min-width: 0;
  padding: 14px;
  font: inherit;
  text-align: left;
  color: var(--texto);
  text-decoration: none;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  cursor: pointer;
  transition-property: border-color, transform;
  transition-duration: 150ms;
}

.atajo:hover {
  border-color: var(--primario-200);
}

.atajo:active {
  transform: scale(0.98);
}

.atajo-icono {
  width: 38px;
  height: 38px;
  margin-bottom: 8px;
  display: grid;
  place-items: center;
  color: var(--primario-700);
  background: var(--primario-50);
  border-radius: 12px;
}

.atajo strong,
.atajo > span:last-child {
  display: block;
}

.atajo > span:last-child {
  font-size: 0.82rem;
  color: var(--texto-suave);
}

/* ---------- Movimientos ---------- */
.grupo-titulo {
  margin: 4px 0 -4px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--texto-suave);
}

.movimientos {
  list-style: none;
  margin: 0;
  padding: 0;
}

.movimientos li + li {
  border-top: 1px solid var(--linea);
}

/* El botón no es contenedor flex (Android 7): ícono y valor con posición absoluta, textos en bloques */
.fila {
  position: relative;
  display: block;
  width: 100%;
  min-height: 64px;
  padding: 12px 100px 12px 52px;
  font: inherit;
  text-align: left;
  color: inherit;
  background: none;
  border: none;
  cursor: pointer;
}

.fila:disabled {
  cursor: default;
}

.fila-icono {
  position: absolute;
  left: 0;
  top: 50%;
  width: 40px;
  height: 40px;
  margin-top: -20px;
  display: grid;
  place-items: center;
  color: var(--texto-suave);
  background: var(--superficie-suave);
  border-radius: 12px;
}

.fila-icono.fiado {
  color: var(--aviso-fuerte);
  background: var(--aviso-fondo);
}

.fila-icono.abono {
  color: var(--primario-700);
  background: var(--primario-50);
}

.fila-icono.nequi {
  color: var(--medio-nequi-texto);
  background: var(--medio-nequi-fondo);
}

.fila-titulo {
  display: block;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.fila-dato {
  display: block;
  font-size: 0.84rem;
  color: var(--texto-suave);
}

.fila-dato .ok {
  font-weight: 600;
  color: var(--primario-700);
}

.fila-valor {
  position: absolute;
  right: 0;
  top: 50%;
  margin-top: -0.7em;
  font-weight: 700;
  white-space: nowrap;
}

.fila-valor.abono {
  color: var(--primario-700);
}

.vacio {
  margin: 0;
  font-size: 0.92rem;
  color: var(--texto-suave);
}

.linea-saldo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  font-weight: 600;
  background: var(--superficie-suave);
  border-radius: 12px;
}

.linea-saldo strong {
  font-size: 1.25rem;
}

.ayuda {
  margin: 0;
}

.titulo-anulados {
  font-size: 1rem;
  color: var(--texto-suave);
}

.anulados .fila {
  cursor: default;
}

.anulados .fila-titulo,
.anulados .fila-valor {
  text-decoration: line-through;
  color: var(--texto-tenue);
}

.pie {
  display: grid;
  justify-items: center;
  gap: 4px;
  text-align: center;
}

.peligro {
  color: var(--error);
}

.peligro:hover {
  background: var(--error-fondo);
}

.valor-fijo {
  display: grid;
  gap: 2px;
}

.valor-fijo strong {
  font-size: 1.4rem;
}

/* Celulares angostos */
@media (max-width: 360px) {
  .portada-valor {
    font-size: 2rem;
  }

  .portada-avatar {
    width: 42px;
    height: 42px;
    margin-right: 10px;
  }

  .redondo {
    width: 48px;
    height: 48px;
  }

  .redondo + .redondo {
    margin-left: 8px;
  }

  .abonar {
    margin-right: 8px;
    font-size: 0.95rem;
    white-space: nowrap;
  }

  /* Sin el ícono, "Registrar abono" cabe en un renglón junto a Llamar y WhatsApp */
  .abonar svg {
    display: none;
  }

  .portada-nombres span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .portada-estado {
    padding: 3px 10px;
  }

  .fila {
    padding-right: 88px;
  }
}
</style>
