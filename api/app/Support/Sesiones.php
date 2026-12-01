<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Cuánto dura una sesión (cada sesión es un token de un dispositivo):
 * - Admin: se cierra tras 30 minutos sin usar el panel y, aunque lo esté usando, a las 12 horas.
 *   Su cuenta puede ver y cambiar todos los negocios.
 * - Dueño: se cierra tras 30 días sin que el celular hable con el servidor. La app funciona sin
 *   internet, así que en el celular lo protege además un PIN (se pide tras 5 minutos sin usarla).
 * Los tiempos están en config/cierre.php ('sesiones').
 */
final class Sesiones
{
    public static function vencida(PersonalAccessToken $token, ?Carbon $ahora = null): bool
    {
        $ahora ??= now();
        $usuario = $token->tokenable;
        if (! $usuario instanceof User) {
            return true;
        }

        $ultimoUso = $token->last_used_at ?? $token->created_at;
        $minutosSinUso = $ultimoUso ? $ultimoUso->diffInMinutes($ahora, true) : PHP_INT_MAX;
        $config = config('cierre.sesiones');

        if ($usuario->rol === User::ADMIN) {
            $minutosAbierta = $token->created_at ? $token->created_at->diffInMinutes($ahora, true) : PHP_INT_MAX;

            return $minutosSinUso >= $config['admin_sin_uso'] || $minutosAbierta >= $config['admin_maximo'];
        }

        return $minutosSinUso >= $config['dueno_sin_uso'];
    }

    /**
     * "Usó la app": se guarda en la cuenta la última vez que habló con el servidor (como mucho
     * una vez cada 5 minutos, para no escribir en la base con cada pedido).
     */
    public static function registrarUso(User $usuario): void
    {
        if ($usuario->ultima_conexion_en === null || $usuario->ultima_conexion_en->lessThan(now()->subMinutes(5))) {
            $usuario->forceFill(['ultima_conexion_en' => now()])->saveQuietly();
        }
    }

    /**
     * Las sesiones abiertas de una persona, la más reciente primero, para "Mi cuenta" y para el
     * admin en Usuarios: en qué dispositivo, cuándo se usó por última vez y si es la de quien mira.
     */
    public static function abiertas(User $usuario, ?PersonalAccessToken $actual = null): array
    {
        return $usuario->tokens()->get()
            ->each(fn (PersonalAccessToken $token) => $token->setRelation('tokenable', $usuario))
            ->reject(fn (PersonalAccessToken $token) => self::vencida($token))
            ->sortByDesc(fn (PersonalAccessToken $token) => $token->last_used_at ?? $token->created_at)
            ->map(fn (PersonalAccessToken $token) => [
                'id' => $token->id,
                'dispositivo' => $token->name,
                'ultimo_uso' => ($token->last_used_at ?? $token->created_at)?->toIso8601String(),
                'abierta_el' => $token->created_at?->toIso8601String(),
                'esta' => $actual !== null && $token->is($actual),
            ])->values()->all();
    }
}
