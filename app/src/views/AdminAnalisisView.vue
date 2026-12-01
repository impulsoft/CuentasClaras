<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { IconAlertTriangle, IconChevronRight, IconEye, IconFileSpreadsheet } from '@tabler/icons-vue'
import BarraVolver from '../components/BarraVolver.vue'
import Analisis from '../components/Analisis.vue'
import DescargarExcel from '../components/DescargarExcel.vue'
import { hoy } from '../calculos'
import { useAdminApi, type MesNegocio } from '../admin'
import { ErrorApi } from '../api'
import type { CierreAnalisis, PagoAnalisis } from '../analisis'

// RF-07 / RF-22 a RF-26: el admin ve los análisis de un negocio en solo lectura y puede bajar el Excel
const props = defineProps<{ id: string }>()
const api = useAdminApi()

const nombre = ref('')
const datos = ref<{ cierres: CierreAnalisis[]; pagos: PagoAnalisis[] } | null>(null)
const error = ref('')
const descargando = ref(false)

async function cargar() {
  error.value = ''
  try {
    const [todo, negocio]: [MesNegocio, { nombre: string }] = await Promise.all([api.rango(props.id, '2000-01-01', hoy()), api.negocio(props.id)])
    nombre.value = negocio.nombre
    datos.value = { cierres: todo.cierres, pagos: todo.pagos.map((p) => ({ ...p, estado: 'confirmado' as const })) }
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: los análisis del admin necesitan internet.' : 'No se pudieron cargar los análisis.'
  }
}
onMounted(cargar)
</script>

<template>
  <div>
    <BarraVolver :titulo="nombre || 'Análisis'" :volver-a="{ name: 'admin-negocio', params: { id } }" />
    <main class="pantalla">
      <p class="solo-consulta"><IconEye :size="16" aria-hidden="true" /> Solo consulta</p>
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>
      <p v-else-if="!datos" class="suave">Cargando…</p>
      <Analisis v-if="datos" :cierres="datos.cierres" :pagos="datos.pagos" :hoy="hoy()" />
      <!-- El botón no es contenedor flex (Android 7): ícono y flecha con posición absoluta -->
      <button v-if="datos" type="button" class="excel" @click="descargando = true">
        <span class="excel-icono" aria-hidden="true"><IconFileSpreadsheet :size="24" /></span>
        <strong class="excel-titulo">Descargar en Excel</strong>
        <span class="excel-texto">Todos sus cierres, un día por fila.</span>
        <IconChevronRight class="excel-flecha" :size="20" aria-hidden="true" />
      </button>
    </main>
    <DescargarExcel :abierta="descargando" :ruta="`/admin/negocios/${id}/excel`" @cerrar="descargando = false" />
  </div>
</template>

<style scoped>
.solo-consulta {
  justify-self: center;
  margin: 0;
  padding: 4px 12px;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--primario-800);
  background: var(--primario-50);
  border-radius: var(--radio-pildora);
}

.solo-consulta svg {
  margin-right: 2px;
  vertical-align: -3px;
}

/* Tarjeta "Descargar en Excel" */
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
