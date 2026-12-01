<script setup lang="ts">
import { computed, ref } from 'vue'
import { IconAlertTriangle, IconChevronRight, IconPlus, IconSearch, IconUsers } from '@tabler/icons-vue'
import BarraSuperior from '../components/BarraSuperior.vue'
import EstadoSincronizacion from '../components/EstadoSincronizacion.vue'
import NavegacionInferior from '../components/NavegacionInferior.vue'
import AvisoSuscripcion from '../components/AvisoSuscripcion.vue'
import { fechaCorta, hoy as fechaHoy, pesos } from '../calculos'
import { coincideBusqueda, NOMBRE_ESTADO, pagaHoy, textoPlazo, type ResumenDeudor } from '../deudas'
import { useDeudoresStore } from '../stores/deudores'
import { useSesionStore } from '../stores/sesion'
import { useSincronizacionStore } from '../stores/sincronizacion'
import { useSalir } from '../composables/salir'

// RF-31 a RF-33 y RF-41: quién debe, cuánto y desde cuándo; los vencidos primero
const deudores = useDeudoresStore()
const sesion = useSesionStore()
const sync = useSincronizacionStore()
const salir = useSalir()

const t = computed(() => deudores.totales)
const resumenTotales = computed(() => (t.value.personas === 1 ? '1 persona le debe' : `${t.value.personas} personas le deben`))

/*
 * Filtro por estado (la lista ya trae primero a los vencidos, RF-41) y búsqueda por nombre o
 * teléfono (RF-33). "Por cobrar" son los que deben y todavía no se vencen (con o sin abonos).
 */
type Filtro = 'todos' | 'vencidos' | 'por_cobrar' | 'pagaron'
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'vencidos', texto: 'Vencidos' },
  { valor: 'por_cobrar', texto: 'Por cobrar' },
  { valor: 'pagaron', texto: 'Pagaron' },
]
const enFiltro = (d: ResumenDeudor, f: Filtro) =>
  f === 'todos' || (f === 'vencidos' ? d.estado === 'vencido' : f === 'pagaron' ? d.estado === 'pagado' : d.estado === 'pendiente' || d.estado === 'abono')

const filtro = ref<Filtro>('todos')
const busqueda = ref('')
const visibles = computed(() => deudores.lista.filter((d) => enFiltro(d, filtro.value) && coincideBusqueda(d, busqueda.value)))
const conteo = computed(() => {
  const r = {} as Record<Filtro, number>
  for (const f of FILTROS) r[f.valor] = deudores.lista.filter((d) => enFiltro(d, f.valor)).length
  return r
})
// Lo que suman los vencidos y los que están por cobrar, para la portada
const sumaDe = (f: Filtro) => deudores.lista.filter((d) => enFiltro(d, f)).reduce((s, d) => s + d.saldo, 0)
const vencido = computed(() => sumaDe('vencidos'))
const porCobrar = computed(() => sumaDe('por_cobrar'))

// Al tocar una cifra de la portada se filtra la lista y se baja hasta ella
const lista = ref<HTMLElement | null>(null)
function verFiltro(f: Filtro) {
  filtro.value = f
  lista.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// "Fió el 28 oct · venció hace 12 días", "Fió el 18 nov · paga hoy"
const hoy = fechaHoy()
function detalle(d: ResumenDeudor): string {
  const fio = d.fioEl ? `Fió el ${fechaCorta(d.fioEl)}` : ''
  if (d.estado === 'pagado') return d.pagoEl ? `${fio} · pagó el ${fechaCorta(d.pagoEl)}` : fio
  if (!d.pagaEl) return fio
  return `${fio} · ${textoPlazo(d.pagaEl, d.estado === 'vencido', hoy)}`
}

// Cuánto lleva pagado de lo que debía (para la barrita de los que abonaron)
const pagado = (d: ResumenDeudor) => (d.debia > 0 ? Math.min(100, Math.max(0, ((d.debia - d.saldo) / d.debia) * 100)) : 0)

// Iniciales para el cuadrito de cada persona: "Carlos Pérez" → "CP"
const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .filter((p) => /^[a-záéíóúñ]/i.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
</script>

<template>
  <div class="con-navegacion">
    <BarraSuperior :titulo="sesion.usuario?.negocio?.nombre ?? 'Mi negocio'" @salir="salir">
      <EstadoSincronizacion />
    </BarraSuperior>

    <main class="pantalla">
      <p v-if="sync.soloConsulta" class="mensaje aviso" role="alert">
        <IconAlertTriangle :size="22" aria-hidden="true" />
        Por ahora solo puede consultar. No puede registrar fiados ni abonos.
      </p>

      <AvisoSuscripcion />

      <!-- RF-32: portada con el total por cobrar -->
      <section class="portada" aria-labelledby="titulo-deudores">
        <div class="portada-fila">
          <div class="portada-textos">
            <h2 id="titulo-deudores" class="portada-titulo">Deudores</h2>
            <span class="portada-nombre">Total por cobrar</span>
            <strong class="portada-valor monto">{{ pesos(t.total) }}</strong>
            <span class="portada-detalle">{{ resumenTotales }}</span>
          </div>
          <span class="portada-icono" aria-hidden="true"><IconUsers :size="26" /></span>
        </div>

        <div v-if="deudores.lista.length" class="portada-cifras">
          <button type="button" class="portada-cifra mal" @click="verFiltro('vencidos')">
            <strong class="monto">{{ pesos(vencido) }}</strong>
            {{ conteo.vencidos }} {{ conteo.vencidos === 1 ? 'vencido' : 'vencidos' }}
          </button>
          <button type="button" class="portada-cifra" @click="verFiltro('por_cobrar')">
            <strong class="monto">{{ pesos(porCobrar) }}</strong>
            {{ conteo.por_cobrar }} por cobrar
          </button>
        </div>

        <RouterLink v-if="!sync.soloConsulta" :to="{ name: 'nuevo-fiado' }" class="nuevo">
          <IconPlus :size="22" :stroke-width="2.5" aria-hidden="true" />
          Nuevo fiado
        </RouterLink>
      </section>

      <template v-if="deudores.lista.length">
        <section ref="lista" class="grupo" aria-label="Lista de deudores">
          <!-- RF-33 -->
          <label class="campo buscar">
            <span class="oculto">Buscar</span>
            <span class="control">
              <IconSearch class="icono" :size="22" aria-hidden="true" />
              <input v-model="busqueda" type="search" placeholder="Nombre o teléfono" autocomplete="off" />
            </span>
          </label>

          <div class="filtros" role="group" aria-label="Mostrar">
            <button
              v-for="f in FILTROS"
              :key="f.valor"
              type="button"
              class="filtro"
              :class="{ activo: filtro === f.valor }"
              :aria-pressed="filtro === f.valor"
              @click="filtro = f.valor"
            >
              {{ f.texto }} <span class="filtro-cifra">{{ conteo[f.valor] }}</span>
            </button>
          </div>

          <ul v-if="visibles.length" class="lista">
            <li v-for="d in visibles" :key="d.deudor.id">
              <RouterLink :to="{ name: 'deudor', params: { id: d.deudor.id } }" class="deudor" :class="[d.estado, { 'paga-hoy': pagaHoy(d, hoy) }]">
                <span class="avatar" aria-hidden="true">{{ iniciales(d.nombre) || '?' }}</span>
                <span class="izquierda">
                  <strong class="nombre">{{ d.nombre }}</strong>
                  <span class="dato">{{ detalle(d) }}</span>
                  <template v-if="d.estado === 'abono'">
                    <span class="abonado" aria-hidden="true"><i :style="{ width: `${pagado(d)}%` }" /></span>
                    <span class="dato">Debía {{ pesos(d.debia) }}</span>
                  </template>
                </span>
                <span class="derecha">
                  <strong class="monto">{{ pesos(d.saldo) }}</strong>
                  <span v-if="pagaHoy(d, hoy)" class="etiqueta aviso">Paga hoy</span>
                  <span v-else class="etiqueta" :class="d.estado">{{ NOMBRE_ESTADO[d.estado] }}</span>
                </span>
                <IconChevronRight class="flecha" :size="20" aria-hidden="true" />
              </RouterLink>
            </li>
          </ul>
          <p v-else class="tarjeta vacio">
            {{ busqueda.trim() ? 'No hay deudores con ese nombre o teléfono.' : 'No hay deudores en este grupo.' }}
          </p>
        </section>
      </template>

      <section v-else-if="!deudores.cargando" class="tarjeta vacio-inicial">
        <span class="icono-grande" aria-hidden="true"><IconUsers :size="32" /></span>
        <h3>Todavía no le ha fiado a nadie</h3>
        <p class="suave">Cuando le fíe a un cliente, toque «Nuevo fiado» y aquí verá cuánto le deben y cuándo le van a pagar.</p>
      </section>
    </main>

    <NavegacionInferior />
  </div>
</template>

<style scoped>
/* ---------- Portada (mismo estilo que las demás pantallas) ---------- */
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

.portada-fila {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.portada-textos {
  min-width: 0;
  display: grid;
}

.portada-titulo {
  margin-bottom: 8px;
  font-size: 1.05rem;
  font-weight: 600;
}

.portada-nombre,
.portada-detalle {
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.8);
}

.portada-valor {
  font-size: 2.2rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.portada-icono {
  width: 52px;
  height: 52px;
  flex: none;
  margin-left: 12px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: rgb(255 255 255 / 0.14);
}

/* Dos cifras: lo vencido y lo que está por cobrar. Al tocarlas filtran la lista.
   El botón no es contenedor grid ni flex (Android 7): la cifra va en un bloque */
.portada-cifras {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.portada-cifra {
  display: block;
  min-width: 0;
  padding: 10px 12px;
  font: inherit;
  font-size: 0.8rem;
  text-align: left;
  color: rgb(255 255 255 / 0.85);
  background: rgb(255 255 255 / 0.1);
  border: 1px solid rgb(255 255 255 / 0.14);
  border-radius: 12px;
  cursor: pointer;
}

.portada-cifra strong {
  display: block;
  font-size: 1.15rem;
  line-height: 1.25;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.portada-cifra.mal strong {
  color: #ffb4ad;
}

.nuevo {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  font-weight: 700;
  color: var(--portada-tinta);
  text-decoration: none;
  background: #ffffff;
  border-radius: var(--radio-control);
  transition-property: transform, background-color;
  transition-duration: 150ms;
}

.nuevo svg {
  margin-right: 6px;
}

.nuevo:hover {
  background: var(--primario-50);
}

.nuevo:active {
  transform: scale(0.98);
}

/* ---------- Lista ---------- */
.grupo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  scroll-margin-top: 80px;
}

.buscar input {
  padding-left: 46px;
}

.oculto {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Filtros: una fila que se desliza si no cabe */
.filtros {
  display: flex;
  margin: 0 -16px;
  padding: 0 16px 2px;
  overflow-x: auto;
  scrollbar-width: none;
}

.filtros::-webkit-scrollbar {
  display: none;
}

.filtro {
  flex: none;
  min-height: 40px;
  margin-right: 8px;
  padding: 0 14px;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--texto-suave);
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-pildora);
  cursor: pointer;
}

.filtro.activo {
  color: var(--boton-texto);
  background: var(--boton-fondo);
  border-color: var(--boton-fondo);
}

.filtro-cifra {
  margin-left: 4px;
  font-weight: 500;
  opacity: 0.7;
}

/* Una sola tarjeta con renglones (como la lista de movimientos de un banco) */
.lista {
  list-style: none;
  margin: 0;
  padding: 0 0 0 14px;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  overflow: hidden;
}

.lista li + li .deudor {
  border-top: 1px solid var(--linea);
}

/* Sin "gap" en flex (Android 7): la separación va con márgenes */
.deudor {
  --tono: var(--texto-suave);
  --tono-fondo: var(--superficie-suave);
  display: flex;
  align-items: center;
  min-height: 76px;
  padding: 12px 10px 12px 0;
  color: inherit;
  text-decoration: none;
  transition-property: background-color;
  transition-duration: 150ms;
}

.deudor.vencido {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
}

.deudor.abono {
  --tono: var(--info-texto);
  --tono-fondo: var(--info-fondo);
}

.deudor.paga-hoy {
  --tono: var(--aviso-texto);
  --tono-fondo: var(--aviso-fondo);
}

.deudor.pagado {
  --tono: var(--cerrado-texto);
  --tono-fondo: var(--cerrado);
}

.deudor:active {
  background: var(--superficie-suave);
}

.avatar {
  width: 44px;
  height: 44px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: 14px;
}

.izquierda {
  flex: 1;
  min-width: 0;
  display: grid;
}

.nombre {
  font-size: 1rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dato {
  font-size: 0.84rem;
  color: var(--texto-suave);
}

/* Barrita de lo que lleva pagado */
.abonado {
  display: block;
  height: 5px;
  max-width: 140px;
  margin: 5px 0 3px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--superficie-suave);
}

.abonado i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--abono);
}

.derecha {
  display: grid;
  justify-items: end;
  gap: 4px;
  margin-left: 10px;
}

.derecha .monto {
  font-size: 1.02rem;
  font-weight: 700;
  white-space: nowrap;
}

.deudor.vencido .derecha .monto {
  color: var(--error);
}

.deudor.pagado .derecha .monto {
  color: var(--texto-tenue);
  font-weight: 500;
}

.flecha {
  flex: none;
  margin-left: 4px;
  color: var(--texto-tenue);
}

.vacio {
  margin: 0;
  text-align: center;
  color: var(--texto-suave);
}

.vacio-inicial {
  justify-items: center;
  text-align: center;
  padding: 28px 20px;
}

.icono-grande {
  width: 64px;
  height: 64px;
  display: grid;
  place-items: center;
  border-radius: 20px;
  color: var(--primario-700);
  background: var(--primario-50);
}

/* Celulares angostos: un poco más compacto */
@media (max-width: 360px) {
  .portada-valor {
    font-size: 1.9rem;
  }

  .portada-cifra strong {
    font-size: 1rem;
  }

  /* El nombre hasta en dos renglones (en vez de cortarlo enseguida con "...") */
  .avatar {
    width: 38px;
    height: 38px;
    margin-right: 10px;
    font-size: 0.8rem;
    border-radius: 12px;
  }

  .nombre {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: normal;
    line-height: 1.25;
  }

  .derecha .monto {
    font-size: 0.95rem;
  }
}
</style>
