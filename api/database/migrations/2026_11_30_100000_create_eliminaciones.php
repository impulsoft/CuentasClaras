<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Registros que el dueño eliminó (por ahora, cierres de caja). Sirve para tres cosas:
 * - que los otros celulares del negocio se enteren y lo quiten (viaja en la sincronización),
 * - que un celular con una copia vieja no lo vuelva a crear,
 * - que el admin vea quién lo eliminó, cuándo y por qué.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('eliminaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('negocio_id')->constrained('negocios');
            $table->string('tabla', 30); // 'cierres'
            $table->uuid('registro_id');
            $table->date('fecha')->nullable(); // el día del cierre eliminado
            $table->string('motivo');
            $table->foreignId('usuario_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['tabla', 'registro_id']);
            $table->index(['negocio_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('eliminaciones');
    }
};
