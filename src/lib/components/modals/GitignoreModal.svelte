<script lang="ts">
  import { gitignoreModal, toast, refreshAll } from '$lib/stores';
  import * as git from '$lib/git';

  let content = $state('');
  let loading = $state(false);
  let saving  = $state(false);

  $effect(() => {
    if ($gitignoreModal) {
      loading = true;
      git.readGitignore().then(c => { content = c; loading = false; });
    }
  });

  function close() { gitignoreModal.set(false); }

  async function save() {
    saving = true;
    const r = await git.saveGitignore(content);
    saving = false;
    if (r.success) {
      toast('.gitignore saved', 'success');
      await refreshAll();
      close();
    } else {
      toast(r.error || 'Save failed', 'error');
    }
  }
</script>

{#if $gitignoreModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="min-width:540px;max-width:700px;width:90%">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--accent-orange)" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
          <div style="font-weight:600;font-size:15px">.gitignore Editor</div>
        </div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
      </div>

      {#if loading}
        <div class="loading"><div class="spinner"></div>Loading…</div>
      {:else}
        <p style="font-size:12px;color:var(--text-secondary);margin-bottom:10px">
          Patterns to ignore — one per line. Lines starting with <code style="font-family:'JetBrains Mono',monospace;background:var(--bg-hover);padding:1px 5px;border-radius:3px">#</code> are comments.
        </p>
        <textarea
          bind:value={content}
          rows={18}
          spellcheck={false}
          style="width:100%;background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;padding:10px 12px;color:var(--text-primary);font-family:'JetBrains Mono',monospace;font-size:12px;resize:vertical;outline:none;line-height:1.7;transition:border-color .15s"
          onfocus={(e) => (e.currentTarget as HTMLTextAreaElement).style.borderColor = 'var(--accent-cyan)'}
          onblur={(e) => (e.currentTarget as HTMLTextAreaElement).style.borderColor = 'var(--border)'}
        ></textarea>
      {/if}

      <div class="modal-actions" style="margin-top:14px">
        <button onclick={close}>Cancel</button>
        <button class="primary" disabled={saving || loading} onclick={save}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  </div>
{/if}
