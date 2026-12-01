<script setup lang="ts">
import { computed } from 'vue'
import { IconChevronRight } from '@tabler/icons-vue'
import { hoy } from '../calculos'
import { haceCuanto, type CuentaUsuario } from '../admin'

// Una cuenta en una lista del admin. Al tocarla se abre lo que se puede hacer con ella (GestionCuenta).
const props = defineProps<{ cuenta: CuentaUsuario; conNegocio?: boolean }>()
const emit = defineEmits<{ abrir: [cuenta: CuentaUsuario] }>()

const iniciales = computed(() =>
  props.cuenta.nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join(''),
)

// Color del avatar y del puntico: apagada (gris), contraseña temporal (ámbar), sin entrar (gris claro), bien (verde)
const tono = computed(() => {
  const c = props.cuenta
  if (!c.activo) return 'apagada'
  if (c.bloqueada_minutos) return 'bloqueada'
  if (c.debe_cambiar_contrasena) return 'aviso'
  if (!c.ultima_conexion) return 'nueva'
  return c.rol === 'admin' ? 'admin' : 'bien'
})
</script>

<template>
  <li>
    <!-- El botón no es contenedor flex (Android 7): el avatar va con posición absoluta y los renglones en bloque -->
    <button type="button" class="fila-cuenta" :class="tono" @click="emit('abrir', cuenta)">
      <span class="avatar" aria-hidden="true">{{ iniciales }}</span>
      <span class="renglon nombre">
        <strong>{{ cuenta.nombre }}</strong>
        <span v-if="cuenta.es_yo" class="etiqueta cerrado">Usted</span>
        <span v-else-if="cuenta.principal" class="etiqueta info">Dueño</span>
      </span>
      <span class="renglon dato">
        {{ cuenta.usuario }}<template v-if="conNegocio && cuenta.negocio"> · {{ cuenta.negocio.nombre }}</template>
      </span>
      <span class="renglon estado">
        <i class="punto" aria-hidden="true" />
        <template v-if="!cuenta.activo">Desactivada</template>
        <template v-else-if="cuenta.bloqueada_minutos">Bloqueada por intentos fallidos</template>
        <template v-else-if="cuenta.debe_cambiar_contrasena">Contraseña temporal sin cambiar</template>
        <template v-else>{{ cuenta.ultima_conexion ? `Usó la app ${haceCuanto(cuenta.ultima_conexion, hoy())}` : 'Todavía no ha entrado' }}</template>
      </span>
      <IconChevronRight class="flecha" :size="20" aria-hidden="true" />
    </button>
  </li>
</template>

<style scoped>
li + li {
  border-top: 1px solid var(--linea);
}

.fila-cuenta {
  --tono: var(--primario-700);
  --tono-fondo: var(--primario-50);
  position: relative;
  display: block;
  width: 100%;
  min-height: 72px;
  padding: 13px 30px 13px 58px;
  font: inherit;
  text-align: left;
  color: inherit;
  background: none;
  border: none;
  cursor: pointer;
}

.fila-cuenta.admin {
  --tono: var(--boton-texto);
  --tono-fondo: var(--boton-fondo);
}

.fila-cuenta.bloqueada {
  --tono: var(--error);
  --tono-fondo: var(--error-fondo);
}

.bloqueada .estado {
  font-weight: 600;
  color: var(--error);
}

.bloqueada .punto {
  background: var(--error);
}

.fila-cuenta.aviso {
  --tono: var(--aviso-texto);
  --tono-fondo: var(--aviso-fondo);
}

.fila-cuenta.nueva {
  --tono: var(--texto-suave);
  --tono-fondo: var(--superficie-suave);
}

.fila-cuenta.apagada {
  --tono: var(--texto-tenue);
  --tono-fondo: var(--superficie-suave);
}

.avatar {
  position: absolute;
  left: 0;
  top: 14px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--tono);
  background: var(--tono-fondo);
  border-radius: 14px;
}

.apagada .avatar {
  text-decoration: line-through;
}

.renglon {
  display: block;
  overflow-wrap: anywhere;
}

.nombre strong {
  margin-right: 6px;
  font-weight: 600;
}

.apagada .nombre strong {
  color: var(--texto-suave);
}

.etiqueta {
  vertical-align: 2px;
}

.dato {
  font-size: 0.88rem;
  color: var(--texto-suave);
}

.estado {
  margin-top: 2px;
  font-size: 0.85rem;
  color: var(--texto-suave);
}

.punto {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  vertical-align: 1px;
  border-radius: 50%;
  background: var(--primario-600);
}

.aviso .estado {
  font-weight: 600;
  color: var(--aviso-texto);
}

.aviso .punto {
  background: #ef9f27;
}

.nueva .punto {
  background: var(--borde-campo);
}

.apagada .estado {
  font-weight: 600;
}

.apagada .punto {
  background: var(--texto-tenue);
}

.flecha {
  position: absolute;
  right: 2px;
  top: 50%;
  margin-top: -10px;
  color: var(--texto-tenue);
}

@media (hover: hover) {
  .fila-cuenta:hover .flecha {
    color: var(--primario-700);
  }
}
</style>
