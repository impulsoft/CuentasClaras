<?php

namespace App\Http\Controllers;

use App\Http\Resources\UsuarioResource;
use App\Mail\RecuperarContrasena;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class ContrasenaController extends Controller
{
    // Intentos fallidos de recuperar con el código, por usuario, antes de bloquearlo una hora
    public const INTENTOS_RECUPERAR = 10;

    // Intentos fallidos de comprobar la contraseña en la pantalla del PIN antes de cerrar esa sesión
    public const INTENTOS_VERIFICAR = 5;

    /*
     * Pantalla del PIN (app del dueño): si olvidó el PIN o se equivocó 5 veces, confirma con la
     * contraseña de la cuenta y crea un PIN nuevo; los datos del celular quedan intactos.
     * Si la contraseña también falla 5 veces, se cierra esa sesión: quien tiene el celular no es
     * el dueño. Al volver a entrar con usuario y contraseña, lo que no se había subido se sube.
     */
    public function verificar(Request $request)
    {
        $datos = $request->validate(
            ['contrasena' => ['required', 'string', 'max:100']],
            ['contrasena.required' => 'Escriba la contraseña de su cuenta.'],
        );
        $usuario = $request->user();
        $clave = 'verificar:'.$usuario->id;

        if (Hash::check($datos['contrasena'], $usuario->password)) {
            RateLimiter::clear($clave);

            return response()->noContent();
        }

        RateLimiter::hit($clave, 3600);
        if (RateLimiter::attempts($clave) >= self::INTENTOS_VERIFICAR) {
            RateLimiter::clear($clave);
            $usuario->currentAccessToken()?->delete();

            return response()->json([
                'codigo' => 'sesion_cerrada',
                'mensaje' => 'Se cerró la sesión por seguridad. Entre de nuevo con su usuario y contraseña.',
            ], 401);
        }

        $quedan = self::INTENTOS_VERIFICAR - RateLimiter::attempts($clave);
        throw ValidationException::withMessages([
            'contrasena' => "La contraseña no es correcta. Le quedan {$quedan} ".($quedan === 1 ? 'intento' : 'intentos').'.',
        ]);
    }

    /**
     * RF-47: cambiar la contraseña escribiendo la actual y la nueva. Con una contraseña temporal
     * (RF-46) no se pide la actual: la acaba de escribir para entrar.
     * Las otras sesiones se cierran cuando sincronicen (SesionVigente); esta sigue con un token nuevo.
     */
    public function cambiar(Request $request)
    {
        $usuario = $request->user();
        $temporal = $usuario->debe_cambiar_contrasena;

        $datos = $request->validate([
            'actual' => [$temporal ? 'nullable' : 'required', 'string', 'max:100'],
            'nueva' => ['required', 'string', 'min:8', 'max:100'],
        ], [
            'actual.required' => 'Escriba su contraseña actual.',
            'nueva.required' => 'Escriba la contraseña nueva.',
            'nueva.min' => 'La contraseña nueva debe tener al menos 8 caracteres.',
            'max' => 'La contraseña es demasiado larga.',
        ]);

        if (! $temporal && ! Hash::check($datos['actual'], $usuario->password)) {
            throw ValidationException::withMessages(['actual' => 'La contraseña actual no es correcta.']);
        }
        if (Hash::check($datos['nueva'], $usuario->password)) {
            throw ValidationException::withMessages(['nueva' => 'La contraseña nueva debe ser distinta de la anterior.']);
        }

        $usuario->update([
            'password' => $datos['nueva'],
            'debe_cambiar_contrasena' => false,
            'sesiones_validas_desde' => now(),
        ]);

        $nombre = $usuario->currentAccessToken()?->name ?? 'Dispositivo';
        $usuario->currentAccessToken()?->delete();

        return [
            'token' => $usuario->createToken($nombre)->plainTextToken,
            'usuario' => new UsuarioResource($usuario->load('negocio')),
        ];
    }

    /*
     * El admin crea su código de recuperación (Cuenta). Se muestra una sola vez; si crea otro, el
     * anterior deja de servir.
     */
    public function crearCodigo(Request $request)
    {
        $usuario = $request->user();

        return ['codigo' => $usuario->crearCodigoRecuperacion(), 'creado_en' => $usuario->codigo_recuperacion_en->toIso8601String()];
    }

    /*
     * "¿Olvidó su contraseña?" del admin: con su usuario y su código de recuperación pone una
     * contraseña nueva, sin terminal. El código sirve una sola vez y se cierran sus sesiones abiertas.
     * Los dueños no tienen código: a ellos el admin les da una contraseña temporal (RF-46).
     */
    public function recuperar(Request $request)
    {
        $datos = $request->validate([
            'usuario' => ['required', 'string', 'max:50'],
            'codigo' => ['required', 'string', 'max:40'],
            'nueva' => ['required', 'string', 'min:8', 'max:100'],
        ], [
            'usuario.required' => 'Escriba su usuario.',
            'codigo.required' => 'Escriba el código de recuperación.',
            'nueva.required' => 'Escriba la contraseña nueva.',
            'nueva.min' => 'La contraseña nueva debe tener al menos 8 caracteres.',
            'max' => 'Este dato es demasiado largo.',
        ]);

        /*
         * Además del límite por equipo (5 por minuto, en la ruta), un límite por usuario: después de
         * 10 intentos fallidos con el mismo usuario se bloquea una hora, aunque prueben desde
         * equipos distintos. Con un código de 12 letras al azar, adivinarlo así es imposible.
         */
        $clave = 'recuperar:'.mb_strtolower(trim($datos['usuario']));
        if (RateLimiter::tooManyAttempts($clave, self::INTENTOS_RECUPERAR)) {
            throw ValidationException::withMessages([
                'codigo' => 'Demasiados intentos fallidos con este usuario. Espere una hora y vuelva a intentar.',
            ])->status(429);
        }

        $usuario = User::where('usuario', $datos['usuario'])->where('rol', User::ADMIN)->first();
        $valido = $usuario && $usuario->activo && $usuario->codigo_recuperacion
            && Hash::check(User::normalizarCodigo($datos['codigo']), $usuario->codigo_recuperacion);
        if (! $valido) {
            RateLimiter::hit($clave, 3600);
            // El mismo mensaje en todos los casos, para no dar pistas de qué usuarios existen
            throw ValidationException::withMessages(['codigo' => 'El usuario o el código no son correctos.']);
        }
        RateLimiter::clear($clave);

        $usuario->forceFill([
            'password' => $datos['nueva'],
            'debe_cambiar_contrasena' => false,
            'sesiones_validas_desde' => now(),
            'codigo_recuperacion' => null,
            'codigo_recuperacion_en' => null,
        ])->save();
        $usuario->tokens()->delete();

        return ['mensaje' => 'Listo: ya puede entrar con su contraseña nueva. Ese código ya no sirve: cree otro en Cuenta.'];
    }

    /*
     * "¿Olvidó su contraseña?": si el usuario tiene un correo registrado, se le envía un enlace para
     * poner una contraseña nueva (vence en 30 minutos y sirve una vez). Sirve para el admin y para
     * los dueños. La respuesta es la misma exista o no el usuario, para no dar pistas.
     */
    public function enviarEnlace(Request $request)
    {
        $datos = $request->validate(['usuario' => ['required', 'string', 'max:50']], ['usuario.required' => 'Escriba su usuario.']);
        $respuesta = ['mensaje' => 'Si su usuario tiene un correo registrado, le enviamos un enlace para poner una contraseña nueva. Revise también la carpeta de spam.'];

        $usuario = User::where('usuario', trim($datos['usuario']))->first();
        // Un enlace por minuto como máximo, para que nadie le llene el correo
        if (! $usuario || ! $usuario->activo || ! $usuario->email
            || ($usuario->recuperar_vence_en && $usuario->recuperar_vence_en->copy()->subMinutes(29)->isFuture())) {
            return $respuesta;
        }

        $token = Str::random(48);
        $usuario->forceFill(['recuperar_token' => $token, 'recuperar_vence_en' => now()->addMinutes(30)])->save();
        $enlace = config('cierre.web_url').'/restablecer?usuario='.rawurlencode($usuario->usuario).'&token='.$token;

        try {
            Mail::to($usuario->email)->send(new RecuperarContrasena($usuario, $enlace));
        } catch (Throwable $e) {
            Log::error('No se pudo enviar el correo para recuperar la contraseña', ['usuario' => $usuario->id, 'error' => $e->getMessage()]);

            return response()->json(['message' => 'No se pudo enviar el correo en este momento. Intente más tarde o pídale ayuda al administrador.'], 503);
        }

        return $respuesta;
    }

    // Con el enlace del correo: la contraseña nueva. Cierra las sesiones abiertas.
    public function restablecerConEnlace(Request $request)
    {
        $datos = $request->validate([
            'usuario' => ['required', 'string', 'max:50'],
            'token' => ['required', 'string', 'max:100'],
            'nueva' => ['required', 'string', 'min:8', 'max:100'],
        ], [
            'nueva.required' => 'Escriba la contraseña nueva.',
            'nueva.min' => 'La contraseña nueva debe tener al menos 8 caracteres.',
            'max' => 'Este dato es demasiado largo.',
        ]);

        $usuario = User::where('usuario', $datos['usuario'])->first();
        $valido = $usuario && $usuario->activo && $usuario->recuperar_token
            && $usuario->recuperar_vence_en?->isFuture()
            && Hash::check($datos['token'], $usuario->recuperar_token);
        if (! $valido) {
            throw ValidationException::withMessages(['token' => 'Este enlace ya no sirve o venció. Pida uno nuevo en la pantalla de entrar.']);
        }

        $usuario->forceFill([
            'password' => $datos['nueva'],
            'debe_cambiar_contrasena' => false,
            'sesiones_validas_desde' => now(),
            'recuperar_token' => null,
            'recuperar_vence_en' => null,
        ])->save();
        $usuario->tokens()->delete();

        return ['mensaje' => 'Listo: ya puede entrar con su contraseña nueva.'];
    }
}
