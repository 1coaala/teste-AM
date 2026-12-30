# Amigos de Merda — App Web Mobile

Aplicativo web estático e otimizado para celulares com as **107 cartas reais** extraídas da pasta do Google Drive, convertidas para WebP com excelente legibilidade.

## Funcionalidades

- Sorteio aleatório real sem reposição (algoritmo **Fisher-Yates**).
- Filtro por edição: **Todas (107)**, **Principal (84)**, **Rosa (+18) (21)** e **Vermelha (2)**.
- Cada edição mantém seu próprio progresso salvo no `localStorage`.
- Monte de descarte automático com histórico visual e zoom ao tocar na carta.
- Zoom em tela cheia (`1×`, `1.6×`, `2.2×`) para leitura confortável.
- Confirmação rápida dentro da página antes de resetar/embaralhar.
- Pré-carregamento da próxima carta para transições instantâneas.
- Pronto para adicionar à tela de início do celular (`manifest.json` + ícones).

## Como publicar (100% estático)

Basta subir o conteúdo desta pasta para qualquer hospedagem gratuita:

- **Netlify**: arraste a pasta no Netlify Drop.
- **GitHub Pages**: envie os arquivos para um repositório e ative o Pages na branch principal.
- **Cloudflare Pages** ou **Vercel**: faça deploy direto da pasta sem comando de build.

Para testar localmente no computador, você pode abrir `index.html` diretamente no navegador (o catálogo também está em `js/cards.js` para funcionar mesmo sem servidor local) ou rodar:

```bash
python3 -m http.server 8000
```

## Estrutura de arquivos

```text
├── index.html          # Interface principal mobile-first
├── manifest.json       # Configuração para adicionar à tela inicial
├── css/styles.css      # Tema escuro responsivo
├── js/cards.js         # Banco de dados em JS (compatível com file://)
├── js/app.js           # Sorteio Fisher-Yates, descarte, zoom e localStorage
├── data/cartas.json    # Banco de dados em JSON para fácil edição
├── icons/              # Ícones PNG (192×192 e 512×512)
└── assets/
    ├── cartas/         # 107 cartas reais otimizadas em WebP
    └── covers/         # 3 capas das edições (Preta, Rosa, Vermelha)
```
