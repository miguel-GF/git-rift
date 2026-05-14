# GitRift — Contexto para Claude / AI

## Qué es este proyecto

GitRift es un cliente Git de escritorio con interfaz gráfica. Usa **Tauri v2** (backend nativo) + **Svelte 5** (frontend reactivo). No hay servidor, no hay Electron: el binario final pesa ~10 MB y arranca en <1 segundo.

El proyecto vive en la carpeta `minikraken/` (nombre de carpeta histórico, el producto se llama GitRift). La carpeta hermana `git-client/` es un prototipo Electron obsoleto — no tocar.

---

## Stack

| Capa | Tecnología | Nota clave |
|---|---|---|
| Shell | Tauri v2 | WebKitGTK en Linux, no Chromium |
| Frontend | Svelte 5 + SvelteKit | Modo SPA (`ssr = false`) |
| Bundler | Vite 6 | HMR funciona en `tauri dev` |
| Git | `@tauri-apps/plugin-shell` | Ejecuta `git` directamente desde TS |
| Diálogos | `@tauri-apps/plugin-dialog` | `open({ directory: true })` |
| URLs externas | `@tauri-apps/plugin-opener` | `openUrl(url)` |
| Estado global | `svelte/store` writable | **NO runes en archivos .ts** |
| Persistencia | `localStorage` | Repos recientes |
| Grafo | Canvas API | `graph.ts` + `CommitRow.svelte` |

---

## Estructura de archivos

```
src/
├── routes/+page.svelte       # Raíz: if $currentRepo → main layout, else → Welcome
├── app.css                   # TODO el CSS: variables :root, componentes, temas
└── lib/
    ├── git.ts                # ~50 funciones git exportadas (la única capa de datos)
    ├── stores.ts             # Estado global + helpers (refreshAll, openRepoByPath)
    ├── graph.ts              # buildGraph() para calcular lanes del canvas
    └── components/
        ├── Toolbar.svelte        # Pull/Push/Fetch/Branch + RepoSwitcher
        ├── RepoSwitcher.svelte   # Dropdown de cambio de repo (Ctrl+K)
        ├── BranchPanel.svelte    # Panel izquierdo: ramas, tags, stashes
        ├── CommitGraph.svelte    # Panel central: búsqueda + lista de commits
        ├── CommitRow.svelte      # Fila de commit con canvas del grafo
        ├── StagingPanel.svelte   # Panel derecho: staging + diff + commit
        ├── Welcome.svelte        # Pantalla inicial: abrir repo / clonar / recientes
        ├── ContextMenu.svelte    # Menú contextual (commit, branch, tag)
        ├── Toast.svelte          # Notificaciones flotantes
        └── modals/
            ├── BranchModal.svelte      # Crear rama
            ├── CloneModal.svelte       # Clonar repositorio
            ├── CredentialModal.svelte  # Credenciales HTTPS
            ├── GitOpModal.svelte       # Confirmación de ops peligrosas
            └── InputModal.svelte       # Input genérico (renombrar, crear tag)

src-tauri/
├── tauri.conf.json           # Ventana + plugins.shell.open (solo regex de URL)
├── capabilities/default.json # Permisos: shell:allow-execute scope=[git], dialog, opener
├── Cargo.toml                # tauri + plugin-shell + plugin-dialog + plugin-opener
└── src/
    ├── main.rs               # 3 líneas — solo arranca Tauri
    └── lib.rs                # Registra plugins: shell, dialog, opener
```

---

## Arquitectura: cómo fluye todo

### 1. Ejecución de git (`git.ts`)

```typescript
import { Command } from '@tauri-apps/plugin-shell';

// Para consultas locales rápidas
async function g(args: string[]) {
  return Command.create('git', args, { cwd: currentRepo }).execute();
}

// Para operaciones de red (push/pull/fetch/clone) — desactiva prompts interactivos
async function gNet(args: string[]) {
  return Command.create('git', args, { cwd: currentRepo, env: GIT_ENV }).execute();
}
```

- Los args son **array**, nunca string → sin riesgo de shell injection, sin `shellEscape`
- `GIT_ENV` incluye `GIT_TERMINAL_PROMPT=0` y `GIT_ASKPASS=echo` para que las ops de red fallen en lugar de colgarse esperando input
- El scope de shell está en `capabilities/default.json` con `"allow": [{ "name": "git", "cmd": "git", "args": true }]`
- **NO poner scope en `tauri.conf.json`** — solo va `"plugins": { "shell": { "open": "^https?://" } }`

### 2. Estado global (`stores.ts`)

```typescript
// Stores principales
export const currentRepo   = writable<string | null>(null);
export const commits       = writable<Commit[]>([]);
export const branches      = writable<Branch[]>([]);
export const currentBranch = writable<string>('');
export const status        = writable<FileStatus[]>([]);
export const stashes       = writable<StashEntry[]>([]);
export const tags          = writable<Tag[]>([]);
export const repoOperation = writable<RepoOperation>(null); // cherry-pick/merge/rebase/revert en curso

// Helpers clave
export async function refreshAll()              // Recarga todos los datos del repo actual
export async function openRepoByPath(path)      // Valida, setea currentRepo, llama refreshAll
```

- Los stores usan `writable()` de `svelte/store` — **no runes**: los runes (`$state`, `$derived`) solo funcionan dentro de archivos `.svelte`
- `refreshAll()` hace todas las llamadas en paralelo con `Promise.all`

### 3. Svelte 5 — patrones críticos

```svelte
<!-- En componentes .svelte: sí se usan runes -->
let valor = $state('');
let derivado = $derived(valor.trim());
$effect(() => { /* side effect cuando cambia algo */ });

<!-- Suscripción a stores: prefijo $ -->
{$currentRepo}
{$commits.length}
```

**Errores comunes a evitar:**
- ❌ `onclick|stopPropagation` — no existe en Svelte 5
- ✅ `onclick={(e) => { e.stopPropagation(); fn(); }}`
- ❌ Runes en archivos `.ts` — no compilan
- ✅ `$state` / `$derived` solo en `.svelte`
- ❌ `bind:this` como `let el: HTMLElement` sin `$state`
- ✅ `let el = $state<HTMLInputElement | undefined>(undefined)`

### 4. Grafo de commits (canvas)

`buildGraph(commits)` en `graph.ts` calcula a qué "lane" (columna) pertenece cada commit y qué líneas debe dibujar. `CommitRow.svelte` recibe esa info y dibuja en un `<canvas>` de 120×36px por fila. El algoritmo es O(n) con un mapa de hashes a lanes activos.

### 5. Permisos Tauri v2 (importante)

```json
// capabilities/default.json — AQUÍ va el scope de programas
{
  "permissions": [
    { "identifier": "shell:allow-execute", "allow": [{ "name": "git", "cmd": "git", "args": true, "sidecar": false }] },
    "shell:allow-stdin-write",
    "dialog:allow-open",
    "opener:allow-open-url"
  ]
}

// tauri.conf.json — SOLO la regex para abrir URLs en browser
{
  "plugins": { "shell": { "open": "^https?://" } }
}
```

---

## Funciones git implementadas

| Categoría | Funciones |
|---|---|
| Repo | `isGitRepo`, `pickDirectory`, `setCurrentRepo` |
| Log/Estado | `getLog`, `getBranches`, `getCurrentBranch`, `getStatus` |
| Diff | `getDiff`, `getCommitDiff` |
| Staging | `stageFile`, `unstageFile`, `stageAll`, `unstageAll`, `discardFile`, `discardAll` |
| Commit | `commit`, `commitAmend`, `getLastCommitMsg` |
| Tags | `getTags`, `createTag`, `deleteTag`, `pushTag` |
| Ramas | `checkout`, `createBranch`, `renameBranch`, `deleteBranch` |
| Remote | `pull`, `pullRebase`, `push`, `fetch`, `cloneRepo`, `getRemoteUrl` |
| Credenciales | `storeCredential`, `testCredential` |
| Historial | `cherryPick`, `revert`, `reset` (soft/mixed/hard) |
| Merge/Rebase | `merge`, `mergeFf`, `rebase` |
| Operaciones en curso | `getRepoOperation`, `abortOperation`, `continueOperation` |
| Stash | `stashPush`, `stashList`, `stashApply`, `stashDrop` |

---

## Git status parsing

`git status --porcelain` devuelve dos caracteres por archivo:
- Col 1 (`x`): estado en el índice (staged)
- Col 2 (`y`): estado en el working tree (unstaged)
- Valores: `M`=modified, `A`=added, `D`=deleted, `R`=renamed, `?`=untracked

Reglas de categorización:
```typescript
// Staged
f.x !== ' ' && f.x !== '?'

// Unstaged (incluye untracked)
(f.y !== ' ' && f.y !== '?') || (f.x === '?' && f.y === '?')

// Un archivo puede aparecer en AMBAS si x='M' y y='M'
```

---

## Estilo / CSS

Todo el CSS está en `src/app.css`. Variables en `:root`:

```css
--accent-cyan:    #58d4f0   /* acciones, links, repo activo */
--accent-green:   #3fb950   /* éxito, ramas locales */
--accent-red:     #f85149   /* errores, eliminar, conflictos-theirs */
--accent-orange:  #d29922   /* advertencias, conflictos en curso */
--accent-purple:  #bc8cff   /* refs remotas */
```

- Fuente UI: `Outfit`
- Fuente código/diff/hashes: `JetBrains Mono`
- Todos los elementos interactivos tienen `transition: 0.1-0.15s`
- Toasts: esquina inferior derecha, auto-dismiss 3s

---

## Cómo correr

```bash
cd minikraken/   # nombre de carpeta histórico
export PATH="$HOME/.cargo/bin:$PATH"   # Linux: cargo en PATH
npm install
npm run tauri dev     # Primera vez: ~5-10 min (compila Rust). Después: ~4s
npm run tauri build   # Genera binario en src-tauri/target/release/bundle/
```

---

## Qué NO hay (aún)

- Hunk staging (stagear líneas individuales)
- File history (log de un archivo)
- Interactive rebase (squash, reorder, fixup)
- SSH key management
