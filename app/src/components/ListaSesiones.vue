<script setup lang="ts">
import { IconDeviceDesktop, IconDeviceMobile } from '@tabler/icons-vue'
import { hoy } from '../calculos'
import { haceCuanto } from '../admin'
import { esCelular, type SesionAbierta } from '../sesiones'

// Lista de sesiones abiertas: en qué dispositivo y cuándo se usó por última vez
defineProps<{ sesiones: SesionAbierta[] }>()

const usada = (s: SesionAbierta) => (s.ultimo_uso ? `Usada ${haceCuanto(s.ultimo_uso.slice(0, 10), hoy())}` : 'Sin usar')
</script>

<template>
  <ul class="sesiones">
    <!-- Icono con posición absoluta (sin "gap" en flex: Android 7) -->
    <li v-for="s in sesiones" :key="s.id">
      <span class="icono-sesion" :class="{ esta: s.esta }" aria-hidden="true">
        <IconDeviceMobile v-if="esCelular(s.dispositivo)" :size="20" />
        <IconDeviceDesktop v-else :size="20" />
      </span>
      <strong class="nombre">{{ s.dispositivo }}</strong>
      <span class="dato">
        <template v-if="s.esta"><b class="este">Este dispositivo</b> · </template>{{ usada(s) }}
      </span>
    </li>
  </ul>
</template>

<style scoped>
.sesiones {
  list-style: none;
  margin: 0;
  padding: 0;
}

.sesiones li {
  position: relative;
  min-height: 52px;
  padding: 8px 0 8px 50px;
}

.sesiones li + li {
  border-top: 1px solid var(--linea);
}

.icono-sesion {
  position: absolute;
  left: 0;
  top: 50%;
  width: 38px;
  height: 38px;
  margin-top: -19px;
  display: grid;
  place-items: center;
  color: var(--texto-suave);
  background: var(--superficie-suave);
  border-radius: 11px;
}

.icono-sesion.esta {
  color: var(--primario-700);
  background: var(--primario-50);
}

.nombre {
  display: block;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.dato {
  display: block;
  font-size: 0.85rem;
  color: var(--texto-suave);
}

.este {
  font-weight: 600;
  color: var(--primario-700);
}
</style>
