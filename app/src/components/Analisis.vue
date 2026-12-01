<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconTrendingDown, IconTrendingUp } from '@tabler/icons-vue'
import GraficaBarras, { type Barra } from './GraficaBarras.vue'
import DesgloseMedios from './DesgloseMedios.vue'
import { fechaLarga, mesVecino, nombreMes, pesos } from '../calculos'
import { analisisAnual, analisisDiario, analisisMensual, compararAnios, diasConCierre, porcentaje, textoMeses, type CierreAnalisis, type PagoAnalisis } from '../analisis'

/*
 * RF-21 a RF-25: análisis por día, mes y año, con el desglose por medio de pago.
 * Lo usan el dueño (con los datos del celular) y el admin (con los del servidor, solo lectura).
 */
const props = defineProps<{ cierres: CierreAnalisis[]; pagos: PagoAnalisis[]; hoy: string }>()

const vista = ref<'dia' | 'mes' | 'anio'>('dia')
const anio = ref(Number(props.hoy.slice(0, 4)))
const mes = ref(Number(props.hoy.slice(5, 7)))
const seleccionada = ref<string | null>(null)
watch([vista, anio, mes], () => (seleccionada.value = null))

const dias = computed(() => diasConCierre(props.cierres, props.pagos, props.hoy))
const diario = computed(() => analisisDiario(dias.value, anio.value, mes.value, props.hoy))
const mensual = computed(() => analisisMensual(dias.value, anio.value, props.hoy))
const anual = computed(() => analisisAnual(dias.value, props.hoy))

const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const diaSemana = (fecha: string) => SEMANA[new Date(`${fecha}T12:00:00Z`).getUTCDay()]!
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const nombreDelMes = (clave: string) => mayuscula(nombreMes(Number(clave.slice(5, 7))))

// Pasar de periodo con las flechas; no se va más allá de hoy
const etiquetaPeriodo = computed(() => (vista.value === 'dia' ? `${mayuscula(nombreMes(mes.value))} ${anio.value}` : String(anio.value)))
const esActual = computed(() => (vista.value === 'dia' ? `${anio.value}-${String(mes.value).padStart(2, '0')}` >= props.hoy.slice(0, 7) : anio.value >= Number(props.hoy.slice(0, 4))))
function mover(paso: 1 | -1) {
  if (vista.value === 'dia') {
    const v = mesVecino(anio.value, mes.value, paso)
    anio.value = v.anio
    mes.value = v.mes
  } else {
    anio.value += paso
  }
}

const resumen = computed(() => {
  if (vista.value === 'dia') {
    const d = diario.value
    return {
      total: d.desglose.total,
      mejor: d.mejor ? { texto: `${mayuscula(diaSemana(d.mejor))} ${fechaLarga(d.mejor)}`, valor: d.dias.find((x) => x.fecha === d.mejor)!.total } : null,
      peor: d.peor ? { texto: `${mayuscula(diaSemana(d.peor))} ${fechaLarga(d.peor)}`, valor: d.dias.find((x) => x.fecha === d.peor)!.total } : null,
      desglose: d.desglose,
    }
  }
  if (vista.value === 'mes') {
    const m = mensual.value
    const valor = (clave: string) => m.meses.find((x) => x.clave === clave)!.desglose.total
    return {
      total: m.desglose.total,
      mejor: m.mejor ? { texto: nombreDelMes(m.mejor), valor: valor(m.mejor) } : null,
      peor: m.peor ? { texto: nombreDelMes(m.peor), valor: valor(m.peor) } : null,
      desglose: m.desglose,
    }
  }
  const total = anual.value.reduce((s, a) => s + a.desglose.total, 0)
  const desglose = anual.value.reduce(
    (s, a) => ({
      efectivo: s.efectivo + a.desglose.efectivo,
      nequi: s.nequi + a.desglose.nequi,
      otros: s.otros + a.desglose.otros,
      sinDetalle: s.sinDetalle + a.desglose.sinDetalle,
      total: s.total + a.desglose.total,
    }),
    { efectivo: 0, nequi: 0, otros: 0, sinDetalle: 0, total: 0 },
  )
  return { total, mejor: null, peor: null, desglose }
})

const barras = computed<Barra[]>(() => {
  if (vista.value === 'dia') {
    const d = diario.value
    return d.dias.map((x, i) => ({
      clave: x.fecha,
      etiqueta: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '',
      titulo: `${mayuscula(diaSemana(x.fecha))} ${fechaLarga(x.fecha)}`,
      valor: x.total,
      marca: x.fecha === d.mejor ? 'mejor' : x.fecha === d.peor ? 'peor' : null,
    }))
  }
  if (vista.value === 'mes') {
    const m = mensual.value
    return m.meses.map((x) => ({
      clave: x.clave,
      etiqueta: nombreDelMes(x.clave).slice(0, 1),
      titulo: `${nombreDelMes(x.clave)} ${anio.value}`,
      valor: x.desglose.total,
      marca: x.clave === m.mejor ? 'mejor' : x.clave === m.peor ? 'peor' : null,
    }))
  }
  return anual.value.map((a) => ({ clave: a.clave, etiqueta: a.clave, titulo: `Año ${a.clave}`, valor: a.desglose.total }))
})

/*
 * RF-21: la lista "tipo cuaderno". Por día (hasta 31 renglones) y por mes va plegada: la gráfica
 * de arriba ya muestra cada día, así que en su lugar sale un resumen con el promedio y un botón
 * para verla completa. Por año son pocos renglones y se muestra abierta.
 */
const listaAbierta = ref(false)
watch([vista, anio, mes], () => (listaAbierta.value = false))
const plegable = computed(() => vista.value !== 'anio')
const conCierre = computed(() => filas.value.filter((f) => !f.apagado).length)
const promedio = computed(() => (conCierre.value ? Math.round(resumen.value.total / conCierre.value) : 0))
const textoResumenLista = computed(() => {
  const unidad = vista.value === 'dia' ? ['día', 'días'] : ['mes', 'meses']
  if (!conCierre.value) return `Ningún ${unidad[0]} con cierre todavía`
  return `${conCierre.value} ${conCierre.value === 1 ? unidad[0] : unidad[1]} con cierre · promedio ${pesos(promedio.value)} por ${unidad[0]}`
})

// RF-21: la lista "tipo cuaderno", con el total de cada día, mes o año
const filas = computed(() => {
  if (vista.value === 'dia') {
    return diario.value.dias
      .filter((x) => x.estado !== 'futuro')
      .map((x) => ({
        clave: x.fecha,
        nombre: `${Number(x.fecha.slice(8))} · ${diaSemana(x.fecha)}`,
        valor: x.estado === 'cerrado' ? pesos(x.total) : x.estado === 'no_abrio' ? 'No abrió' : 'Sin cierre',
        apagado: x.estado !== 'cerrado',
        extra: '',
      }))
      .reverse()
  }
  if (vista.value === 'mes') {
    return mensual.value.meses
      .filter((x) => x.clave <= props.hoy.slice(0, 7))
      .map((x) => ({
        clave: x.clave,
        nombre: nombreDelMes(x.clave),
        valor: x.dias ? pesos(x.desglose.total) : 'Sin cierres',
        apagado: !x.dias,
        extra: x.dias ? `${x.dias} ${x.dias === 1 ? 'día' : 'días'}` : '',
      }))
      .reverse()
  }
  return [...anual.value].reverse().map((a) => ({
    clave: a.clave,
    nombre: a.clave,
    valor: pesos(a.desglose.total),
    apagado: false,
    // El cambio es con los mismos meses de los dos años (por ejemplo, "+12,3 % vs 2025, sep a nov")
    extra:
      a.cambio === null || !a.periodo
        ? ''
        : `${a.cambio >= 0 ? '+' : '−'}${porcentaje(Math.abs(a.cambio))} vs ${Number(a.clave) - 1}` +
          (a.periodo.meses.length === 12 && a.periodo.hastaDia === null ? '' : `, ${textoMeses(a.periodo.meses, true)}`),
  }))
})

// RF-24: comparar dos años cualesquiera (por defecto, los dos más recientes)
const anioA = ref('')
const anioB = ref('')
watch(
  anual,
  (lista) => {
    const claves = lista.map((a) => a.clave)
    if (!claves.includes(anioB.value)) anioB.value = claves[claves.length - 1] ?? ''
    if (!claves.includes(anioA.value)) anioA.value = claves[claves.length - 2] ?? ''
  },
  { immediate: true },
)
const comparacion = computed(() => compararAnios(dias.value, anioA.value, anioB.value, props.hoy))
// "Se comparan los mismos meses en los dos años: septiembre a noviembre (noviembre hasta el día 20)."
const textoPeriodo = computed(() => {
  const { meses, hastaDia } = comparacion.value.periodo
  const hasta = hastaDia === null ? '' : ` (${textoMeses([Number(props.hoy.slice(5, 7))])} hasta el día ${hastaDia})`
  return meses.length === 12 && hastaDia === null
    ? 'Se comparan los dos años completos.'
    : `Se comparan los mismos meses en los dos años: ${textoMeses(meses)}${hasta}.`
})
const cambio = (c: number | null) => (c === null ? '—' : `${c >= 0 ? '+' : '−'}${porcentaje(Math.abs(c))}`)

const titulos = { dia: 'Día a día', mes: 'Mes a mes', anio: 'Año a año' }
// Cifras pequeñas de la portada: cuántos días (meses, años) tuvieron ventas y el promedio
const unidades = { dia: ['día', 'días'], mes: ['mes', 'meses'], anio: ['año', 'años'] }
// Encima del total: qué se está sumando (los días cerrados ya salen en la cifra de abajo)
const textoTotal = computed(() =>
  vista.value === 'dia' ? (esActual.value ? 'Vendido en lo que va del mes' : 'Vendido en el mes') : vista.value === 'mes' ? `Vendido en ${anio.value}` : 'Vendido en todos los años',
)
const textoConCierre = computed(() => {
  const [uno, varios] = unidades[vista.value]
  return `${conCierre.value === 1 ? uno : varios} con ${vista.value === 'dia' ? 'cierre' : 'ventas'}`
})
const nombresMejor = { dia: ['Día de mayor venta', 'Día de menor venta'], mes: ['Mes de mayor venta', 'Mes de menor venta'], anio: ['', ''] }
</script>

<template>
  <div class="analisis">
    <div class="vistas" role="group" aria-label="Ver por">
      <button v-for="(t, v) in { dia: 'Por día', mes: 'Por mes', anio: 'Por año' }" :key="v" type="button" :class="{ activa: vista === v }" :aria-pressed="vista === v" @click="vista = v">
        {{ t }}
      </button>
    </div>

    <!-- Portada: el periodo, lo vendido y dos cifras -->
    <section class="portada" aria-label="Resumen del periodo">
      <nav v-if="vista !== 'anio'" class="periodo" aria-label="Cambiar de periodo">
        <button type="button" class="flecha" :aria-label="vista === 'dia' ? 'Mes anterior' : 'Año anterior'" @click="mover(-1)">
          <IconChevronLeft :size="24" />
        </button>
        <h2>{{ etiquetaPeriodo }}</h2>
        <button type="button" class="flecha" :aria-label="vista === 'dia' ? 'Mes siguiente' : 'Año siguiente'" :disabled="esActual" @click="mover(1)">
          <IconChevronRight :size="24" />
        </button>
      </nav>
      <div class="total">
        <span class="total-nombre">{{ textoTotal }}</span>
        <strong class="total-valor monto">{{ pesos(resumen.total) }}</strong>
      </div>
      <div class="portada-cifras">
        <div class="portada-cifra">
          <strong class="monto">{{ conCierre }}</strong>
          <span>{{ textoConCierre }}</span>
        </div>
        <div class="portada-cifra">
          <strong class="monto">{{ conCierre ? pesos(promedio) : '–' }}</strong>
          <span>Promedio por {{ unidades[vista][0] }}</span>
        </div>
      </div>
    </section>

    <!-- Gráfica, y el mejor y el peor -->
    <section class="tarjeta">
      <GraficaBarras v-model="seleccionada" :barras="barras" />

      <ul v-if="resumen.mejor || resumen.peor" class="extremos">
        <li v-if="resumen.mejor" class="mejor">
          <span class="extremo-icono" aria-hidden="true"><IconTrendingUp :size="20" /></span>
          <span class="extremo-nombre">▲ {{ nombresMejor[vista][0] }}</span>
          <strong class="extremo-valor monto">{{ pesos(resumen.mejor.valor) }}</strong>
          <span class="extremo-fecha">{{ resumen.mejor.texto }}</span>
        </li>
        <li v-if="resumen.peor" class="peor">
          <span class="extremo-icono" aria-hidden="true"><IconTrendingDown :size="20" /></span>
          <span class="extremo-nombre">▼ {{ nombresMejor[vista][1] }}</span>
          <strong class="extremo-valor monto">{{ pesos(resumen.peor.valor) }}</strong>
          <span class="extremo-fecha">{{ resumen.peor.texto }}</span>
        </li>
      </ul>
      <p v-if="vista === 'mes' && resumen.mejor" class="suave pequeno">El mes en curso no cuenta para el de menor venta porque todavía no termina.</p>
    </section>

    <!-- RF-24 -->
    <section v-if="vista === 'anio' && anual.length >= 2" class="tarjeta">
      <h2>Comparar dos años</h2>
      <div class="dos-anios">
        <label class="campo">
          Año
          <span class="control">
            <select v-model="anioA"><option v-for="a in anual" :key="a.clave" :value="a.clave">{{ a.clave }}</option></select>
          </span>
        </label>
        <label class="campo">
          con
          <span class="control">
            <select v-model="anioB"><option v-for="a in anual" :key="a.clave" :value="a.clave">{{ a.clave }}</option></select>
          </span>
        </label>
      </div>
      <template v-if="comparacion.filas.length">
        <p class="suave pequeno">{{ textoPeriodo }}</p>
        <!-- En el celular no caben 4 columnas de cifras grandes: el medio va en su propio renglón -->
        <div class="desliza">
          <table class="comparacion">
            <thead>
              <tr>
                <th scope="col">{{ anioA }}</th>
                <th scope="col">{{ anioB }}</th>
                <th scope="col">Cambio</th>
              </tr>
            </thead>
            <tbody v-for="f in comparacion.filas" :key="f.nombre">
              <tr class="medio">
                <th colspan="3" scope="colgroup">{{ f.nombre }}</th>
              </tr>
              <tr class="cifras">
                <td class="monto">{{ pesos(f.antes) }}</td>
                <td class="monto">{{ pesos(f.despues) }}</td>
                <td class="monto" :class="{ sube: (f.cambio ?? 0) > 0, baja: (f.cambio ?? 0) < 0 }">{{ cambio(f.cambio) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="comparacion.soloTotal" class="suave pequeno">
          Solo se compara el total: en esos meses hay días cargados del cuaderno o de Excel, que no dicen cuánto fue en efectivo, Nequi u otros pagos.
        </p>
      </template>
      <p v-else class="suave">{{ anioA }} y {{ anioB }} no tienen meses con cierres en común, así que no se pueden comparar. Escoja otros años.</p>
    </section>

    <!-- RF-25 -->
    <section v-if="resumen.total > 0" class="tarjeta">
      <h2>Por medio de pago</h2>
      <DesgloseMedios :desglose="resumen.desglose" />
    </section>

    <!-- RF-21 -->
    <section v-if="filas.length" class="tarjeta">
      <h2>{{ titulos[vista] }}</h2>
      <template v-if="plegable">
        <p class="suave">{{ textoResumenLista }}</p>
        <button type="button" class="boton secundario ver-lista" :aria-expanded="listaAbierta" @click="listaAbierta = !listaAbierta">
          {{ listaAbierta ? 'Ocultar la lista' : `Ver los ${filas.length} ${vista === 'dia' ? 'días' : 'meses'}` }}
          <IconChevronDown class="flecha-lista" :class="{ abierta: listaAbierta }" :size="22" aria-hidden="true" />
        </button>
      </template>
      <ul v-if="!plegable || listaAbierta" class="filas">
        <li v-for="f in filas" :key="f.clave" :class="{ apagado: f.apagado }">
          <i class="fila-punto" aria-hidden="true" />
          <span class="nombre">{{ f.nombre }}</span>
          <span v-if="f.extra" class="suave pequeno">{{ f.extra }}</span>
          <span class="monto">{{ f.valor }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.analisis {
  display: grid;
  gap: 16px;
}

.vistas {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  background: var(--superficie-suave);
  border-radius: 14px;
}

.vistas button {
  min-height: 44px;
  font: inherit;
  font-weight: 600;
  color: var(--texto-suave);
  background: none;
  border: none;
  border-radius: 12px;
  cursor: pointer;
  transition-property: background-color, color;
  transition-duration: 150ms;
}

.vistas button.activa {
  color: var(--texto);
  background: var(--superficie);
  box-shadow: var(--sombra-2);
}

/* ---------- Portada (mismo estilo que las demás pantallas) ---------- */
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

.periodo {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.periodo h2 {
  flex: 1;
  min-width: 0;
  margin: 0 8px;
  font-size: 1.05rem;
  font-weight: 600;
  text-align: center;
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

.flecha:hover:not(:disabled) {
  background: rgb(255 255 255 / 0.22);
}

.flecha:disabled {
  opacity: 0.35;
  cursor: default;
}

.total {
  display: grid;
  text-align: center;
}

.total-nombre {
  font-size: 0.85rem;
  color: rgb(255 255 255 / 0.8);
}

.total-valor {
  font-size: 2.2rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.portada-cifras {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.portada-cifra {
  display: grid;
  min-width: 0;
  padding: 10px 12px;
  font-size: 0.78rem;
  color: rgb(255 255 255 / 0.8);
  background: rgb(255 255 255 / 0.1);
  border: 1px solid rgb(255 255 255 / 0.14);
  border-radius: 12px;
}

.portada-cifra strong {
  font-size: 1.15rem;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- Mejor y peor: dos tarjetitas ---------- */
.extremos {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
  gap: 8px;
}

.extremos li {
  --tono: var(--primario-700);
  --tono-fondo: var(--primario-50);
  display: grid;
  align-content: start;
  min-width: 0;
  padding: 12px;
  background: var(--superficie-suave);
  border-radius: 14px;
}

.extremos li.peor {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
}

.extremo-icono {
  width: 34px;
  height: 34px;
  margin-bottom: 8px;
  display: grid;
  place-items: center;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: 10px;
}

.extremo-nombre {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--tono);
}

.extremo-valor {
  font-size: 1.2rem;
  font-weight: 700;
  white-space: nowrap;
}

.extremo-fecha {
  font-size: 0.82rem;
  line-height: 1.3;
  color: var(--texto-suave);
}

.dos-anios {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
}

/* Si en un celular muy angosto la tabla no cabe, se desliza ella sola y no toda la pantalla */
.desliza {
  overflow-x: auto;
}

.comparacion {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92rem;
  font-variant-numeric: tabular-nums;
}

.comparacion th,
.comparacion td {
  padding: 4px;
  text-align: right;
  white-space: nowrap;
}

.comparacion thead th {
  padding-bottom: 8px;
  font-size: 0.85rem;
  color: var(--texto-suave);
  border-bottom: 1px solid var(--linea);
}

.comparacion .medio th {
  padding-top: 12px;
  text-align: left;
  font-weight: 700;
}

.comparacion .cifras td {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--linea);
}

/* Celulares muy pequeños (320 px): cifras un poco más pequeñas para que quepan sin deslizar */
@media (max-width: 340px) {
  .comparacion {
    font-size: 0.8rem;
  }
}

/* El total vendido va primero y resaltado */
.comparacion tbody:first-of-type {
  font-weight: 700;
}

.sube {
  color: var(--primario-700);
}

.baja {
  color: var(--error);
}

.filas {
  list-style: none;
  margin: 0;
  padding: 0;
}

.filas li {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 8px 0;
  border-bottom: 1px solid var(--linea);
}

.filas li:last-child {
  border-bottom: none;
}

/* Puntico verde en los que tienen ventas; gris en los que no */
.fila-punto {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--primario-600);
}

.filas li.apagado .fila-punto {
  background: var(--borde-campo);
}

/* Botón para abrir o cerrar la lista día a día (o mes a mes) */
.ver-lista {
  width: 100%;
  min-height: 48px;
}

.flecha-lista {
  transition-property: transform;
  transition-duration: 200ms;
}

.flecha-lista.abierta {
  transform: rotate(180deg);
}

.filas .nombre {
  flex: 1;
}

.filas .monto {
  font-weight: 700;
}

.filas li.apagado {
  color: var(--texto-tenue);
}

.filas li.apagado .monto {
  font-weight: 500;
}
</style>
