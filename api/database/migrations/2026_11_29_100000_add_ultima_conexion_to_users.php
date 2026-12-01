<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * "Usó la app": la última vez que la cuenta habló con el servidor. Antes se sacaba de las
 * sesiones abiertas, pero ahora las sesiones vencen, se cierran a distancia y se borran, y con
 * ellas se perdía el dato. Se llena con lo que ya se sabía de las sesiones.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('ultima_conexion_en')->nullable()->after('sesiones_validas_desde');
        });

        DB::table('personal_access_tokens')
            ->where('tokenable_type', 'App\\Models\\User')
            ->whereNotNull('last_used_at')
            ->groupBy('tokenable_id')
            ->selectRaw('tokenable_id, MAX(last_used_at) AS ultima')
            ->get()
            ->each(fn ($fila) => DB::table('users')->where('id', $fila->tokenable_id)->update(['ultima_conexion_en' => $fila->ultima]));
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('ultima_conexion_en');
        });
    }
};
