# Artilume T1-P Studio

Aplicativo estilo **LightBurn** (mobile **Android** e desktop **Windows**) para desenhar, configurar camadas de corte/gravação, gerar G-code GRBL 1.1 e controlar a gravadora a laser **Artilume T1-P (12W · área útil padrão 150 × 200 mm · ESP32 / MKS GRBL)**.

## Arquitetura unificada (Android + Windows)

- **Núcleo compartilhado (`src/`):** React 19 + TypeScript + Vite
  - Canvas vetorial em milímetros (`WorkspaceCanvas`) com grade, zoom, seleção/arrasto e mira em tempo real da cabeça do laser.
  - Painel **Cortes / Camadas** (`C00` a `C03`) com modo **Linha** ou **Preencher**, velocidade (`mm/min`), potência (`%`), número de passes e ativação por camada.
  - **Gerador de G-code GRBL 1.1** (`src/core/gcodeGenerator.ts`) com modo dinâmico `M4`/`M5`, estimativa de distância/tempo e função **Moldura (Frame)** segura.
  - **Camada de transporte (`src/transport/`):** Simulador local (padrão seguro), Wi-Fi HTTP (`192.168.4.1/command`), TCP GRBL (`:8080` / `:23`) e USB Serial (`CH340`, `115200 baud`).
- **Desktop Windows (`electron/`):** Electron com preload seguro (`contextIsolation: true`) oferecendo proxy HTTP sem CORS e socket TCP direto para a Artilume T1-P, além de suporte a Web Serial (CH340) e empacotamento via `electron-builder`.
- **Mobile Android (`android/`):** Projeto nativo Android via **Capacitor 7**, incluindo o plugin nativo Android (Java) **`ArtilumeWifiPlugin`** que utiliza `ConnectivityManager.requestNetwork()` (`WifiNetworkSpecifier`) para conectar à rede Wi-Fi `artilume_T1` **sem desconectar os dados móveis (4G/5G)** do celular.

## Como executar

### 1. Desenvolvimento Web / Testes
```powershell
npm install
npm test
npm run dev
```

### 2. Desktop Windows (Electron)
```powershell
npm run desktop:dev
# Ou empacotar para Windows:
npm run desktop:pack
```

### 3. Mobile Android (Capacitor + Android Studio)
```powershell
npm run android:sync
npm run android:open
```

## Protocolo e Segurança
Consulte [docs/ARTILUME_T1P_PROTOCOL.md](docs/ARTILUME_T1P_PROTOCOL.md) para detalhes de comunicação (AP `192.168.4.1`, modo STA `$ESP100/$ESP101/$ESP110`, driver CH340 e travas de segurança).
