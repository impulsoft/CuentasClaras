<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px 12px;background:#f4f6f5;font-family:Arial,Helvetica,sans-serif;color:#17211d">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6eae8;border-radius:16px">
    <tr>
      <td style="padding:28px 24px">
        <p style="margin:0 0 4px;font-size:14px;color:#5a6560">Cierre de Caja</p>
        <h1 style="margin:0 0 16px;font-size:22px">Cambie su contraseña</h1>
        <p style="margin:0 0 16px;font-size:16px;line-height:1.5">
          Hola {{ \Illuminate\Support\Str::before($usuario->nombre, ' ') }}, alguien pidió cambiar la contraseña del usuario
          <strong>{{ $usuario->usuario }}</strong>. Si fue usted, toque el botón y escriba una contraseña nueva.
        </p>
        <p style="margin:0 0 20px">
          <a href="{{ $enlace }}" style="display:inline-block;padding:14px 22px;background:#0f6e56;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:bold;font-size:16px">Poner una contraseña nueva</a>
        </p>
        <p style="margin:0 0 8px;font-size:14px;color:#5a6560">El enlace sirve una sola vez y vence en 30 minutos.</p>
        <p style="margin:0;font-size:14px;color:#5a6560">Si usted no lo pidió, no haga nada: su contraseña sigue igual.</p>
      </td>
    </tr>
  </table>
</body>
</html>
