# GitRift

Cliente Git de escritorio rápido y visual. Construido con Tauri v2 + Svelte 5.

- **Arranque:** < 1 segundo
- **RAM:** ~50 MB
- **Binario:** ~10 MB

---

## Características

- Grafo de commits visual (canvas, multi-rama con lanes)
- Búsqueda de commits por mensaje, autor o hash
- Staging por archivo o total, con diff coloreado
- Diff de conflictos con colores (ours / sep / theirs)
- Ramas: checkout, merge, merge FF, rebase, renombrar, eliminar
- Tags: crear, eliminar, push
- Stash: crear, aplicar, eliminar
- Cherry-pick, revert, reset (soft / mixed / hard)
- Pull (merge) y Pull with rebase
- Push / Fetch con manejo de credenciales HTTPS
- Clonar repositorios
- Repo switcher con búsqueda (Ctrl+K) — cambia de proyecto sin reiniciar
- Detección de operaciones en curso (cherry-pick / merge / rebase) con Continue/Abort

---

## Prerequisitos

- [Node.js](https://nodejs.org/) 18+
- [Rust](https://rustup.rs/) (instalar con `rustup`)
- Linux: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`

```bash
# Instalar Rust (una vez)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Dependencias del sistema (Ubuntu/Debian)
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential libssl-dev \
  libayatana-appindicator3-dev librsvg2-dev
```

---

## Correr en desarrollo

```bash
cd minikraken/
export PATH="$HOME/.cargo/bin:$PATH"
npm install
npm run tauri dev
```

La primera compilación tarda ~5-10 min (Rust). Las siguientes toman ~4s.
Los cambios en `.svelte` y `.ts` se aplican en vivo via HMR sin reiniciar.

## Build de producción

```bash
npm run tauri build
# Binario en: src-tauri/target/release/bundle/
```

---

## Stack técnico

| | |
|---|---|
| Framework desktop | Tauri v2 |
| Frontend | Svelte 5 + SvelteKit (SPA mode) |
| Bundler | Vite 6 |
| Lenguaje | TypeScript |
| Ejecución de git | `@tauri-apps/plugin-shell` (args como array, sin shell injection) |
| CSS | Un único `app.css` con variables de tema en `:root` |
| Estado | `svelte/store` writable |
| Persistencia | localStorage (repos recientes) |

---

## Estructura

```
src/
├── routes/+page.svelte    # Punto de entrada — router Welcome ↔ Main
├── app.css                # Todo el CSS
└── lib/
    ├── git.ts             # Todas las operaciones git (~50 funciones)
    ├── stores.ts          # Estado global + refreshAll() + openRepoByPath()
    ├── graph.ts           # Algoritmo del grafo de commits (canvas)
    └── components/        # Componentes UI
        ├── Toolbar.svelte
        ├── RepoSwitcher.svelte
        ├── BranchPanel.svelte
        ├── CommitGraph.svelte
        ├── CommitRow.svelte
        ├── StagingPanel.svelte
        ├── Welcome.svelte
        ├── ContextMenu.svelte
        ├── Toast.svelte
        └── modals/

src-tauri/
├── tauri.conf.json          # Config de ventana y plugins
├── capabilities/default.json # Permisos de shell/dialog/opener
└── src/main.rs + lib.rs     # Boilerplate Rust (no tocar)
```

---

## Decisiones de diseño

**¿Por qué Tauri y no Electron?**
Electron bundlea Chromium completo (~150 MB, ~250 MB RAM). Tauri usa el WebView del sistema operativo y Rust como backend: el binario pesa ~10 MB y usa ~50 MB de RAM. La experiencia es nativa y el arranque es instantáneo.

**¿Por qué no hay proceso backend en Rust?**
Toda la lógica git corre desde TypeScript usando `@tauri-apps/plugin-shell`, que permite ejecutar comandos del sistema como `git` directamente. Los argumentos van en array (no como string), lo que elimina el riesgo de shell injection sin necesitar escapado.

**¿Por qué un solo `app.css`?**
La app tiene un tema oscuro uniforme con variables CSS. Mantener todo el CSS en un archivo facilita ajustar el tema globalmente sin buscar en múltiples archivos.
