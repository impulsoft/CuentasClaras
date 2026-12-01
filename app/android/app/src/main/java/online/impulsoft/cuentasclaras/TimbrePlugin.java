package online.impulsoft.cuentasclaras;

import android.content.Context;
import android.media.AudioManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Le dice a la app si el celular tiene el timbre normal, o si está en silencio o en vibración.
 * Lo usa el sonido de monedas al abrir la app (src/sonido.ts): con el celular en silencio no suena.
 * No pide ningún permiso.
 */
@CapacitorPlugin(name = "Timbre")
public class TimbrePlugin extends Plugin {

    @PluginMethod
    public void modo(PluginCall call) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        boolean normal = audio != null && audio.getRingerMode() == AudioManager.RINGER_MODE_NORMAL;
        JSObject respuesta = new JSObject();
        respuesta.put("normal", normal);
        call.resolve(respuesta);
    }
}
