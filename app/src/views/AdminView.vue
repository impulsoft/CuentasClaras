<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  IconAlertTriangle,
  IconBrandWhatsapp,
  IconChevronRight,
  IconCircleCheck,
  IconClockHour4,
  IconLifebuoy,
  IconPhone,
  IconShieldCheck,
  IconAlertOctagon,
} from '@tabler/icons-vue'
import AdminNavegacion from '../components/AdminNavegacion.vue'
import BarraSuperior from '../components/BarraSuperior.vue'
import RegistrarPagoSuscripcion from '../components/RegistrarPagoSuscripcion.vue'
import { hoy, nombreMes, pesos } from '../calculos'
import {
  contarGrupos,
  enlaceAyuda,
  enlaceCobro,
  enGrupo,
  porAyudar,
  porVencer,
  textoUltimoCierre,
  textoVencimiento,
  useAdminApi,
  type NegocioAdmin,
  type RecaudoAdmin,
  type ResumenAdmin,
} from '../admin'
import { ErrorApi } from '../api'
import { useSesionStore } from '../stores/sesion'
import { useDialogoStore } from '../stores/dialogo'

// RF-11, RF-13: inicio del panel del admin. Lo urgente primero; la lista completa está en "Negocios".
const sesion = useSesionStore()
const dialogo = useDialogoStore()
const api = useAdminApi()
const barra = ref<InstanceType<typeof BarraSuperior> | null>(null)

/*
 * El código de recuperación solo se puede crear con la sesión abierta: si el admin olvida la
 * contraseña sin haberlo creado, ya no le sirve. Por eso se le recuerda hasta que lo cree.
 */
const sinCodigo = computed(() => sesion.usuario?.rol === 'admin' && sesion.usuario.codigo_recuperacion_en === null)

const negocios = ref<NegocioAdmin[]>([])
const resumen = ref<ResumenAdmin | null>(null)
const recaudo = ref<RecaudoAdmin | null>(null)
const cargando = ref(true)
const error = ref('')
// Si no se pudo cargar, las cifras muestran "–" en lugar de un 0 que parece real
const sinDatos = computed(() => cargando.value || !resumen.value)

// El panel del admin necesita internet (RNF-01)
async function cargar() {
  error.value = ''
  try {
    ;[negocios.value, resumen.value] = await Promise.all([api.negocios(), api.resumen()])
  } catch (e) {
    error.value = e instanceof ErrorApi && e.sinConexion ? 'Sin conexión: el panel del admin necesita internet.' : 'No se pudo cargar la información.'
  } finally {
    cargando.value = false
  }
  // El mini gráfico de lo recaudado es un adorno: si falla, no se muestra
  api
    .recaudo(6)
    .then((r) => (recaudo.value = r))
    .catch(() => {})
}
onMounted(cargar)

// Saludo según la hora y solo el primer nombre
const saludo = (() => {
  const hora = new Date().getHours()
  return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
})()
const primerNombre = computed(() => sesion.usuario?.nombre?.split(' ')[0] ?? '')

const mesActual = nombreMes(Number(hoy().slice(5, 7)))
// Mini gráfico de los últimos meses: la barra del mes actual en blanco y una letra por mes debajo
const barras = computed(() => {
  const meses = recaudo.value?.meses ?? []
  const maximo = Math.max(1, ...meses.map((m) => m.total))
  return meses.map((m, i) => ({
    mes: m.mes,
    letra: nombreMes(Number(m.mes.slice(5, 7))).slice(0, 3),
    alto: Math.max(6, (m.total / maximo) * 100),
    actual: i === meses.length - 1,
  }))
})
// Lo del mes pasado, para comparar
const mesPasado = computed(() => {
  const meses = recaudo.value?.meses ?? []
  return meses.length > 1 ? meses[meses.length - 2]!.total : null
})

// Las cifras se cuentan igual que el filtro de "Negocios"; al tocarlas se abre esa lista filtrada
const cuenta = computed(() => contarGrupos(negocios.value))
const cifras = computed(() => [
  { valor: cuenta.value.al_dia, texto: 'Al día', clase: 'bien', grupo: 'al_dia', icono: IconShieldCheck },
  { valor: cuenta.value.por_vencer, texto: 'Por vencer', clase: 'aviso', grupo: 'por_vencer', icono: IconClockHour4 },
  { valor: cuenta.value.vencidos, texto: 'Vencidos', clase: 'mal', grupo: 'vencidos', icono: IconAlertOctagon },
])

/*
 * Requieren atención, en una sola tarjeta y separados por tipo:
 * - vencidos (RF-11): cobrar, "Ya pagó" o bloquear
 * - por vencer: un recordatorio a tiempo evita tener que bloquear
 * - sin cierres: llevan días sin registrar; una llamada evita que dejen de usar la app
 */
const vencidos = computed(() => negocios.value.filter((n) => enGrupo(n, 'vencidos')))
const proximos = computed(() => porVencer(negocios.value))
const ayudar = computed(() => porAyudar(negocios.value, hoy()))
const pendientes = computed(() => vencidos.value.length + proximos.value.length + ayudar.value.length)
const telefonoDe = (n: NegocioAdmin) => (n.dueno?.telefono ?? n.telefono ?? '').replace(/\D/g, '')

const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

const pagando = ref<NegocioAdmin | null>(null)
async function alPagar() {
  pagando.value = null
  await cargar()
}

async function bloquear(negocio: NegocioAdmin) {
  const confirmo = await dialogo.confirmar({
    titulo: `¿Bloquear ${negocio.nombre}?`,
    mensaje: 'El dueño podrá ver y descargar su información, pero no registrar cierres, fiados ni abonos hasta que pague.',
    aceptar: 'Bloquear',
    cancelar: 'Cancelar',
    peligro: true,
  })
  if (!confirmo) return
  try {
    await api.accion(negocio.id, 'bloquear')
    dialogo.avisar(`${negocio.nombre} quedó bloqueado`)
    await cargar()
  } catch {
    dialogo.avisar('No se pudo bloquear. Revise la conexión.')
  }
}
</script>

<template>
  <div class="con-navegacion">
    <BarraSuperior ref="barra" titulo="Panel del admin" admin @salir="sesion.cerrar()">
      <p class="sub">{{ sesion.usuario?.nombre }}</p>
    </BarraSuperior>

    <main class="pantalla ancha">
      <!-- Recordatorio del código de recuperación: compacto, con el botón al lado -->
      <section v-if="sinCodigo" class="aviso-codigo" aria-label="Código de recuperación">
        <span class="aviso-icono" aria-hidden="true"><IconLifebuoy :size="22" /></span>
        <div class="aviso-texto">
          <strong>Cree su código de recuperación</strong>
          <p>Si olvida la contraseña, con él pone una nueva sin ayuda. Solo se puede crear mientras puede entrar.</p>
          <button type="button" class="aviso-boton" @click="barra?.crearCodigo()">Crear mi código</button>
        </div>
      </section>

      <p v-if="error" class="mensaje error" role="alert">
        <IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}
        <button class="boton-texto" @click="cargar">Reintentar</button>
      </p>

      <!-- RF-13: saludo y lo recaudado este mes, con los últimos meses en un mini gráfico -->
      <RouterLink :to="{ name: 'admin-recaudo' }" class="portada" aria-label="Ver lo recaudado mes a mes">
        <span class="portada-fila">
          <span class="saludo">{{ saludo }}<template v-if="primerNombre">, {{ primerNombre }}</template></span>
          <span class="ver">Mes a mes <IconChevronRight :size="16" aria-hidden="true" /></span>
        </span>
        <span class="portada-fila">
          <span class="portada-cifra">
            <span class="portada-nombre">Recaudado en {{ mesActual }}</span>
            <strong class="portada-valor monto">{{ sinDatos ? '–' : pesos(resumen?.recaudado_mes ?? 0) }}</strong>
            <span v-if="mesPasado !== null" class="portada-comparar">{{ pesos(mesPasado) }} el mes pasado</span>
          </span>
        </span>
        <span v-if="barras.length" class="mini" aria-hidden="true">
          <span v-for="b in barras" :key="b.mes" class="mini-mes" :class="{ actual: b.actual }">
            <span class="mini-hueco"><i :style="{ height: `${b.alto}%` }" /></span>
            <span class="mini-letra">{{ b.letra }}</span>
          </span>
        </span>
      </RouterLink>

      <!-- Negocios por estado: al tocarlos se abre la lista filtrada -->
      <section class="cifras" aria-label="Negocios por estado">
        <RouterLink v-for="c in cifras" :key="c.texto" :to="{ name: 'admin-negocios', query: { grupo: c.grupo } }" class="cifra" :class="c.clase">
          <span class="cifra-icono" aria-hidden="true"><component :is="c.icono" :size="20" /></span>
          <strong class="cifra-valor monto">{{ sinDatos ? '–' : c.valor }}</strong>
          <span class="cifra-texto">{{ c.texto }}</span>
        </RouterLink>
      </section>

      <!-- Lo que hay que hacer hoy -->
      <section v-if="!cargando && !error" class="tarjeta atencion" aria-labelledby="titulo-atencion">
        <div class="atencion-titulo">
          <h2 id="titulo-atencion">Requieren atención</h2>
          <span v-if="pendientes" class="contador">{{ pendientes }}</span>
        </div>

        <p v-if="!pendientes" class="todo-bien">
          <span class="todo-bien-icono" aria-hidden="true"><IconCircleCheck :size="26" /></span>
          <span><strong>Todo en orden</strong>Nadie vencido, nadie por vencer y todos están haciendo sus cierres.</span>
        </p>

        <!-- RF-11: vencidos -->
        <div v-if="vencidos.length" class="grupo mal">
          <h3 class="grupo-titulo"><i class="punto" aria-hidden="true" />Vencidos · {{ vencidos.length }}</h3>
          <ul class="lista">
            <li v-for="n in vencidos" :key="`v-${n.id}`" class="renglon">
              <span class="avatar" aria-hidden="true">{{ iniciales(n.nombre) }}</span>
              <div class="renglon-cuerpo">
                <RouterLink :to="{ name: 'admin-negocio', params: { id: n.id } }" class="nombre">{{ n.nombre }}</RouterLink>
                <span class="motivo">{{ textoVencimiento(n.suscripcion.dias) }}<template v-if="n.estado === 'bloqueado'"> · bloqueado</template></span>
                <div class="acciones">
                  <button type="button" class="accion principal" @click="pagando = n">Ya pagó</button>
                  <a v-if="enlaceCobro(n)" class="accion whatsapp" :href="enlaceCobro(n)!" target="_blank" rel="noopener">
                    <IconBrandWhatsapp :size="18" aria-hidden="true" /> Cobrar
                  </a>
                  <button v-if="n.estado !== 'bloqueado'" type="button" class="accion peligro" @click="bloquear(n)">Bloquear</button>
                </div>
              </div>
            </li>
          </ul>
        </div>

        <!-- Por vencer -->
        <div v-if="proximos.length" class="grupo aviso">
          <h3 class="grupo-titulo"><i class="punto" aria-hidden="true" />Por vencer · {{ proximos.length }}</h3>
          <ul class="lista">
            <li v-for="n in proximos" :key="`p-${n.id}`" class="renglon">
              <span class="avatar" aria-hidden="true">{{ iniciales(n.nombre) }}</span>
              <div class="renglon-cuerpo">
                <RouterLink :to="{ name: 'admin-negocio', params: { id: n.id } }" class="nombre">{{ n.nombre }}</RouterLink>
                <span class="motivo">{{ textoVencimiento(n.suscripcion.dias) }}<template v-if="n.ultimo_valor"> · {{ pesos(n.ultimo_valor) }}</template></span>
                <div class="acciones">
                  <button type="button" class="accion principal" @click="pagando = n">Ya pagó</button>
                  <a v-if="enlaceCobro(n)" class="accion whatsapp" :href="enlaceCobro(n)!" target="_blank" rel="noopener">
                    <IconBrandWhatsapp :size="18" aria-hidden="true" /> Recordar
                  </a>
                </div>
              </div>
            </li>
          </ul>
        </div>

        <!-- Sin cierres: necesitan ayuda -->
        <div v-if="ayudar.length" class="grupo neutro">
          <h3 class="grupo-titulo"><i class="punto" aria-hidden="true" />Sin cierres · {{ ayudar.length }}</h3>
          <ul class="lista">
            <li v-for="n in ayudar" :key="`a-${n.id}`" class="renglon">
              <span class="avatar" aria-hidden="true">{{ iniciales(n.nombre) }}</span>
              <div class="renglon-cuerpo">
                <RouterLink :to="{ name: 'admin-negocio', params: { id: n.id } }" class="nombre">{{ n.nombre }}</RouterLink>
                <span class="motivo">{{ textoUltimoCierre(n, hoy()) }}</span>
                <div v-if="telefonoDe(n)" class="acciones">
                  <a class="accion" :href="`tel:${telefonoDe(n)}`"><IconPhone :size="18" aria-hidden="true" /> Llamar</a>
                  <a class="accion whatsapp" :href="enlaceAyuda(n, hoy()) ?? undefined" target="_blank" rel="noopener">
                    <IconBrandWhatsapp :size="18" aria-hidden="true" /> WhatsApp
                  </a>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </main>

    <RegistrarPagoSuscripcion :negocio="pagando" @cerrar="pagando = null" @pagado="alPagar" />
    <AdminNavegacion />
  </div>
</template>

<style scoped>
.sub {
  font-size: 0.8rem;
  color: var(--texto-suave);
}

/* ---------- Aviso del código de recuperación ---------- */
.aviso-codigo {
  display: flex;
  align-items: flex-start;
  padding: 14px;
  color: var(--aviso-texto);
  background: var(--aviso-fondo);
  border: 1px solid var(--aviso-borde);
  border-radius: var(--radio-tarjeta);
}

.aviso-icono {
  width: 40px;
  height: 40px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  color: var(--aviso-fuerte);
  background: var(--superficie);
  border-radius: 12px;
}

.aviso-texto {
  flex: 1;
  min-width: 0;
}

.aviso-texto strong {
  display: block;
  font-weight: 700;
}

.aviso-texto p {
  margin: 2px 0 10px;
  font-size: 0.88rem;
  line-height: 1.4;
}

.aviso-boton {
  min-height: 40px;
  padding: 0 16px;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  color: #ffffff;
  background: #8a5a0b;
  border: none;
  border-radius: var(--radio-pildora);
  cursor: pointer;
}

.aviso-boton:hover {
  background: #74490a;
}

/* ---------- Portada: saludo y recaudado ---------- */
.portada {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding: 18px 16px 14px;
  color: #ffffff;
  text-decoration: none;
  border-radius: var(--radio-tarjeta);
  background-color: var(--portada);
  background-image:
    radial-gradient(circle at 100% 0%, var(--portada-brillo), transparent 55%),
    radial-gradient(rgb(255 255 255 / 0.08) 1px, transparent 1.6px);
  background-size: auto, 20px 20px;
  box-shadow: 0 10px 24px var(--portada-sombra);
}

.saludo {
  min-width: 0;
  font-size: 1.05rem;
  font-weight: 600;
}

.portada-fila {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.portada-cifra {
  min-width: 0;
  display: grid;
}

.portada-nombre,
.portada-comparar {
  font-size: 0.85rem;
  color: rgb(255 255 255 / 0.8);
}

.portada-nombre::first-letter {
  text-transform: uppercase;
}

.portada-valor {
  font-size: 2.2rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.ver {
  flex: none;
  margin-left: 10px;
  padding: 6px 10px 6px 12px;
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
  background: rgb(255 255 255 / 0.14);
  border-radius: var(--radio-pildora);
}

.ver svg {
  vertical-align: -3px;
}

/* Mini gráfico: una barra por mes con su letra; la del mes actual en blanco. Sin "gap" en flex (Android 7) */
.mini {
  display: flex;
  margin-top: 2px;
}

.mini-mes {
  flex: 1;
  min-width: 0;
  display: grid;
  justify-items: stretch;
}

.mini-mes + .mini-mes {
  margin-left: 8px;
}

.mini-hueco {
  display: flex;
  align-items: flex-end;
  height: 44px;
}

.mini-hueco i {
  display: block;
  width: 100%;
  border-radius: 4px 4px 2px 2px;
  background: rgb(255 255 255 / 0.28);
}

.actual .mini-hueco i {
  background: #ffffff;
}

.mini-letra {
  margin-top: 4px;
  font-size: 0.7rem;
  text-align: center;
  text-transform: capitalize;
  color: rgb(255 255 255 / 0.7);
}

.actual .mini-letra {
  font-weight: 700;
  color: #ffffff;
}

/* ---------- Cifras por estado ---------- */
.cifras {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.cifra {
  --tono: var(--primario-700);
  --tono-fondo: var(--primario-50);
  display: grid;
  justify-items: start;
  padding: 12px;
  color: inherit;
  text-decoration: none;
  background: var(--superficie);
  border: 1px solid var(--linea);
  border-radius: var(--radio-tarjeta);
  box-shadow: var(--sombra-1);
  transition-property: transform;
  transition-duration: 150ms;
}

.cifra.aviso {
  --tono: var(--aviso-fuerte);
  --tono-fondo: var(--aviso-fondo);
}

.cifra.mal {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
}

.cifra:active {
  transform: scale(0.97);
}

.cifra-icono {
  width: 34px;
  height: 34px;
  margin-bottom: 8px;
  display: grid;
  place-items: center;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: 10px;
}

.cifra-valor {
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.1;
  color: var(--tono);
}

.cifra-texto {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--texto-suave);
}

/* ---------- Requieren atención ---------- */
.atencion-titulo {
  display: flex;
  align-items: center;
}

.atencion-titulo h2 {
  margin-right: 8px;
}

.contador {
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  display: grid;
  place-items: center;
  font-size: 0.82rem;
  font-weight: 700;
  color: #ffffff;
  background: var(--error);
  border-radius: var(--radio-pildora);
}

.todo-bien {
  display: flex;
  align-items: center;
  margin: 0;
  font-size: 0.9rem;
  color: var(--texto-suave);
}

.todo-bien strong {
  display: block;
  font-size: 1rem;
  color: var(--primario-800);
}

.todo-bien-icono {
  width: 48px;
  height: 48px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  color: var(--primario-700);
  background: var(--primario-50);
  border-radius: 50%;
}

/* Cada grupo con su color: rojo vencidos, ámbar por vencer, gris sin cierres */
.grupo {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
  --punto: var(--error);
}

.grupo.aviso {
  --tono: var(--aviso-fuerte);
  --tono-fondo: var(--aviso-fondo);
  --punto: var(--aviso-punto);
}

.grupo.neutro {
  --tono: var(--texto-suave);
  --tono-fondo: var(--superficie-suave);
  --punto: #b4b2a9;
}

.grupo + .grupo {
  padding-top: 14px;
  border-top: 1px solid var(--linea);
}

.grupo-titulo {
  display: flex;
  align-items: center;
  margin: 0 0 2px;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--tono);
}

.punto {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 8px;
  border-radius: 50%;
  background: var(--punto);
}

.lista {
  list-style: none;
  margin: 0;
  padding: 0;
}

.renglon {
  display: flex;
  align-items: flex-start;
  padding: 12px 0;
}

.renglon + .renglon {
  border-top: 1px dashed var(--linea);
}

.renglon:last-child {
  padding-bottom: 0;
}

.avatar {
  width: 42px;
  height: 42px;
  flex: none;
  margin-right: 12px;
  display: grid;
  place-items: center;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: 13px;
}

.renglon-cuerpo {
  flex: 1;
  min-width: 0;
  display: grid;
}

.nombre {
  font-weight: 600;
  color: var(--texto);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.motivo {
  font-size: 0.86rem;
  color: var(--texto-suave);
}

/* Botones pequeños de cada renglón. Sin "gap" en flex (Android 7): márgenes */
.acciones {
  display: flex;
  flex-wrap: wrap;
  margin-top: 10px;
}

.accion {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  margin: 0 5px 6px 0;
  padding: 0 11px;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--texto);
  text-decoration: none;
  background: var(--superficie);
  border: 1px solid var(--borde-campo);
  border-radius: var(--radio-pildora);
  cursor: pointer;
}

.accion svg {
  margin-right: 5px;
}

.accion.whatsapp svg {
  color: #1f9e57;
}

.accion.principal {
  color: var(--boton-texto);
  background: var(--boton-fondo);
  border-color: var(--boton-fondo);
}

.accion.peligro {
  color: var(--error);
  border-color: rgb(163 45 45 / 0.35);
}

/* Celulares pequeños: cifras un poco más compactas */
@media (max-width: 360px) {
  .cifra {
    padding: 10px;
  }

  .cifra-icono {
    width: 30px;
    height: 30px;
  }

  .cifra-valor {
    font-size: 1.4rem;
  }

  .portada-valor {
    font-size: 1.9rem;
  }
}
</style>
