<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Recuperar la contraseña por correo: el correo de cada cuenta (opcional) y el enlace que se le
 * envía (guardado cifrado, vence a los 30 minutos y sirve una sola vez).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('email', 100)->nullable()->unique()->after('telefono');
            $table->string('recuperar_token')->nullable()->after('codigo_recuperacion_en');
            $table->timestamp('recuperar_vence_en')->nullable()->after('recuperar_token');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['email']);
            $table->dropColumn(['email', 'recuperar_token', 'recuperar_vence_en']);
        });
    }
};
