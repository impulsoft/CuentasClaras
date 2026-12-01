<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  IconAlertTriangle,
  IconCash,
  IconChevronLeft,
  IconChevronRight,
  IconCreditCard,
  IconDeviceMobile,
  IconEye,
  IconHandStop,
  IconMoodEmpty,
  IconReceiptOff,
  IconTrash,
  IconUserDollar,
  IconWallet,
} from '@tabler/icons-vue'
import BarraVolver from '../components/BarraVolver.vue'
import CalendarioMes from '../components/CalendarioMes.vue'
import {
  estadoDelDia,
  fechaCorta,
  fechaDe,
  fechaLarga,
  hoy as fechaHoy,
  mejorYPeor,
  mesVecino,
  nombreMes,
  pesos,
  totalDelMes,
  totalesDelDia,
  type DatosPago,
  type ResumenDia,
} from '../calculos'
import { useAdminApi, type MesNegocio } from '../admin'
import { ErrorApi } from '../api'

// RF-07: el admin ve los cierres de un negocio en solo lectura. De los abonos, solo el total del día (RN-26).
const props = defineProps<{ id: string }>()
const api = useAdminApi()

const hoy = fechaHoy()
const anio = ref(Number(hoy.slice(0, 4)))
const mes = ref(Number(hoy.slice(5, 7)))
const seleccionado = ref(hoy)
const datos = ref<MesNegocio | null>(null)
const nombreNegocio = ref('')
const error = ref('')

async function cargar() {
  error.value = ''
  datos.value = null
  try {
    const [delMes, negocio] = await Promise.all([api.mes(props.id, anio.value, mes.value), nombreNegocio.value ? null : api.negocio(props.id)])
    datos.value = delMes
    if (negocio) nombreNegocio.value = negocio.nombre
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: esta consulta necesita internet.' : 'No se pudieron cargar los cierres.'
  }
}
watch([anio, mes], cargar, { immediate: true })

const ultimoDia = computed(() => new Date(Date.UTC(anio.value, mes.value, 0)).getUTCDate())
const pagosDe = (fecha: string): DatosPago[] =>
  (datos.value?.pagos ?? []).filter((p) => p.fecha === fecha).map((p) => ({ ...p, estado: 'confirmado' as const }))
const cierreDe = (fecha: string) => datos.value?.cierres.find((c) => c.fecha === fecha)

const resumen = computed<ResumenDia[]>(() => {
  const dias: ResumenDia[] = []
  for (let dia = 1; dia <= ultimoDia.value; dia++) {
    const fecha = fechaDe(anio.value, mes.value, dia)
    const cierre = cierreDe(fecha)
    dias.push({ fecha, estado: estadoDelDia(fecha, hoy, cierre), total: totalesDelDia(cierre, pagosDe(fecha)).total })
  }
  return dias
})
const porFecha = computed(() => new Map(resumen.value.map((d) => [d.fecha, d])))
const mejorPeor = computed(() => mejorYPeor(resumen.value))

// Cifras del mes para la portada
const totalMes = computed(() => totalDelMes(resumen.value))
const diasPasados = computed(() => resumen.value.filter((d) => d.estado !== 'futuro').length)
const diasCerrados = computed(() => resumen.value.filter((d) => d.estado === 'cerrado').length)
const promedioDia = computed(() => (diasCerrados.value ? Math.round(totalMes.value / diasCerrados.value) : null))
const mejorDia = computed(() => {
  const fecha = mejorPeor.value.mejor
  return fecha ? { fecha, total: porFecha.value.get(fecha)?.total ?? 0 } : null
})
const esMesActual = computed(() => `${anio.value}-${String(mes.value).padStart(2, '0')}` === hoy.slice(0, 7))

function cambiarMes(paso: 1 | -1) {
  const vecino = mesVecino(anio.value, mes.value, paso)
  anio.value = vecino.anio
  mes.value = vecino.mes
  // En el mes actual queda hoy; en otro mes, el día 1
  const primero = fechaDe(vecino.anio, vecino.mes, 1)
  seleccionado.value = hoy.slice(0, 7) === primero.slice(0, 7) ? hoy : primero
}

// Detalle del día seleccionado
const dia = computed(() => {
  const cierre = cierreDe(seleccionado.value)
  const totales = totalesDelDia(cierre, pagosDe(seleccionado.value))
  return { cierre, totales, abonos: datos.value?.abonos_por_dia[seleccionado.value] ?? 0 }
})
const tieneCierre = computed(() => !!dia.value.cierre && !dia.value.cierre.no_abrio)

// Cierres de este día que el dueño eliminó (puede haber más de uno si lo rehízo varias veces)
const eliminadosDelDia = computed(() => (datos.value?.eliminados ?? []).filter((e) => e.fecha === seleccionado.value))
const cuando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''

// Lo que se contó en la caja (los días del cuaderno o de Excel solo traen el total, RN-35)
const filasCaja = computed(() => {
  const c = dia.value.cierre
  if (!c || c.no_abrio || c.tipo === 'historico') return []
  return [
    { etiqueta: 'Base inicial', valor: c.base ?? 0, icono: IconWallet },
    { etiqueta: 'Efectivo contado', valor: c.efectivo ?? 0, icono: IconCash },
    { etiqueta: 'Plata que sacó de la caja', valor: c.salida_caja, icono: IconReceiptOff },
  ]
})

// Cómo se repartió lo vendido: los mismos colores que ve el dueño
const COLORES = { efectivo: 'var(--medio-efectivo)', nequi: 'var(--medio-nequi)', otros: 'var(--medio-otros)', sinDetalle: 'var(--medio-sin-detalle)' }
const partes = computed(() => {
  const t = dia.value.totales
  const lista = [
    { clave: 'efectivo', nombre: 'Efectivo', valor: t.efectivo, color: COLORES.efectivo, icono: IconCash },
    { clave: 'nequi', nombre: 'Nequi', valor: t.nequi, color: COLORES.nequi, icono: IconDeviceMobile },
    { clave: 'otros', nombre: 'Otros pagos', valor: t.otros, color: COLORES.otros, icono: IconCreditCard },
    { clave: 'sinDetalle', nombre: 'Sin detalle', valor: t.sinDetalle, color: COLORES.sinDetalle, icono: IconReceiptOff },
  ].filter((p) => p.valor > 0)
  const suma = lista.reduce((s, p) => s + p.valor, 0)
  return lista.map((p) => ({ ...p, porcentaje: suma ? (p.valor / suma) * 100 : 0 }))
})

const fechaTitulo = computed(() => {
  const texto = fechaLarga(seleccionado.value)
  return seleccionado.value === hoy ? `Hoy, ${texto}` : `${texto[0]!.toUpperCase()}${texto.slice(1)}`
})
</script>

<template>
  <div>
    <BarraVolver :titulo="nombreNegocio || 'Cierres'" :volver-a="{ name: 'admin-negocio', params: { id } }" />

    <main class="pantalla">
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>

      <!-- Portada: el mes, su total y cómo le fue -->
      <section class="portada" aria-label="Resumen del mes">
        <div class="portada-arriba">
          <span class="solo-consulta"><IconEye :size="16" aria-hidden="true" /> Solo consulta</span>
        </div>
        <nav class="mes" aria-label="Cambiar de mes">
          <button type="button" class="flecha" aria-label="Mes anterior" @click="cambiarMes(-1)"><IconChevronLeft :size="24" /></button>
          <div class="mes-textos">
            <h2>{{ nombreMes(mes) }} {{ anio }}</h2>
            <strong class="mes-total monto">{{ datos ? pesos(totalMes) : '–' }}</strong>
            <span class="mes-nota">vendido {{ esMesActual ? 'en lo que va del mes' : 'en el mes' }}</span>
          </div>
          <button type="button" class="flecha" aria-label="Mes siguiente" @click="cambiarMes(1)"><IconChevronRight :size="24" /></button>
        </nav>
        <div class="portada-cifras">
          <div class="portada-cifra">
            <strong class="monto">{{ datos ? `${diasCerrados}/${diasPasados}` : '–' }}</strong>
            <span>Días cerrados</span>
          </div>
          <div class="portada-cifra">
            <strong class="monto">{{ datos && promedioDia !== null ? pesos(promedioDia) : '–' }}</strong>
            <span>Promedio al día</span>
          </div>
          <div class="portada-cifra">
            <strong class="monto">{{ mejorDia ? pesos(mejorDia.total) : '–' }}</strong>
            <span>{{ mejorDia ? `Mejor día: ${fechaCorta(mejorDia.fecha)}` : 'Mejor día' }}</span>
          </div>
        </div>
      </section>

      <!-- Calendario -->
      <section class="tarjeta calendario-tarjeta" aria-label="Calendario del mes">
        <CalendarioMes
          :anio="anio"
          :mes="mes"
          :hoy="hoy"
          :seleccionado="seleccionado"
          :dias="porFecha"
          :mejor="mejorPeor.mejor"
          :peor="mejorPeor.peor"
          @seleccionar="seleccionado = $event"
        />
      </section>

      <!-- Detalle del día tocado -->
      <section v-if="datos && seleccionado <= hoy" class="tarjeta dia" aria-labelledby="titulo-dia">
        <div class="dia-cabecera">
          <h2 id="titulo-dia">{{ fechaTitulo }}</h2>
          <span v-if="tieneCierre" class="etiqueta cerrado">Cerrado</span>
          <span v-else-if="dia.cierre?.no_abrio" class="etiqueta no_abrio">No abrió</span>
          <span v-else class="etiqueta sin_cierre">Sin cierre</span>
        </div>

        <template v-if="tieneCierre">
          <!-- El total y cómo se repartió -->
          <div class="resumen-dia">
            <span class="resumen-nombre">Total vendido</span>
            <strong class="resumen-valor monto">{{ pesos(dia.totales.total) }}</strong>
            <div v-if="partes.length > 1" class="reparto" aria-hidden="true">
              <span v-for="p in partes" :key="p.clave" :style="{ width: `${p.porcentaje}%`, background: p.color }" />
            </div>
            <ul class="reparto-leyenda">
              <li v-for="p in partes" :key="p.clave">
                <i class="punto" :style="{ background: p.color }" aria-hidden="true" />
                <span class="suave">{{ p.nombre }}</span>
                <strong class="monto">{{ pesos(p.valor) }}</strong>
              </li>
            </ul>
            <p v-if="dia.cierre!.tipo === 'historico'" class="suave pequeno">Del cuaderno o de Excel: solo se conoce el total.</p>
          </div>

          <!-- Caja: lo que se contó -->
          <div v-if="filasCaja.length" class="caja">
            <h3>Caja</h3>
            <ul class="detalle">
              <li v-for="f in filasCaja" :key="f.etiqueta">
                <component :is="f.icono" class="icono-fila" :size="20" aria-hidden="true" />
                <span class="suave">{{ f.etiqueta }}</span>
                <span class="monto">{{ pesos(f.valor) }}</span>
              </li>
            </ul>
          </div>
        </template>

        <!-- Sin cierre o no abrió -->
        <p v-else class="vacio">
          <span class="vacio-icono" aria-hidden="true">
            <IconHandStop v-if="dia.cierre?.no_abrio" :size="26" />
            <IconMoodEmpty v-else :size="26" />
          </span>
          <span>{{ dia.cierre?.no_abrio ? 'Este día el negocio no abrió.' : 'Este día no tiene cierre.' }}</span>
        </p>

        <!-- Cierres eliminados por el dueño ese día -->
        <div v-for="(e, i) in eliminadosDelDia" :key="i" class="eliminado">
          <IconTrash :size="20" aria-hidden="true" class="icono-fila" />
          <span>
            <strong>{{ e.quien ?? 'El dueño' }} eliminó un cierre de este día</strong>
            <span class="eliminado-dato">{{ cuando(e.eliminado_en) }} · Motivo: {{ e.motivo }}</span>
          </span>
        </div>

        <!-- RN-26: solo el total, sin nombres -->
        <p v-if="dia.abonos" class="abonos">
          <IconUserDollar :size="20" aria-hidden="true" class="icono-fila" />
          <span>Abonos de deudores</span>
          <strong class="monto">{{ pesos(dia.abonos) }}</strong>
        </p>
      </section>
    </main>
  </div>
</template>

<style scoped>
/* ---------- Portada (mismo estilo que las demás pantallas del admin) ---------- */
.portada {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding: 14px 12px;
  color: #ffffff;
  border-radius: var(--radio-tarjeta);
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 100% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: auto, 20px 20px;
  box-shadow: 0 10px 24px var(--portada-sombra);
}

.portada-arriba {
  display: flex;
  justify-content: center;
}

.solo-consulta {
  display: inline-block;
  padding: 3px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  color: rgb(255 255 255 / 0.9);
  background: rgb(255 255 255 / 0.14);
  border-radius: var(--radio-pildora);
}

.solo-consulta svg {
  margin-right: 2px;
  vertical-align: -3px;
}

.mes {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.mes-textos {
  flex: 1;
  min-width: 0;
  display: grid;
  text-align: center;
}

.mes h2 {
  font-size: 1rem;
  font-weight: 600;
  text-transform: capitalize;
  color: rgb(255 255 255 / 0.9);
}

.mes-total {
  font-size: 2.1rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.mes-nota {
  font-size: 0.82rem;
  color: rgb(255 255 255 / 0.75);
}

.flecha {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  color: #ffffff;
  background: rgb(255 255 255 / 0.14);
  border: 1px solid rgb(255 255 255 / 0.2);
  border-radius: 14px;
  cursor: pointer;
}

.flecha:hover {
  background: rgb(255 255 255 / 0.22);
}

/* Tres cifras del mes */
.portada-cifras {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.portada-cifra {
  display: grid;
  align-content: start;
  min-width: 0;
  padding: 10px;
  font-size: 0.75rem;
  line-height: 1.3;
  color: rgb(255 255 255 / 0.8);
  background: rgb(255 255 255 / 0.1);
  border: 1px solid rgb(255 255 255 / 0.14);
  border-radius: 12px;
}

.portada-cifra strong {
  font-size: 1.05rem;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- Calendario ---------- */
.calendario-tarjeta {
  padding: 12px 10px;
}

/* ---------- Detalle del día ---------- */
.dia-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dia-cabecera h2 {
  min-width: 0;
  margin-right: 10px;
  font-size: 1.1rem;
}

.dia-cabecera .etiqueta {
  flex: none;
}

.resumen-dia,
.caja {
  display: grid;
  gap: 4px;
  padding: 16px;
  background: var(--superficie-suave);
  border-radius: 14px;
}

.resumen-dia {
  text-align: center;
}

.resumen-nombre {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--texto-suave);
}

.resumen-valor {
  font-size: 2rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

/* Barra repartida por colores (sin "gap" en flex: Android 7) */
.reparto {
  display: flex;
  height: 8px;
  margin: 12px 0 4px;
  overflow: hidden;
  border-radius: 4px;
  background: var(--superficie);
}

.reparto span + span {
  margin-left: 2px;
}

.reparto-leyenda {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
  text-align: left;
}

.reparto-leyenda li {
  display: flex;
  align-items: center;
  min-height: 34px;
  font-size: 0.95rem;
}

.reparto-leyenda .suave {
  flex: 1;
}

.punto {
  width: 10px;
  height: 10px;
  flex: none;
  margin-right: 10px;
  border-radius: 3px;
}

.caja h3 {
  margin-bottom: 4px;
  font-size: 1rem;
}

.detalle {
  list-style: none;
  margin: 0;
  padding: 0;
}

.detalle li {
  display: flex;
  align-items: center;
  min-height: 44px;
  border-top: 1px solid var(--linea);
}

.detalle li .suave {
  flex: 1;
}

.detalle li .monto {
  font-weight: 600;
}

.icono-fila {
  flex: none;
  margin-right: 12px;
  color: var(--texto-tenue);
}

/* Día sin cierre o que no abrió */
.vacio {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 14px;
  color: var(--texto-suave);
  background: var(--superficie-suave);
  border-radius: 14px;
}

.vacio-icono {
  width: 46px;
  height: 46px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  color: var(--texto-tenue);
  background: var(--superficie);
  border-radius: 50%;
}

/* Cierre eliminado por el dueño */
.eliminado {
  display: flex;
  align-items: flex-start;
  padding: 12px 14px;
  color: var(--error);
  background: var(--error-fondo);
  border-radius: 14px;
}

.eliminado .icono-fila {
  margin-top: 2px;
  color: var(--error);
}

.eliminado strong,
.eliminado-dato {
  display: block;
}

.eliminado-dato {
  font-size: 0.85rem;
  color: var(--texto-suave);
}

/* Abonos del día: solo el total */
.abonos {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 12px 14px;
  background: var(--primario-50);
  border-radius: 14px;
}

.abonos span {
  flex: 1;
  color: var(--primario-800);
}

.abonos .icono-fila {
  color: var(--primario-700);
}

.abonos strong {
  color: var(--primario-800);
}

/* Celulares angostos: las tres cifras una debajo de la otra (nombre a la izquierda, valor a la derecha) */
@media (max-width: 360px) {
  .portada-cifras {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }

  .portada-cifra {
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-size: 0.82rem;
  }

  .portada-cifra strong {
    flex: none;
    margin-left: 10px;
    font-size: 1rem;
  }

  .mes-total {
    font-size: 1.8rem;
  }
}
</style>
