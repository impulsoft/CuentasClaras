<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { IconAlertTriangle, IconPlus, IconSearch, IconUsers } from '@tabler/icons-vue'
import AdminNavegacion from '../components/AdminNavegacion.vue'
import BarraSuperior from '../components/BarraSuperior.vue'
import CrearCuenta from '../components/CrearCuenta.vue'
import FilaCuenta from '../components/FilaCuenta.vue'
import GestionCuenta from '../components/GestionCuenta.vue'
import { useAdminApi, type CuentaUsuario, type UsuariosAdmin } from '../admin'
import { ErrorApi } from '../api'
import { useSesionStore } from '../stores/sesion'

/*
 * Todas las cuentas del sistema: los administradores y las cuentas de los negocios (el dueño y las
 * que se le agregaron). Al tocar una se puede corregir, darle una contraseña temporal o desactivarla.
 */
const api = useAdminApi()
const sesion = useSesionStore()
const usuarios = ref<UsuariosAdmin | null>(null)
const error = ref('')

async function cargar() {
  error.value = ''
  try {
    usuarios.value = await api.usuarios()
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: el panel del admin necesita internet.' : 'No se pudieron cargar los usuarios.'
  }
}
onMounted(cargar)

// Cuentas de los negocios: filtro por estado y búsqueda por nombre, usuario o negocio
type Filtro = 'todas' | 'activas' | 'sin_entrar' | 'desactivadas'
const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: 'todas', texto: 'Todas' },
  { valor: 'activas', texto: 'Activas' },
  { valor: 'sin_entrar', texto: 'Sin entrar' },
  { valor: 'desactivadas', texto: 'Inactivas' },
]
const enFiltro = (c: CuentaUsuario, f: Filtro) =>
  f === 'todas' || (f === 'activas' ? c.activo : f === 'desactivadas' ? !c.activo : c.activo && !c.ultima_conexion)

const filtro = ref<Filtro>('todas')
const busqueda = ref('')
const todas = computed(() => usuarios.value?.cuentas ?? [])
const conteo = computed(() => {
  const r = {} as Record<Filtro, number>
  for (const f of FILTROS) r[f.valor] = todas.value.filter((c) => enFiltro(c, f.valor)).length
  return r
})
const cuentas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()
  return todas.value
    .filter((c) => enFiltro(c, filtro.value))
    .filter((c) => !texto || [c.nombre, c.usuario, c.negocio?.nombre].some((v) => v?.toLowerCase().includes(texto)))
})
const total = computed(() => (usuarios.value ? usuarios.value.administradores.length + todas.value.length : 0))

// Al tocar una cifra del resumen se filtra la lista y se baja hasta ella
const seccionCuentas = ref<HTMLElement | null>(null)
function verFiltro(f: Filtro) {
  filtro.value = f
  seccionCuentas.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const abierta = ref<CuentaUsuario | null>(null)
const creando = ref(false)

// Lo que cambió en la ventana de la cuenta se ve de una vez en la lista
function alCambiar(cuenta: CuentaUsuario) {
  const u = usuarios.value
  if (!u) return
  for (const lista of [u.administradores, u.cuentas]) {
    const i = lista.findIndex((c) => c.id === cuenta.id)
    if (i !== -1) lista[i] = cuenta
  }
  abierta.value = cuenta
}

async function alCrear() {
  creando.value = false
  await cargar()
}
</script>

<template>
  <div class="con-navegacion">
    <BarraSuperior titulo="Usuarios" admin @salir="sesion.cerrar()">
      <p class="sub">Administradores y cuentas de los negocios</p>
    </BarraSuperior>
    <main class="pantalla">
      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>
      <p v-else-if="!usuarios" class="suave">Cargando…</p>

      <template v-if="usuarios">
        <!-- Resumen: cuántas personas entran y en qué estado están las cuentas de los negocios -->
        <section class="resumen" aria-label="Resumen de usuarios">
          <div class="resumen-fila">
            <div>
              <span class="resumen-nombre">Personas con acceso</span>
              <strong class="resumen-total monto">{{ total }}</strong>
              <span class="resumen-detalle">
                {{ usuarios.administradores.length }} {{ usuarios.administradores.length === 1 ? 'administrador' : 'administradores' }} ·
                {{ todas.length }} {{ todas.length === 1 ? 'cuenta de negocio' : 'cuentas de negocios' }}
              </span>
            </div>
            <span class="resumen-icono" aria-hidden="true"><IconUsers :size="26" /></span>
          </div>
          <div class="resumen-estados">
            <button type="button" class="estado-cifra" @click="verFiltro('activas')"><strong>{{ conteo.activas }}</strong>Activas</button>
            <button type="button" class="estado-cifra aviso" @click="verFiltro('sin_entrar')"><strong>{{ conteo.sin_entrar }}</strong>Sin entrar</button>
            <button type="button" class="estado-cifra apagada" @click="verFiltro('desactivadas')"><strong>{{ conteo.desactivadas }}</strong>Inactivas</button>
          </div>
        </section>

        <!-- Administradores -->
        <section class="grupo" aria-labelledby="titulo-admins">
          <div class="grupo-cabecera">
            <div class="grupo-titulo">
              <h2 id="titulo-admins">Administradores</h2>
              <p>Entran al panel. Si uno olvida su contraseña, otro le da una temporal.</p>
            </div>
            <button type="button" class="nuevo" @click="creando = true"><IconPlus :size="20" :stroke-width="2.5" aria-hidden="true" /> Nuevo</button>
          </div>
          <ul class="tarjeta lista">
            <FilaCuenta v-for="c in usuarios.administradores" :key="c.id" :cuenta="c" @abrir="abierta = $event" />
          </ul>
        </section>

        <!-- Cuentas de los negocios -->
        <section ref="seccionCuentas" class="grupo" aria-labelledby="titulo-cuentas">
          <div class="grupo-titulo">
            <h2 id="titulo-cuentas">Cuentas de los negocios</h2>
            <p>Para agregarle una cuenta a un negocio, ábralo desde Negocios.</p>
          </div>

          <template v-if="todas.length">
            <label v-if="todas.length > 4" class="campo buscar">
              <span class="control">
                <IconSearch class="icono" :size="22" aria-hidden="true" />
                <input v-model="busqueda" type="search" placeholder="Buscar persona o negocio" aria-label="Buscar por nombre, usuario o negocio" />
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
          </template>

          <p v-if="!todas.length" class="tarjeta vacio">Todavía no hay negocios registrados.</p>
          <p v-else-if="!cuentas.length" class="tarjeta vacio">Ninguna cuenta coincide.</p>
          <ul v-else class="tarjeta lista">
            <FilaCuenta v-for="c in cuentas" :key="c.id" :cuenta="c" con-negocio @abrir="abierta = $event" />
          </ul>
        </section>
      </template>
    </main>

    <GestionCuenta :cuenta="abierta" con-enlace-negocio @cerrar="abierta = null" @cambiada="alCambiar" />
    <CrearCuenta :abierta="creando" @cerrar="creando = false" @creada="alCrear" />
    <AdminNavegacion />
  </div>
</template>

<style scoped>
.sub {
  font-size: 0.8rem;
  color: var(--texto-suave);
}

/* ---------- Resumen (mismo estilo que el de Negocios) ---------- */
.resumen {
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

.resumen-fila {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.resumen-nombre,
.resumen-detalle {
  display: block;
  font-size: 0.88rem;
  color: rgb(255 255 255 / 0.8);
}

.resumen-total {
  display: block;
  font-size: 2.2rem;
  font-weight: 700;
  line-height: 1.1;
}

.resumen-icono {
  width: 52px;
  height: 52px;
  flex: none;
  margin-left: 12px;
  display: grid;
  place-items: center;
  border-radius: 16px;
  background: rgb(255 255 255 / 0.14);
}

.resumen-estados {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

/* El botón no es contenedor grid ni flex (Android 7): la cifra va en un bloque */
.estado-cifra {
  display: block;
  min-width: 0;
  padding: 10px;
  font: inherit;
  font-size: 0.8rem;
  text-align: left;
  color: rgb(255 255 255 / 0.85);
  background: rgb(255 255 255 / 0.1);
  border: 1px solid rgb(255 255 255 / 0.14);
  border-radius: 12px;
  cursor: pointer;
  overflow-wrap: anywhere;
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

.estado-cifra.apagada strong {
  color: rgb(255 255 255 / 0.65);
}

/* ---------- Grupos: el título afuera y la lista en una tarjeta ---------- */
.grupo {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  scroll-margin-top: 80px;
}

.grupo-cabecera {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
}

.grupo-titulo {
  min-width: 0;
  padding: 0 4px;
}

.grupo-titulo h2 {
  font-size: 1.15rem;
}

.grupo-titulo p {
  margin-top: 2px;
  font-size: 0.85rem;
  color: var(--texto-suave);
}

.nuevo {
  flex: none;
  min-height: 44px;
  margin-left: 12px;
  padding: 0 16px 0 12px;
  font: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--primario-700);
  background: var(--primario-50);
  border: none;
  border-radius: var(--radio-pildora);
  cursor: pointer;
}

.nuevo svg {
  margin-right: 4px;
  vertical-align: -4px;
}

.nuevo:hover {
  background: var(--primario-200);
}

.lista {
  list-style: none;
  margin: 0;
  padding: 2px 14px;
}

.vacio {
  margin: 0;
  text-align: center;
  color: var(--texto-suave);
}

.buscar input {
  padding-left: 46px;
}

/* ---------- Filtros: una fila que se desliza si no cabe ---------- */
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
</style>
