<?php

namespace App\Http\Controllers;

use App\Http\Resources\UsuarioResource;
use App\Models\User;
use App\Support\Sesiones;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SesionController extends Controller
{
    /*
     * Intentos fallidos para entrar con una misma cuenta (desde cualquier lugar) antes de
     * bloquearla un rato. Además del límite por conexión de la ruta (10 por minuto).
     * La contraseña temporal que da el admin la desbloquea de una vez.
     */
    public const INTENTOS_ENTRAR = 10;
    public const MINUTOS_BLOQUEO = 15;

    public static function claveIntentos(string $usuario): string
    {
        return 'entrar:'.mb_strtolower(trim($usuario));
    }

    public static function desbloquear(string $usuario): void
    {
        RateLimiter::clear(self::claveIntentos($usuario));
    }

    // Minutos que le faltan a una cuenta bloqueada (null si no está bloqueada)
    public static function minutosBloqueada(string $usuario): ?int
    {
        $clave = self::claveIntentos($usuario);

        return RateLimiter::tooManyAttempts($clave, self::INTENTOS_ENTRAR)
            ? max(1, (int) ceil(RateLimiter::availableIn($clave) / 60))
            : null;
    }

    // RF-01: usuario y contraseña; el token queda guardado en el dispositivo (RF-48)
    public function iniciar(Request $request)
    {
        $datos = $request->validate([
            'usuario' => ['required', 'string', 'max:50'],
            'contrasena' => ['required', 'string', 'max:100'],
            'dispositivo' => ['nullable', 'string', 'max:100'],
        ], [
            'required' => 'Escriba su usuario y su contraseña.',
        ]);

        $clave = self::claveIntentos($datos['usuario']);
        if ($minutos = self::minutosBloqueada($datos['usuario'])) {
            return response()->json([
                'codigo' => 'cuenta_bloqueada',
                'mensaje' => "Por seguridad, esta cuenta quedó bloqueada por varios intentos fallidos. Intente de nuevo en {$minutos} ".($minutos === 1 ? 'minuto' : 'minutos').' o pídale al administrador una contraseña temporal.',
            ], 429);
        }

        $usuario = User::where('usuario', $datos['usuario'])->first();

        // Se compara siempre una contraseña, exista o no el usuario: así la respuesta tarda lo
        // mismo y no se puede saber por el tiempo qué usuarios existen
        $correcta = Hash::check($datos['contrasena'], $usuario?->password ?? self::hashDeRelleno());

        if (! $usuario || ! $correcta) {
            RateLimiter::hit($clave, self::MINUTOS_BLOQUEO * 60);
            throw ValidationException::withMessages([
                'usuario' => 'El usuario o la contraseña no son correctos.',
            ]);
        }
        RateLimiter::clear($clave);
        Sesiones::registrarUso($usuario);

        if (! $usuario->activo) {
            return response()->json([
                'codigo' => 'cuenta_desactivada',
                'mensaje' => 'Su cuenta está desactivada. Comuníquese con el administrador.',
            ], 403);
        }

        return [
            'token' => $usuario->createToken($datos['dispositivo'] ?? 'Dispositivo')->plainTextToken,
            'usuario' => new UsuarioResource($usuario->load('negocio')),
        ];
    }

    // Contraseña cifrada que no es de nadie, con el mismo costo que las reales
    private static function hashDeRelleno(): string
    {
        return Cache::rememberForever('sesion:hash-de-relleno:'.config('hashing.bcrypt.rounds'), fn () => Hash::make(Str::random(40)));
    }

    public function yo(Request $request)
    {
        return new UsuarioResource($request->user()->load('negocio'));
    }

    // Mi cuenta: las sesiones abiertas en sus dispositivos (esta incluida)
    public function sesiones(Request $request)
    {
        return Sesiones::abiertas($request->user(), $request->user()->currentAccessToken());
    }

    // Mi cuenta: "Cerrar sesión en los otros dispositivos" (por ejemplo, si perdió un celular)
    public function cerrarOtras(Request $request)
    {
        $usuario = $request->user();
        $cerradas = $usuario->tokens()->whereKeyNot($usuario->currentAccessToken()->id)->delete();

        return ['cerradas' => $cerradas];
    }

    // RF-02: cierra la sesión solo en este dispositivo
    public function cerrar(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
