# Artilume T1-P Studio

Aplicativo estilo **LightBurn** (mobile **Android** e desktop **Windows**) para transformar qualquer imagem ou vetor em G-code GRBL 1.1 e controlar a gravadora a laser **Artilume T1-P (12W · área útil padrão 150 × 200 mm · ESP32 / MKS GRBL)**.

## Recursos Implementados

- **Importação e Gravação de Qualquer Imagem (PNG, JPG, WebP, BMP):**
  - Pipeline *raster* completo: **Escala de Cinza** (`M4` dinâmico), **Pontilhado / Dithering** (**Floyd-Steinberg**, **Stucki**, **Jarvis**, **Atkinson**) e **Limiar (P&B)**.
  - Ajustes ao vivo: brilho, contraste, gama, inverter cores, resolução (DPI / intervalo de linha), varredura bidirecional e **overscan** (margem de aceleração para não queimar bordas).
  - **Vetorizar Imagem (*Trace Image*):** converte contornos de imagens raster em caminhos vetoriais editáveis para corte ou gravação de linha.
- **Importação de Vetores (SVG e DXF):**
  - Parser para caminhos, curvas Bézier, formas geométricas e polilinhas DXF, escalando automaticamente para a mesa `150 × 200 mm`, com suporte a **Linha** e **Preenchimento (Fill / hachura)**.
- **Fluxo Estilo LightBurn (Desktop e Mobile):**
  - Canvas vetorial em mm (`150 × 200 mm`, grade `10/50 mm`), arrastar, redimensionar com trava de proporção, rotacionar, espelhar H/V, centralizar, duplicar e desfazer/refazer (`Ctrl+Z` / `Ctrl+Y`).
  - **Presets de Materiais 12W:** MDF 3mm, compensado, couro, papelão, acrílico preto 3mm, alumínio anodizado e foto em madeira.
  - **Preview do Percurso do Laser:** visualização de cortes (`M4`, vermelho) e deslocamentos rápidos (`G0`, azul tracejado) com estimativa de distância e tempo.
  - Salvar/abrir projeto local (`.artilume.json`) e exportar `.gcode`.
- **Conectividade Unificada:**
  - **Windows (Electron):** proxy HTTP sem CORS (`192.168.4.1/command`), socket TCP GRBL (`:8080` / `:23`) e USB Serial (`CH340`, `115200 baud`).
  - **Android (Capacitor 7):** plugin nativo `ArtilumeWifiPlugin.java` usando `ConnectivityManager.requestNetwork()` (`WifiNetworkSpecifier`) para conectar ao AP `artilume_T1` mantendo o **4G/5G** ativo.
  - **Simulador Local:** testes completos de jog, moldura e G-code sem acionar o laser físico.

## Como executar

```powershell
npm install
npm test
npm run dev
npm run desktop:dev
npm run android:sync
```

Consulte [docs/ARTILUME_T1P_PROTOCOL.md](docs/ARTILUME_T1P_PROTOCOL.md) para detalhes do protocolo e segurança operacional.
## Quem Somos

Projeto desenvolvido pela **Tentak** (*Tecnologia e Criatividade*) com foco em ser compartilhado de forma **open-source** com a comunidade maker e de gravação a laser.

- **Instagram:** [@tentak.tec](https://www.instagram.com/tentak.tec/)
- **Site oficial:** [www.tentak.group](https://www.tentak.group)