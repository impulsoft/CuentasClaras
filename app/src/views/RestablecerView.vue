<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { IconAlertTriangle, IconCircleCheck, IconEye, IconEyeOff, IconLock } from '@tabler/icons-vue'
import { ErrorApi, pedir } from '../api'

/*
 * Se abre con el enlace del correo "Cambie su contraseña" (?usuario=...&token=...). La persona
 * escribe la contraseña nueva dos veces. El enlace sirve una vez y vence a los 30 minutos.
 */
const route = useRoute()
const usuario = computed(() => (typeof route.query.usuario === 'string' ? route.query.usuario : ''))
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const enlaceIncompleto = computed(() => !usuario.value || !token.value)

const nueva = ref('')
const repetida = ref('')
const ver = ref(false)
const error = ref('')
const listo = ref('')
const enviando = ref(false)

async function guardar() {
  error.value = ''
  if (nueva.value.length < 8) return (error.value = 'La contraseña nueva debe tener al menos 8 letras o números.')
  if (nueva.value !== repetida.value) return (error.value = 'Las dos contraseñas no son iguales. Escríbalas otra vez.')
  enviando.value = true
  try {
    const respuesta = await pedir<{ mensaje: string }>('/recuperar/correo', {
      metodo: 'POST',
      cuerpo: { usuario: usuario.value, token: token.value, nueva: nueva.value },
    })
    listo.value = respuesta.mensaje
  } catch (e) {
    error.value =
      e instanceof ErrorApi
        ? e.sinConexion
          ? 'Para esto necesita internet.'
          : (e.de('token') ?? e.de('nueva') ?? e.message)
        : 'Ocurrió un error. Intente de nuevo.'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="entrada">
    <header class="bienvenida">
      <img class="logo" src="/marca/logo.png" alt="" aria-hidden="true" />
      <h1>Cuentas Claras</h1>
    </header>

    <main class="pantalla">
      <!-- Listo: ya puede entrar -->
      <section v-if="listo" class="tarjeta formulario">
        <p class="mensaje exito" role="status"><IconCircleCheck :size="20" aria-hidden="true" />{{ listo }}</p>
        <RouterLink :to="{ name: 'entrar' }" class="boton">Ir a entrar</RouterLink>
      </section>

      <section v-else-if="enlaceIncompleto" class="tarjeta formulario">
        <h2>Este enlace no está completo</h2>
        <p class="suave">Ábralo otra vez desde el correo, o pida uno nuevo en la pantalla de entrar con «¿Olvidó su contraseña?».</p>
        <RouterLink :to="{ name: 'entrar' }" class="boton secundario">Ir a entrar</RouterLink>
      </section>

      <form v-else class="tarjeta formulario" @submit.prevent="guardar">
        <h2>Ponga una contraseña nueva</h2>
        <p class="suave">Para el usuario <strong>{{ usuario }}</strong>.</p>

        <label class="campo">
          Contraseña nueva
          <span class="control">
            <IconLock class="icono" :size="22" aria-hidden="true" />
            <input v-model="nueva" class="con-ojo" :type="ver ? 'text' : 'password'" autocomplete="new-password" placeholder="Mínimo 8 letras o números" />
            <button type="button" class="ver" :aria-label="ver ? 'Ocultar contraseña' : 'Mostrar contraseña'" @click="ver = !ver">
              <IconEyeOff v-if="ver" :size="22" />
              <IconEye v-else :size="22" />
            </button>
          </span>
        </label>
        <label class="campo">
          Escríbala otra vez
          <span class="control">
            <IconLock class="icono" :size="22" aria-hidden="true" />
            <input v-model="repetida" :type="ver ? 'text' : 'password'" autocomplete="new-password" />
          </span>
        </label>

        <p v-if="error" class="mensaje error" role="alert"><IconAlertTriangle :size="20" aria-hidden="true" />{{ error }}</p>
        <button class="boton" :disabled="enviando">{{ enviando ? 'Guardando…' : 'Guardar contraseña' }}</button>
      </form>
    </main>
  </div>
</template>

<style scoped>
.entrada {
  min-height: 100vh;
}

.bienvenida {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 36px 24px 64px;
  padding-top: max(36px, env(safe-area-inset-top));
  text-align: center;
  color: var(--boton-texto);
  background: var(--boton-fondo);
}

.logo {
  display: block;
  width: 64px;
  height: 64px;
  border-radius: 22%; /* el logo es un cuadro redondeado: se recorta lo negro de las esquinas */
  object-fit: cover;
  box-shadow: 0 12px 24px rgb(0 0 0 / 0.35);
}

.bienvenida h1 {
  font-size: 1.5rem;
}

/* La tarjeta se monta sobre el encabezado verde */
.pantalla {
  position: relative;
  margin-top: -44px;
}

.boton {
  text-decoration: none;
}

.control input {
  padding-left: 46px;
}

/* El primero lleva el ojito a la derecha */
.control input.con-ojo {
  padding-right: 52px;
}

.ver {
  position: absolute;
  right: 6px;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  color: var(--texto-suave);
  background: none;
  border: none;
  border-radius: 10px;
  cursor: pointer;
}
</style>
