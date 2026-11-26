# Artilume T1-P Studio

Aplicativo **open-source** estilo **LightBurn** (desktop **Windows** e mobile **Android**) para transformar qualquer imagem ou vetor em G-code GRBL 1.1 e controlar a gravadora a laser **Artilume T1-P (12W · área útil padrão 150 × 200 mm · ESP32 / MKS GRBL)**.

## Status Atual

- **Windows (Electron / Web):** editor completo, importação de imagens e vetores, geração/exportação de G-code, preview de percurso e simulador local operacionais; camadas de transporte USB Serial (`CH340`), Wi-Fi HTTP e TCP GRBL prontas para uso.
- **Android (APK / Capacitor):** **ainda sem conexão com a gravadora** — o aplicativo Android funciona para edição no canvas, ajuste raster/vetores, preview e simulador local, porém a conexão física com a gravadora no Android ainda não está ativa/validada (em desenvolvimento).

## Recursos Implementados

- **Importação e Gravação de Qualquer Imagem (PNG, JPG, WebP, BMP):**
  - Pipeline *raster* completo: **Escala de Cinza** (`M4` dinâmico), **Pontilhado / Dithering** (**Floyd-Steinberg**, **Stucki**, **Jarvis**, **Atkinson**) e **Limiar (P&B)**.
  - Ajustes ao vivo: brilho, contraste, gama, inverter cores, resolução (DPI / intervalo de linha), varredura bidirecional e **overscan** (margem de aceleração para não queimar bordas).
  - **Vetorizar Imagem (*Trace Image*):** converte contornos de imagens raster em caminhos vetoriais editáveis para corte ou gravação de linha.
- **Importação de Vetores (SVG e DXF):**
  - Parser para caminhos, curvas Bézier, formas geométricas e polilinhas DXF, escalando automaticamente para a mesa `150 × 200 mm`, com suporte a **Linha** e **Preenchimento (Fill / hachura)**.
- **Fluxo Estilo LightBurn (Desktop e Mobile):**
  - Canvas vetorial responsivo em mm (`150 × 200 mm`, grade `10/50 mm`, auto-ajuste à janela e zoom `50%–300%`), iniciando com o logo da Tentak.
  - Manipulação direta no canvas: arrastar, redimensionar pelas 8 alças com trava de proporção (`Shift` alterna), rotacionar pela alça circular (`Shift` trava em `15°`), espelhar H/V, centralizar, duplicar e desfazer/refazer (`Ctrl+Z` / `Ctrl+Y`).
  - **Camadas (`C00`–`C03`) e Presets de Materiais 12W:** MDF 3mm, compensado, couro, papelão, acrílico preto 3mm, alumínio anodizado e foto em madeira.
  - **Preview do Percurso do Laser:** visualização de cortes (`M4`, vermelho) e deslocamentos rápidos (`G0`, azul tracejado) com estimativa de distância e tempo.
  - Salvar/abrir projeto local (`.artilume.json`) e exportar `.gcode`.
- **Conectividade:**
  - **Windows (Electron):** proxy HTTP sem CORS (`192.168.4.1/command`), socket TCP GRBL (`:8080` / `:23`) e USB Serial (`CH340`, `115200 baud`).
  - **Android (Capacitor 7):** ⚠️ **ainda sem conexão ativa com a gravadora** (base do plugin nativo `ArtilumeWifiPlugin.java` em desenvolvimento; use o Simulador Local no Android por enquanto).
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

Projeto desenvolvido pela **Tentak** (*Tecnologia e Criatividade*) e compartilhado de forma **open-source** com a comunidade maker e de gravação a laser.

- **Instagram:** [@tentak.tec](https://www.instagram.com/tentak.tec/)
- **Site oficial:** [www.tentak.group](https://www.tentak.group)

## Licença

Distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](LICENSE) para mais informações.
