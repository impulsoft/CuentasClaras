<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  IconAlertTriangle,
  IconBuildingStore,
  IconCalendarDue,
  IconChevronRight,
  IconCircleCheck,
  IconLock,
  IconPhone,
  IconPlus,
  IconReceipt,
  IconSearch,
  IconUser,
} from '@tabler/icons-vue'
import AdminNavegacion from '../components/AdminNavegacion.vue'
import BarraSuperior from '../components/BarraSuperior.vue'
import CampoPesos from '../components/CampoPesos.vue'
import HojaInferior from '../components/HojaInferior.vue'
import { fechaCorta, hoy } from '../calculos'
import {
  contarGrupos,
  haceCuanto,
  filtrarNegocios,
  GRUPOS,
  negocioDesactivado,
  NOMBRE_SUSCRIPCION,
  useAdminApi,
  type GrupoNegocio,
  type NegocioAdmin,
} from '../admin'
import { ErrorApi } from '../api'
import { useSesionStore } from '../stores/sesion'
import { useDialogoStore } from '../stores/dialogo'

// RF-04 / RF-06: todos los negocios, con filtro por estado y búsqueda, y el registro de uno nuevo
const sesion = useSesionStore()
const dialogo = useDialogoStore()
const api = useAdminApi()
const route = useRoute()

const negocios = ref<NegocioAdmin[]>([])
const cargando = ref(true)
const error = ref('')

async function cargar() {
  error.value = ''
  try {
    negocios.value = await api.negocios()
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: el panel del admin necesita internet.' : 'No se pudo cargar la lista.'
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)

// Filtro por estado y búsqueda. Desde el inicio se llega con el grupo ya escogido (?grupo=vencidos).
const busqueda = ref('')
const grupoInicial = GRUPOS.some((g) => g.valor === route.query.grupo) ? (route.query.grupo as GrupoNegocio) : 'todos'
const filtro = ref<GrupoNegocio | 'todos'>(grupoInicial)
const cuenta = computed(() => contarGrupos(negocios.value))
const grupos = computed(() => GRUPOS.filter((g) => g.valor === 'todos' || g.valor === filtro.value || cuenta.value[g.valor] > 0))
// Si el grupo escogido se queda sin negocios (por ejemplo, después de "Ya pagó"), se vuelve a "Todos"
const filtroActivo = computed(() => (filtro.value === 'todos' || cuenta.value[filtro.value] > 0 || cargando.value ? filtro.value : 'todos'))
const visibles = computed(() => filtrarNegocios(negocios.value, filtroActivo.value, busqueda.value))

/*
 * Cómo se ve cada negocio en la lista: el color de su estado (el círculo, la etiqueta y la barrita),
 * cuándo vence y su último cierre. La barrita muestra cuánto le queda de la mensualidad (30 días).
 */
type Tono = 'bien' | 'aviso' | 'mal' | 'apagado'
function estadoDe(n: NegocioAdmin): { texto: string; tono: Tono } {
  if (negocioDesactivado(n)) return { texto: 'Desactivado', tono: 'apagado' }
  if (n.estado === 'bloqueado') return { texto: 'Bloqueado', tono: 'mal' }
  const e = n.suscripcion.estado
  return { texto: NOMBRE_SUSCRIPCION[e], tono: e === 'activa' ? 'bien' : e === 'por_vencer' ? 'aviso' : 'mal' }
}

function vencimientoDe(n: NegocioAdmin): string {
  const { vence_el: vence, dias } = n.suscripcion
  if (!vence || dias === null) return 'Sin pagos'
  if (dias < 0) return `Venció el ${fechaCorta(vence)}`
  if (dias === 0) return 'Vence hoy'
  return `Vence el ${fechaCorta(vence)}`
}

const cierreDe = (n: NegocioAdmin) => (n.actividad.ultimo_cierre ? `Cierre ${haceCuanto(n.actividad.ultimo_cierre, hoy())}` : 'Sin cierres')
const restante = (n: NegocioAdmin) => Math.max(0, Math.min(100, ((n.suscripcion.dias ?? 0) / 30) * 100))

const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

// ---------- RF-04: registrar dueño, negocio y primer pago ----------
const vacio = { nombre_negocio: '', nombre_dueno: '', telefono: '', usuario: '', contrasena: '' }
const nuevo = reactive({ ...vacio })
const valorPago = ref<number | null>(null)
const fechaPago = ref(hoy())
// El admin decide si le deja el primer mes gratis: entonces no paga nada ahora y el mes corre igual
const primerMesGratis = ref(false)
const registrando = ref(false)
const errores = ref<ErrorApi | null>(null)
const enviando = ref(false)

function abrirRegistro() {
  Object.assign(nuevo, vacio)
  valorPago.value = negocios.value.find((n) => n.ultimo_valor)?.ultimo_valor ?? null
  fechaPago.value = hoy()
  primerMesGratis.value = false
  errores.value = null
  registrando.value = true
}

async function registrar() {
  errores.value = null
  enviando.value = true
  try {
    const creado = await api.registrar({
      ...nuevo,
      primer_mes_gratis: primerMesGratis.value,
      valor_pago: primerMesGratis.value ? null : valorPago.value,
      fecha_pago: fechaPago.value,
    })
    dialogo.avisar(`${creado.nombre} quedó registrado`)
    registrando.value = false
    await cargar()
  } catch (e) {
    errores.value = e instanceof ErrorApi ? e : new ErrorApi('Ocurrió un error. Intente de nuevo.', 500)
  } finally {
    enviando.value = false
  }
}

const campos = [
  { clave: 'nombre_negocio', etiqueta: 'Nombre del negocio', tipo: 'text', icono: IconBuildingStore, ejemplo: 'Ej.: Tienda Don José' },
  { clave: 'nombre_dueno', etiqueta: 'Nombre del dueño', tipo: 'text', icono: IconUser, ejemplo: 'Ej.: José Martínez' },
  { clave: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', icono: IconPhone, ejemplo: 'Ej.: 3101234567' },
  { clave: 'usuario', etiqueta: 'Usuario para entrar', tipo: 'text', icono: IconUser, ejemplo: 'Ej.: tienda.jose' },
  { clave: 'contrasena', etiqueta: 'Contraseña inicial', tipo: 'password', icono: IconLock, ejemplo: 'Mínimo 8 caracteres' },
] as const
</script>

<template>
  <div class="con-navegacion">
    <BarraSuperior titulo="Negocios" admin @salir="sesion.cerrar()">
      <p class="sub">{{ cargando ? 'Cargando…' : negocios.length === 1 ? '1 negocio' : `${negocios.length} negocios` }}</p>
    </BarraSuperior>

    <main class="pantalla ancha">
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>

      <!-- Resumen: cuántos hay por estado y el botón para registrar uno nuevo -->
      <section class="resumen" aria-label="Resumen de negocios">
        <div class="resumen-fila">
          <div>
            <span class="resumen-nombre">Sus negocios</span>
            <strong class="resumen-total monto">{{ cargando ? '–' : negocios.length }}</strong>
          </div>
          <span class="resumen-icono" aria-hidden="true"><IconBuildingStore :size="26" /></span>
        </div>
        <div class="resumen-estados">
          <button type="button" class="estado-cifra bien" @click="filtro = 'al_dia'"><strong>{{ cuenta.al_dia }}</strong>Al día</button>
          <button type="button" class="estado-cifra aviso" @click="filtro = 'por_vencer'"><strong>{{ cuenta.por_vencer }}</strong>Por vencer</button>
          <button type="button" class="estado-cifra mal" @click="filtro = 'vencidos'"><strong>{{ cuenta.vencidos }}</strong>Vencidos</button>
        </div>
        <button class="boton nuevo" @click="abrirRegistro"><IconPlus :size="22" :stroke-width="2.5" aria-hidden="true" /> Nuevo negocio</button>
      </section>

      <label v-if="negocios.length" class="campo buscar">
        <span class="control">
          <IconSearch class="icono" :size="22" aria-hidden="true" />
          <input v-model="busqueda" type="search" placeholder="Buscar negocio o dueño" aria-label="Buscar negocio o dueño" />
        </span>
      </label>

      <!-- Filtro por estado: aparece cuando hay negocios en más de un grupo -->
      <div v-if="grupos.length > 2" class="filtros" role="group" aria-label="Mostrar negocios">
        <button
          v-for="g in grupos"
          :key="g.valor"
          type="button"
          class="filtro"
          :class="{ activo: filtroActivo === g.valor }"
          :aria-pressed="filtroActivo === g.valor"
          @click="filtro = g.valor"
        >
          {{ g.texto }} <span class="cuenta">{{ cuenta[g.valor] }}</span>
        </button>
      </div>

      <p v-if="cargando" class="suave">Cargando…</p>
      <section v-else-if="!negocios.length && !error" class="tarjeta vacio">
        <span class="icono-grande" aria-hidden="true"><IconBuildingStore :size="30" /></span>
        <h3>Registre su primer negocio</h3>
        <p class="suave">Toque «Nuevo negocio» para crear el negocio, la cuenta del dueño y su primer pago.</p>
      </section>
      <p v-else-if="negocios.length && !visibles.length" class="suave centro">Ningún negocio coincide con la búsqueda.</p>

      <!-- Cada negocio en su tarjeta -->
      <ul v-else-if="visibles.length" class="lista">
        <li v-for="n in visibles" :key="n.id">
          <RouterLink :to="{ name: 'admin-negocio', params: { id: n.id } }" class="negocio" :class="estadoDe(n).tono">
            <span class="fila-superior">
              <span class="avatar" aria-hidden="true">{{ iniciales(n.nombre) }}</span>
              <span class="nombres">
                <strong>{{ n.nombre }}</strong>
                <span class="dueno">{{ n.dueno?.nombre ?? 'Sin dueño' }}</span>
              </span>
              <span class="etiqueta-estado">{{ estadoDe(n).texto }}</span>
            </span>
            <span class="datos">
              <span><IconCalendarDue :size="17" aria-hidden="true" />{{ vencimientoDe(n) }}</span>
              <span><IconReceipt :size="17" aria-hidden="true" />{{ cierreDe(n) }}</span>
              <IconChevronRight class="flecha" :size="18" aria-hidden="true" />
            </span>
            <span v-if="n.suscripcion.dias !== null && estadoDe(n).tono !== 'apagado'" class="barrita" aria-hidden="true">
              <span :style="{ width: `${restante(n)}%` }" />
            </span>
          </RouterLink>
        </li>
      </ul>
    </main>

    <!-- RF-04 -->
    <HojaInferior :abierta="registrando" titulo="Registrar negocio" @cerrar="registrando = false" @enviar="registrar">
      <p class="suave pequeno">El dueño entra con este usuario y contraseña. Al entrar por primera vez acepta los términos.</p>
      <label v-for="campo in campos" :key="campo.clave" class="campo">
        {{ campo.etiqueta }}
        <span class="control">
          <component :is="campo.icono" class="icono" :size="22" aria-hidden="true" />
          <input
            v-model="nuevo[campo.clave]"
            :type="campo.tipo"
            :inputmode="campo.clave === 'telefono' ? 'numeric' : undefined"
            :placeholder="campo.ejemplo"
            autocomplete="off"
          />
        </span>
        <span v-if="errores?.de(campo.clave)" class="error">{{ errores.de(campo.clave) }}</span>
      </label>

      <h3 class="subtitulo">Primer mes de la suscripción</h3>
      <label class="casilla">
        <input v-model="primerMesGratis" type="checkbox" />
        <span>
          El primer mes es gratis
          <span class="suave pequeno nota-gratis">No paga nada ahora. Al mes le llega el aviso de pago como a todos.</span>
        </span>
      </label>
      <CampoPesos v-if="!primerMesGratis" v-model="valorPago" etiqueta="Valor pagado" />
      <span v-if="errores?.de('valor_pago')" class="error">{{ errores.de('valor_pago') }}</span>
      <label class="campo">
        {{ primerMesGratis ? 'Empieza el' : 'Fecha del pago' }}
        <span class="control"><input v-model="fechaPago" type="date" :max="hoy()" /></span>
        <span v-if="errores?.de('fecha_pago')" class="error">{{ errores.de('fecha_pago') }}</span>
      </label>

      <p v-if="errores && Object.keys(errores.errores).length === 0" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ errores.message }}
      </p>
      <template #acciones>
        <button type="button" class="boton secundario" @click="registrando = false">Cancelar</button>
        <button class="boton" :disabled="enviando"><IconCircleCheck :size="22" aria-hidden="true" /> Registrar</button>
      </template>
    </HojaInferior>

    <AdminNavegacion />
  </div>
</template>

<style scoped>
.sub {
  font-size: 0.8rem;
  color: var(--texto-suave);
}

/* ---------- Resumen ---------- */
.resumen {
  display: grid;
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

.resumen-fila {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.resumen-nombre {
  display: block;
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.8);
}

.resumen-total {
  font-size: 2.2rem;
  font-weight: 700;
  line-height: 1.1;
}

.resumen-icono {
  width: 52px;
  height: 52px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: rgb(255 255 255 / 0.14);
}

/* Las tres cifras por estado: al tocarlas filtran la lista */
.resumen-estados {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

/* El botón no es contenedor grid ni flex (Android 7): la cifra va en un bloque */
.estado-cifra {
  display: block;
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

.estado-cifra strong {
  display: block;
  font-size: 1.35rem;
  line-height: 1.2;
  color: #ffffff;
}

.estado-cifra.aviso strong {
  color: #ffd38a;
}

.estado-cifra.mal strong {
  color: #ffb4ad;
}

.nuevo {
  width: 100%;
  color: var(--portada-tinta);
  background: #ffffff;
  box-shadow: none;
}

.nuevo:hover {
  background: var(--primario-50);
}

.buscar input {
  padding-left: 46px;
}

/* ---------- Filtros ---------- */
.filtros {
  display: flex;
  overflow-x: auto;
  margin: -4px -16px 0;
  padding: 2px 16px 4px;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}

.filtros::-webkit-scrollbar {
  display: none;
}

.filtro {
  flex: none;
  min-height: 38px;
  margin-right: 8px;
  padding: 0 14px;
  font: inherit;
  font-weight: 600;
  font-size: 0.88rem;
  color: var(--texto-suave);
  background: var(--superficie);
  border: 1px solid var(--borde-campo);
  border-radius: var(--radio-pildora);
  cursor: pointer;
  white-space: nowrap;
}

.filtro:last-child {
  margin-right: 0;
}

.filtro .cuenta {
  margin-left: 4px;
  color: var(--texto-tenue);
  font-variant-numeric: tabular-nums;
}

.filtro.activo {
  color: var(--boton-texto);
  background: var(--boton-fondo);
  border-color: var(--boton-fondo);
}

.filtro.activo .cuenta {
  color: var(--boton-texto);
  opacity: 0.7;
}

/* ---------- Tarjeta de cada negocio ---------- */
.lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

/* Colores por estado: el círculo, la etiqueta y la barrita */
.negocio {
  --tono: var(--primario-700);
  --tono-fondo: var(--primario-50);
  position: relative;
  display: grid;
  gap: 12px;
  padding: 14px 14px 16px;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  transition-property: transform;
  transition-duration: 150ms;
}

.negocio:active {
  transform: scale(0.98);
}

.negocio.aviso {
  --tono: var(--aviso-fuerte);
  --tono-fondo: var(--aviso-fondo);
}

.negocio.mal {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
}

.negocio.apagado {
  --tono: var(--texto-suave);
  --tono-fondo: var(--superficie-suave);
}

/* Sin "gap" en flex (Android 7): márgenes */
.fila-superior {
  display: flex;
  align-items: center;
}

.avatar {
  width: 46px;
  height: 46px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--tono);
  background: var(--tono-fondo);
}

.nombres {
  flex: 1;
  min-width: 0;
  display: grid;
}

.nombres strong {
  font-size: 1.05rem;
  font-weight: 600;
}

.nombres strong,
.dueno {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dueno {
  font-size: 0.88rem;
  color: var(--texto-suave);
}

.etiqueta-estado {
  flex: none;
  margin-left: 10px;
  padding: 3px 10px;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: var(--radio-pildora);
}

/* Vencimiento y último cierre, con ícono */
.datos {
  display: flex;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid var(--linea);
  font-size: 0.85rem;
  color: var(--texto-suave);
}

.datos > span {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  margin-right: 14px;
  white-space: nowrap;
}

.datos svg {
  flex: none;
  margin-right: 5px;
  color: var(--texto-tenue);
}

.flecha {
  margin-left: auto;
  color: var(--texto-tenue);
}

/* Barrita: cuánto le queda de la mensualidad */
.barrita {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: var(--tono-fondo);
}

.barrita span {
  display: block;
  height: 100%;
  background: var(--tono);
}

/* Celulares angostos: los dos datos uno debajo del otro */
@media (max-width: 360px) {
  .datos {
    flex-wrap: wrap;
  }

  .datos > span {
    margin-bottom: 4px;
  }

  /* Toda la tarjeta se toca: la flechita sobra y quedaba sola en otro renglón */
  .flecha {
    display: none;
  }
}

.centro {
  text-align: center;
}

.vacio {
  justify-items: center;
  text-align: center;
  padding: 28px 20px;
}

.icono-grande {
  width: 60px;
  height: 60px;
  display: grid;
  place-items: center;
  border-radius: 18px;
  color: var(--primario-700);
  background: var(--primario-50);
}

.subtitulo {
  margin-top: 6px;
  color: var(--texto-suave);
}

.nota-gratis {
  display: block;
  font-weight: 400;
}
</style>
