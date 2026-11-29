<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

// Correo con el enlace para poner una contraseña nueva (vence a los 30 minutos y sirve una vez)
class RecuperarContrasena extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public User $usuario, public string $enlace) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Cambie su contraseña de Cierre de Caja');
    }

    public function content(): Content
    {
        return new Content(view: 'correos.recuperar');
    }
}
