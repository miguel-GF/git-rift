<script lang="ts">
  import { conflictEditorModal, toast, refreshAll } from '$lib/stores';
  import * as git from '$lib/git';

  interface Block {
    type: 'ours' | 'theirs' | 'context';
    lines: string[];
    chosen?: 'ours' | 'theirs' | 'both' | null;
    oursLines?: string[];
    theirsLines?: string[];
  }

  let rawContent = $state('');
  let blocks     = $state<Block[]>([]);
  let loading    = $state(false);
  let saving     = $state(false);

  $effect(() => {
    const info = $conflictEditorModal;
    if (!info) { rawContent = ''; blocks = []; return; }
    loading = true;
    git.readConflictFile(info.file).then(c => {
      rawContent = c;
      blocks = parseConflicts(c);
      loading = false;
    });
  });

  function parseConflicts(text: string): Block[] {
    const result: Block[] = [];
    const lines = text.split('\n');
    let state: 'context' | 'ours' | 'theirs' = 'context';
    let contextLines: string[] = [];
    let oursLines: string[] = [];
    let theirsLines: string[] = [];

    function flushContext() {
      if (contextLines.length > 0) {
        result.push({ type: 'context', lines: [...contextLines] });
        contextLines = [];
      }
    }

    for (const line of lines) {
      if (line.startsWith('<<<<<<<')) {
        flushContext();
        state = 'ours';
        oursLines = [];
      } else if (line.startsWith('=======') && state === 'ours') {
        state = 'theirs';
        theirsLines = [];
      } else if (line.startsWith('>>>>>>>') && state === 'theirs') {
        result.push({ type: 'ours', lines: [], oursLines: [...oursLines], theirsLines: [...theirsLines], chosen: null });
        oursLines = [];
        theirsLines = [];
        state = 'context';
      } else if (state === 'ours') {
        oursLines.push(line);
      } else if (state === 'theirs') {
        theirsLines.push(line);
      } else {
        contextLines.push(line);
      }
    }
    flushContext();
    return result;
  }

  function chooseBlock(i: number, choice: 'ours' | 'theirs' | 'both') {
    blocks = blocks.map((b, idx) => idx === i ? { ...b, chosen: choice } : b);
  }

  function buildResolved(): string {
    const parts: string[] = [];
    for (const b of blocks) {
      if (b.type === 'context') {
        parts.push(...b.lines);
      } else {
        if (!b.chosen) {
          // unresolved — keep conflict markers
          parts.push('<<<<<<< ours');
          parts.push(...(b.oursLines || []));
          parts.push('=======');
          parts.push(...(b.theirsLines || []));
          parts.push('>>>>>>> theirs');
        } else if (b.chosen === 'ours') {
          parts.push(...(b.oursLines || []));
        } else if (b.chosen === 'theirs') {
          parts.push(...(b.theirsLines || []));
        } else {
          parts.push(...(b.oursLines || []), ...(b.theirsLines || []));
        }
      }
    }
    return parts.join('\n');
  }

  let allResolved = $derived(blocks.filter(b => b.type !== 'context').every(b => b.chosen));
  let conflictCount = $derived(blocks.filter(b => b.type !== 'context').length);
  let resolvedCount = $derived(blocks.filter(b => b.type !== 'context' && b.chosen).length);

  async function saveResolved() {
    const info = $conflictEditorModal;
    if (!info) return;
    saving = true;
    const resolved = buildResolved();
    const r = await git.resolveConflict(info.file, resolved);
    saving = false;
    if (r.success) {
      toast(`${info.file} resolved and staged`, 'success');
      await refreshAll();
      conflictEditorModal.set(null);
    } else {
      toast(r.error || 'Failed to resolve', 'error');
    }
  }

  function close() { conflictEditorModal.set(null); }
</script>

{#if $conflictEditorModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="width:92%;max-width:960px;height:84vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid var(--border);flex-shrink:0">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent-orange)" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>
          <span style="font-weight:600;font-size:14px">Resolve Conflicts</span>
          <span style="font-family:'JetBrains Mono',monospace;font-size:12px;color:var(--accent-cyan);background:var(--bg-hover);padding:2px 8px;border-radius:4px">{$conflictEditorModal?.file}</span>
          <span style="font-size:12px;color:{allResolved ? 'var(--accent-green)' : 'var(--accent-orange)'}">
            {resolvedCount}/{conflictCount} resolved
          </span>
        </div>
        <div style="display:flex;gap:8px">
          {#if allResolved}
            <button onclick={saveResolved} disabled={saving} style="background:var(--accent-green);border:none;color:#000;padding:6px 14px;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
              {saving ? 'Saving…' : 'Save & Stage'}
            </button>
          {/if}
          <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
        </div>
      </div>

      {#if loading}
        <div class="loading" style="flex:1"><div class="spinner"></div>Loading…</div>
      {:else}
        <div class="conflict-blocks" style="flex:1">
          {#each blocks as block, i}
            {#if block.type === 'context'}
              {#if block.lines.filter(l => l.trim()).length > 0}
                <div style="font-family:'JetBrains Mono',monospace;font-size:11.5px;padding:0 12px;color:var(--text-dim);white-space:pre;background:transparent;border-left:3px solid transparent;line-height:20px">
                  {#each block.lines.slice(0, 5) as line}
                    <div>{line || ' '}</div>
                  {/each}
                  {#if block.lines.length > 5}
                    <div style="color:var(--text-dim);font-style:italic;padding:2px 0">… {block.lines.length - 5} more lines</div>
                  {/if}
                </div>
              {/if}
            {:else}
              <div class="conflict-block" style="margin:4px 0;border:1px solid var(--border);border-radius:6px;overflow:hidden">
                <div class="conflict-block-header ours">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
                  Current (HEAD / Ours)
                  <div style="margin-left:auto;display:flex;gap:6px">
                    <button class="conflict-resolve-btn ours" class:active={block.chosen === 'ours'} onclick={() => chooseBlock(i, 'ours')}
                      style={block.chosen === 'ours' ? 'background:rgba(63,185,80,.25);font-weight:700' : ''}>
                      ✓ Accept ours
                    </button>
                    <button class="conflict-resolve-btn both" class:active={block.chosen === 'both'} onclick={() => chooseBlock(i, 'both')}
                      style={block.chosen === 'both' ? 'background:rgba(210,153,34,.25);font-weight:700' : ''}>
                      Accept both
                    </button>
                  </div>
                </div>
                <div class="conflict-block-ours conflict-block-content">
                  {#each (block.oursLines || []) as line}
                    <div style="line-height:20px">{line || ' '}</div>
                  {/each}
                </div>
                <div class="conflict-block-header theirs" style="border-top:1px solid var(--border)">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  Incoming (Theirs)
                  <div style="margin-left:auto">
                    <button class="conflict-resolve-btn theirs" class:active={block.chosen === 'theirs'} onclick={() => chooseBlock(i, 'theirs')}
                      style={block.chosen === 'theirs' ? 'background:rgba(248,81,73,.25);font-weight:700' : ''}>
                      ✓ Accept theirs
                    </button>
                  </div>
                </div>
                <div class="conflict-block-theirs conflict-block-content">
                  {#each (block.theirsLines || []) as line}
                    <div style="line-height:20px">{line || ' '}</div>
                  {/each}
                </div>
              </div>
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}
