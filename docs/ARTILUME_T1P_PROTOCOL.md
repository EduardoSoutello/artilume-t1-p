# Protocolo e Arquitetura — Artilume T1-P (12W)

Este documento consolida as especificações técnicas levantadas sobre a gravadora a laser **Artilume T1-P** e como o aplicativo **Artilume T1-P Studio** conversa com ela no **Android** e no **Windows**.

## 1. Hardware e Firmware
- **Controladora:** ESP32 (ecossistema Makerbase / **MKS Laser**).
- **Firmware:** GRBL 1.1 / GRBL-ESP32 com modo laser (`$32=1`).
- **Área Útil Padrão:** 150 × 200 mm (largura X = 150 mm, altura Y = 200 mm, ajustável no perfil da máquina).
- **Módulo Laser:** Diodo 12W (controle PWM `S0` a `S1000`, modo dinâmico `M4` recomendado para cortes/gravações uniformes; `M3` para potência constante e enquadramento de baixa potência).
- **Driver USB (Windows):** CH340 (Serial 115200 baud, 8N1).

## 2. Modos de Conexão

### A. Wi-Fi Modo AP (Padrão de fábrica)
- **SSID padrão:** `artilume_T1` (ou prefixo `Engraver_`).
- **Senha padrão:** `12345678`.
- **IP fixo:** `192.168.4.1`.
- **Problema resolvido no Android:** Ao conectar na rede da gravadora, o Android costuma rotear todo o tráfego para o Wi-Fi sem internet. O plugin nativo Android (`ArtilumeWifiPlugin.java`) usa `ConnectivityManager.requestNetwork()` com `WifiNetworkSpecifier` para direcionar **apenas os sockets da gravadora** ao Wi-Fi `artilume_T1`, mantendo os dados móveis (**4G/5G**) livres no restante do aparelho.

### B. Wi-Fi Modo STA (Roteador da casa — 2.4 GHz)
Em placas MKS/GRBL-ESP32 com comandos `$ESP` liberados, é possível conectar a T1-P ao Wi-Fi doméstico 2.4 GHz via USB ou interface web:
```gcode
$ESP100=SEU_WIFI_2G
$ESP101=SUA_SENHA
$ESP110=STA
$ESP444=RESTART
```
No modo STA, tanto o celular Android quanto o PC Windows falam com o IP local atribuído pelo roteador sem nunca desconectar da internet.

### C. Endpoints e Portas Suportados
| Canal | Endereço / Porta | Uso no Artilume T1-P Studio |
|---|---|---|
| HTTP MKS/ESP32 | `http://192.168.4.1/command?commandText=...` | Comandos GRBL, status (`?`), jog (`$J=`), modo STA |
| TCP / Telnet GRBL | `192.168.4.1:8080` ou `:23` | Streaming contínuo de G-code linha a linha |
| USB Serial (Windows) | `COMx` (CH340, `115200` baud) | Controle direto via Web Serial API / desktop |
| Simulador Local | Interno | Testes completos de G-code, jog e moldura sem acionar laser físico |

## 3. Segurança Operacional
- O aplicativo **nunca dispara comandos de disparo de laser automaticamente** ao abrir ou conectar.
- Todo job exige confirmação explícita do operador e sempre encerra com `M5` (desligar laser) e retorno seguro.
- O enquadramento (**Frame / Moldura**) usa potência mínima configurável (padrão `1%` / `S10`) ou deslocamento com laser desligado (`0%`).
