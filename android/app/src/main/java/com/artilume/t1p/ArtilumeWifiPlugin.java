package com.artilume.t1p;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "ArtilumeWifi")
public class ArtilumeWifiPlugin extends Plugin {

    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private Network laserNetwork;

    @PluginMethod
    public void connectToLaserAp(PluginCall call) {
        String ssid = call.getString("ssid", "artilume_T1");
        String password = call.getString("password", "12345678");

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            JSObject ret = new JSObject();
            ret.put("bound", false);
            ret.put("ssid", ssid);
            ret.put("message", "Android < 10: conecte manualmente ao Wi-Fi " + ssid + ".");
            call.resolve(ret);
            return;
        }

        releaseCallbackInternal();

        connectivityManager = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivityManager == null) {
            call.reject("ConnectivityManager indisponivel.");
            return;
        }

        WifiNetworkSpecifier specifier = new WifiNetworkSpecifier.Builder()
            .setSsid(ssid)
            .setWpa2Passphrase(password)
            .build();

        NetworkRequest request = new NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .setNetworkSpecifier(specifier)
            .build();

        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                laserNetwork = network;
                JSObject ret = new JSObject();
                ret.put("bound", true);
                ret.put("ssid", ssid);
                ret.put("message", "Conectado ao AP " + ssid + " mantendo 4G/5G ativo.");
                call.resolve(ret);
            }

            @Override
            public void onUnavailable() {
                call.reject("Nao foi possivel conectar ao Wi-Fi " + ssid + " (cancelado ou fora de alcance).");
            }

            @Override
            public void onLost(Network network) {
                if (laserNetwork != null && laserNetwork.equals(network)) {
                    laserNetwork = null;
                }
            }
        };

        connectivityManager.requestNetwork(request, networkCallback);
    }

    @PluginMethod
    public void releaseLaserAp(PluginCall call) {
        releaseCallbackInternal();
        JSObject ret = new JSObject();
        ret.put("released", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void httpCommand(PluginCall call) {
        String host = call.getString("host", "192.168.4.1");
        Integer port = call.getInt("port", 80);
        String command = call.getString("command", "?");

        getBridge().execute(() -> {
            HttpURLConnection conn = null;
            try {
                String encoded = URLEncoder.encode(command, StandardCharsets.UTF_8.name());
                URL url = new URL("http://" + host + ":" + port + "/command?commandText=" + encoded);
                if (laserNetwork != null) {
                    conn = (HttpURLConnection) laserNetwork.openConnection(url);
                } else {
                    conn = (HttpURLConnection) url.openConnection();
                }
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(4500);
                conn.setReadTimeout(4500);

                int status = conn.getResponseCode();
                BufferedReader reader = new BufferedReader(
                    new InputStreamReader(
                        status >= 400 ? conn.getErrorStream() : conn.getInputStream(),
                        StandardCharsets.UTF_8
                    )
                );
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line).append("\n");
                }
                reader.close();

                JSObject ret = new JSObject();
                ret.put("statusCode", status);
                ret.put("body", body.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Erro HTTP Artilume (" + host + ":" + port + "): " + e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private void releaseCallbackInternal() {
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {
            }
        }
        networkCallback = null;
        laserNetwork = null;
    }
}