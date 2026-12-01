<?php

namespace App\Models;

use App\Models\Concerns\PerteneceANegocio;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Un registro que el dueño eliminó (un cierre de caja): ver la migración create_eliminaciones
#[Fillable(['tabla', 'registro_id', 'fecha', 'motivo', 'usuario_id'])]
class Eliminacion extends Model
{
    use PerteneceANegocio;

    protected $table = 'eliminaciones';

    protected function casts(): array
    {
        return ['fecha' => 'date:Y-m-d'];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
