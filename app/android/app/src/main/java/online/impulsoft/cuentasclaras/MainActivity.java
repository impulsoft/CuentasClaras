package online.impulsoft.cuentasclaras;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Pieza propia de la app: si el celular está en silencio (ver TimbrePlugin)
        registerPlugin(TimbrePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
