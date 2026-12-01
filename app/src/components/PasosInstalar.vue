<script setup lang="ts">
import { computed } from 'vue'
import { IconCircleCheck, IconDeviceDesktopDown, IconDotsVertical, IconShare2, IconSquarePlus } from '@tabler/icons-vue'
import HojaInferior from './HojaInferior.vue'
import { enCelular, esIphone, verPasos } from '../instalar'

/*
 * Pasos para instalar la app cuando el navegador no deja hacerlo con un botón: en iPhone (Safari),
 * en Android desde el menú del navegador y en el computador desde la barra de direcciones.
 */
const cerrar = () => (verPasos.value = false)

const guia = computed(() => {
  if (esIphone) {
    return {
      titulo: 'Instalar en el iPhone',
      nota: 'Si no ve el botón Compartir, abra esta página en Safari.',
      pasos: [
        { icono: IconShare2, texto: 'Toque el botón <strong>Compartir</strong>, abajo en la pantalla (el cuadrito con la flecha hacia arriba).' },
        { icono: IconSquarePlus, texto: 'Baje y toque <strong>Agregar a inicio</strong>.' },
        { icono: IconCircleCheck, texto: 'Toque <strong>Agregar</strong>, arriba a la derecha. Listo: búsquela en su pantalla de inicio.' },
      ],
    }
  }
  if (enCelular) {
    return {
      titulo: 'Instalar en el celular',
      nota: 'Funciona mejor en Google Chrome. Si no ve la opción, abra esta página en Chrome.',
      pasos: [
        { icono: IconDotsVertical, texto: 'Toque los <strong>tres puntos</strong> del navegador, arriba a la derecha.' },
        { icono: IconSquarePlus, texto: 'Toque <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.' },
        { icono: IconCircleCheck, texto: 'Toque <strong>Instalar</strong>. Listo: búsquela en su pantalla de inicio.' },
      ],
    }
  }
  return {
    titulo: 'Instalar en el computador',
    nota: 'Funciona en Google Chrome y Microsoft Edge.',
    pasos: [
      {
        icono: IconDeviceDesktopDown,
        texto: 'Al final de la barra de direcciones (donde está la dirección de la página), haga clic en el ícono de <strong>instalar</strong>.',
      },
      { icono: IconDotsVertical, texto: 'Si no lo ve, abra el menú de los <strong>tres puntos</strong> y busque <strong>Instalar Cuentas Claras</strong>.' },
      { icono: IconCircleCheck, texto: 'Haga clic en <strong>Instalar</strong>. Listo: queda en el escritorio y en el menú de inicio.' },
    ],
  }
})
</script>

<template>
  <HojaInferior :abierta="verPasos" :titulo="guia.titulo" @cerrar="cerrar" @enviar="cerrar">
    <p class="suave">Así se abre como cualquier aplicación, sin buscar la página. Son tres pasos:</p>
    <ol class="pasos">
      <li v-for="(paso, i) in guia.pasos" :key="i">
        <span class="paso-icono" aria-hidden="true"><component :is="paso.icono" :size="24" /></span>
        <span class="paso-numero">Paso {{ i + 1 }}</span>
        <!-- Textos fijos escritos aquí (no vienen del usuario): se pueden mostrar con negritas -->
        <span v-html="paso.texto" />
      </li>
    </ol>
    <p class="suave pequeno">{{ guia.nota }}</p>
    <template #acciones>
      <button class="boton">Entendido</button>
    </template>
  </HojaInferior>
</template>

<style scoped>
.pasos {
  list-style: none;
  margin: 0;
  padding: 0;
}

/* El ícono va con posición absoluta (sin "gap" en flex: Android 7) */
.pasos li {
  position: relative;
  min-height: 48px;
  padding: 12px 0 12px 60px;
  line-height: 1.4;
}

.pasos li + li {
  border-top: 1px solid var(--linea);
}

.paso-icono {
  position: absolute;
  left: 0;
  top: 12px;
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  color: var(--primario-700);
  background: var(--primario-50);
  border-radius: 14px;
}

.paso-numero {
  display: block;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--primario-700);
}
</style>
