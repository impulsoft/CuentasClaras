<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { IconAlertTriangle, IconChevronRight, IconFileSpreadsheet, IconTrophy } from '@tabler/icons-vue'
import BarraVolver from '../components/BarraVolver.vue'
import DescargarExcel from '../components/DescargarExcel.vue'
import { nombreMes, pesos } from '../calculos'
import { useAdminApi, type RecaudoAdmin } from '../admin'
import { ErrorApi } from '../api'

// Lo que ha entrado por las suscripciones en los últimos 12 meses, y el Excel de los pagos
const api = useAdminApi()
const recaudo = ref<RecaudoAdmin | null>(null)
const error = ref('')
const descargando = ref(false)

async function cargar() {
  error.value = ''
  try {
    recaudo.value = await api.recaudo(12)
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: el panel del admin necesita internet.' : 'No se pudo cargar lo recaudado.'
  }
}
onMounted(cargar)

// Los meses desde el primer pago hasta hoy, en orden (el más viejo primero)
const enOrden = computed(() => {
  const lista = recaudo.value?.meses ?? []
  const primero = lista.findIndex((m) => m.total > 0)
  return primero === -1 ? lista.slice(-1) : lista.slice(primero)
})
// Para la lista: el mes actual arriba
const meses = computed(() => enOrden.value.slice().reverse())

// Sin .at(-1): el WebView de Android 7 no lo tiene
const esteMes = computed(() => {
  const lista = recaudo.value?.meses ?? []
  return lista[lista.length - 1] ?? null
})
const mesPasado = computed(() => {
  const lista = recaudo.value?.meses ?? []
  return lista.length > 1 ? lista[lista.length - 2]!.total : null
})
const maximo = computed(() => Math.max(1, ...enOrden.value.map((m) => m.total)))
// Promedio desde el primer mes con pagos (sin contar el mes actual, que todavía no termina)
const promedio = computed(() => {
  const cerrados = enOrden.value.slice(0, -1)
  return cerrados.length ? Math.round(cerrados.reduce((s, m) => s + m.total, 0) / cerrados.length) : null
})
const totalPagos = computed(() => (recaudo.value?.meses ?? []).reduce((s, m) => s + m.pagos, 0))
// El mes en que más entró (solo si hay más de un mes para comparar)
const mejorMes = computed(() => {
  if (enOrden.value.length < 2) return null
  const mejor = enOrden.value.reduce((a, b) => (b.total > a.total ? b : a))
  return mejor.total > 0 ? mejor.mes : null
})

// Gráfica de barras: con muchos meses, solo la primera letra para que quepa en el celular
const barras = computed(() => {
  const corta = enOrden.value.length > 7
  return enOrden.value.map((m, i) => {
    const nombre = nombreMes(Number(m.mes.slice(5, 7)))
    return {
      mes: m.mes,
      letra: corta ? nombre[0]! : nombre.slice(0, 3),
      alto: Math.max(4, (m.total / maximo.value) * 100),
      actual: i === enOrden.value.length - 1,
    }
  })
})

const nombreDe = (mes: string, i: number) => {
  if (i === 0) return 'Este mes'
  const [anio, numero] = mes.split('-').map(Number) as [number, number]
  const nombre = nombreMes(numero)
  return `${nombre[0]!.toUpperCase()}${nombre.slice(1)} ${anio}`
}
const abreviatura = (mes: string) => nombreMes(Number(mes.slice(5, 7))).slice(0, 3)
const textoPagos = (n: number) => (n === 0 ? 'Sin pagos' : n === 1 ? '1 pago' : `${n} pagos`)
</script>

<template>
  <div>
    <BarraVolver titulo="Lo recaudado" :volver-a="{ name: 'admin' }" />
    <main class="pantalla">
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>
      <p v-else-if="!recaudo" class="suave">Cargando…</p>

      <template v-if="recaudo">
        <!-- Portada: este mes en grande y la gráfica de todos los meses -->
        <section class="portada" aria-label="Recaudado este mes">
          <span class="portada-nombre">Recaudado este mes</span>
          <strong class="portada-valor monto">{{ pesos(esteMes?.total ?? 0) }}</strong>
          <span class="portada-detalle">
            {{ textoPagos(esteMes?.pagos ?? 0) }}<template v-if="mesPasado !== null"> · {{ pesos(mesPasado) }} el mes pasado</template>
          </span>
          <span v-if="barras.length > 1" class="grafica" aria-hidden="true">
            <span v-for="b in barras" :key="b.mes" class="grafica-mes" :class="{ actual: b.actual }">
              <span class="grafica-hueco"><i :style="{ height: `${b.alto}%` }" /></span>
              <span class="grafica-letra">{{ b.letra }}</span>
            </span>
          </span>
        </section>

        <!-- Totales -->
        <section class="totales" aria-label="Totales">
          <div class="total">
            <span class="total-nombre">Últimos 12 meses</span>
            <strong class="total-valor monto">{{ pesos(recaudo.total) }}</strong>
            <span class="total-detalle">{{ textoPagos(totalPagos) }}</span>
          </div>
          <div class="total">
            <span class="total-nombre">Promedio al mes</span>
            <strong class="total-valor monto">{{ promedio !== null ? pesos(promedio) : '–' }}</strong>
            <span class="total-detalle">{{ promedio !== null ? 'sin contar este mes' : 'aún no hay meses completos' }}</span>
          </div>
        </section>

        <!-- Mes a mes -->
        <section class="tarjeta" aria-labelledby="titulo-meses">
          <div class="titulo">
            <h2 id="titulo-meses">Mes a mes</h2>
            <span class="suave pequeno">Sin los pagos anulados</span>
          </div>
          <ul class="meses">
            <li v-for="(m, i) in meses" :key="m.mes" :class="{ actual: i === 0 }">
              <span class="calendario" aria-hidden="true">
                <span class="calendario-mes">{{ abreviatura(m.mes) }}</span>
                <span class="calendario-anio">{{ m.mes.slice(0, 4) }}</span>
              </span>
              <div class="mes-cuerpo">
                <div class="renglon">
                  <span class="mes-nombre">
                    {{ nombreDe(m.mes, i) }}
                    <span v-if="m.mes === mejorMes" class="mejor"><IconTrophy :size="13" aria-hidden="true" /> Mejor mes</span>
                  </span>
                  <strong class="monto mes-valor">{{ pesos(m.total) }}</strong>
                </div>
                <div class="progreso" aria-hidden="true"><span :style="{ width: `${(m.total / maximo) * 100}%` }" /></div>
                <span class="mes-pagos">{{ textoPagos(m.pagos) }}</span>
              </div>
            </li>
          </ul>
        </section>

        <!-- Excel. El botón no es contenedor flex (Android 7): ícono y flecha con posición absoluta -->
        <button type="button" class="excel" @click="descargando = true">
          <span class="excel-icono" aria-hidden="true"><IconFileSpreadsheet :size="24" /></span>
          <strong class="excel-titulo">Descargar los pagos en Excel</strong>
          <span class="excel-texto">Un pago por fila, con el negocio, el valor y hasta cuándo le cubre.</span>
          <IconChevronRight class="excel-flecha" :size="20" aria-hidden="true" />
        </button>
      </template>
    </main>

    <DescargarExcel
      :abierta="descargando"
      ruta="/admin/recaudo/excel"
      nombre="pagos-suscripcion"
      inicial="anio"
      descripcion="Un pago por fila: la fecha, el negocio, el valor y hasta cuándo le cubre. Los pagos anulados aparecen con su motivo y sin valor."
      @cerrar="descargando = false"
    />
  </div>
</template>

<style scoped>
/* ---------- Portada (mismo estilo que el inicio del panel) ---------- */
.portada {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  padding: 18px 16px 14px;
  color: #ffffff;
  border-radius: var(--radio-tarjeta);
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 100% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: auto, 20px 20px;
  box-shadow: 0 10px 24px var(--portada-sombra);
}

.portada-nombre,
.portada-detalle {
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.8);
}

.portada-valor {
  font-size: 2.3rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

/* Gráfica: una barra por mes con su letra; la del mes actual en blanco. Sin "gap" en flex (Android 7) */
.grafica {
  display: flex;
  margin-top: 16px;
}

.grafica-mes {
  flex: 1;
  min-width: 0;
  display: grid;
}

.grafica-mes + .grafica-mes {
  margin-left: 6px;
}

.grafica-hueco {
  display: flex;
  align-items: flex-end;
  height: 72px;
}

.grafica-hueco i {
  display: block;
  width: 100%;
  border-radius: 4px 4px 2px 2px;
  background: rgb(255 255 255 / 0.28);
}

.actual .grafica-hueco i {
  background: #ffffff;
}

.grafica-letra {
  margin-top: 4px;
  font-size: 0.7rem;
  text-align: center;
  text-transform: capitalize;
  white-space: nowrap;
  color: rgb(255 255 255 / 0.7);
}

.actual .grafica-letra {
  font-weight: 700;
  color: #ffffff;
}

/* ---------- Totales ---------- */
.totales {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.total {
  display: grid;
  align-content: start;
  min-width: 0;
  padding: 14px;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
}

.total-nombre {
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--texto-suave);
}

.total-valor {
  margin: 2px 0;
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--primario-800);
  white-space: nowrap;
}

.total-detalle {
  font-size: 0.78rem;
  color: var(--texto-tenue);
}

/* Celulares angostos: un poco más pequeño para que "$1.015.000" quepa */
@media (max-width: 360px) {
  .total {
    padding: 12px;
  }

  .total-valor {
    font-size: 1.15rem;
  }

  .portada-valor {
    font-size: 2rem;
  }
}

/* ---------- Mes a mes ---------- */
.titulo {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
}

.titulo h2 {
  margin-right: 10px;
}

.meses {
  list-style: none;
  margin: 0;
  padding: 0;
}

.meses li {
  display: flex;
  align-items: flex-start;
  padding: 12px 0;
}

.meses li + li {
  border-top: 1px solid var(--linea);
}

/* Cuadrito tipo calendario con el mes y el año */
.calendario {
  width: 46px;
  flex: none;
  margin-right: 12px;
  padding: 6px 0;
  display: grid;
  justify-items: center;
  line-height: 1.1;
  color: var(--primario-800);
  background: var(--primario-50);
  border-radius: 12px;
}

.actual .calendario {
  color: var(--boton-texto);
  background: var(--boton-fondo);
}

.calendario-mes {
  font-size: 0.85rem;
  font-weight: 700;
  text-transform: uppercase;
}

.calendario-anio {
  font-size: 0.68rem;
  opacity: 0.75;
}

.mes-cuerpo {
  flex: 1;
  min-width: 0;
  display: grid;
}

.renglon {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

.mes-nombre {
  min-width: 0;
  margin-right: 10px;
  font-weight: 600;
}

.mes-valor {
  flex: none;
  font-weight: 700;
  white-space: nowrap;
}

.mejor {
  display: inline-block;
  margin-left: 4px;
  padding: 1px 8px;
  font-size: 0.72rem;
  font-weight: 700;
  vertical-align: 1px;
  white-space: nowrap;
  color: var(--aviso-fuerte);
  background: var(--aviso-fondo);
  border-radius: var(--radio-pildora);
}

.mejor svg {
  vertical-align: -2px;
}

.progreso {
  height: 8px;
  margin: 8px 0 6px;
  border-radius: 4px;
  background: var(--superficie-suave);
  overflow: hidden;
}

.progreso span {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: var(--primario-600);
}

.mes-pagos {
  font-size: 0.82rem;
  color: var(--texto-suave);
}

/* ---------- Descargar en Excel ---------- */
.excel {
  position: relative;
  display: block;
  width: 100%;
  min-height: 76px;
  padding: 14px 40px 14px 74px;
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

.excel:hover {
  border-color: var(--primario-200);
}

.excel:active {
  transform: scale(0.98);
}

.excel-icono {
  position: absolute;
  left: 14px;
  top: 50%;
  width: 46px;
  height: 46px;
  margin-top: -23px;
  display: grid;
  place-items: center;
  color: var(--primario-700);
  background: var(--primario-50);
  border-radius: 13px;
}

.excel-titulo {
  display: block;
  font-weight: 700;
}

.excel-texto {
  display: block;
  font-size: 0.85rem;
  line-height: 1.35;
  color: var(--texto-suave);
}

.excel-flecha {
  position: absolute;
  right: 14px;
  top: 50%;
  margin-top: -10px;
  color: var(--texto-tenue);
}
</style>
