package com.artilume.t1p;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ArtilumeWifiPlugin.class);
        super.onCreate(savedInstanceState);
    }
}