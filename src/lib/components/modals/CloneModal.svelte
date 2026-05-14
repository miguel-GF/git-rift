<script lang="ts">
  import { cloneModalOpen, openRepoByPath, toast } from '$lib/stores';
  import * as git from '$lib/git';

  let url      = $state('');
  let dir      = $state('');
  let status   = $state('');
  let statusColor = $state('');
  let cloning  = $state(false);

  async function browse() {
    const d = await git.pickDirectory();
    if (d) dir = d;
  }

  async function doClone() {
    if (!url.trim()) { status = 'Please enter a repository URL.'; statusColor = 'var(--accent-red)'; return; }
    if (!dir)        { status = 'Please select a folder to clone into.'; statusColor = 'var(--accent-red)'; return; }
    cloning = true;
    status = 'Cloning repository… this may take a moment.';
    statusColor = 'var(--text-secondary)';
    const r = await git.cloneRepo(url.trim(), dir);
    if (!r.success) {
      status = '✕  ' + (r.error?.split('\n')[0] || 'Clone failed');
      statusColor = 'var(--accent-red)';
      cloning = false;
      return;
    }
    status = '✓  Cloned successfully!';
    statusColor = 'var(--accent-green)';
    setTimeout(async () => {
      cloneModalOpen.set(false);
      await openRepoByPath(r.path!);
    }, 700);
  }

  function close() {
    if (cloning) return;
    cloneModalOpen.set(false);
    url = ''; dir = ''; status = ''; cloning = false;
  }
</script>

{#if $cloneModalOpen}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="min-width:440px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">
        <div style="font-weight:600;font-size:15px">Clone Repository</div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px;line-height:1">✕</button>
      </div>
      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:6px">Repository URL</label>
      <input type="url" bind:value={url} placeholder="https://github.com/user/repo.git" style="margin-bottom:14px" autocomplete="off">
      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:6px">Clone into</label>
      <div style="display:flex;gap:8px;margin-bottom:8px">
        <input type="text" value={dir} placeholder="Select a folder…" style="margin-bottom:0;flex:1" readonly>
        <button onclick={browse} style="padding:8px 14px;background:var(--bg-hover);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);cursor:pointer;font-family:'Outfit',sans-serif;font-size:13px;white-space:nowrap">Browse…</button>
      </div>
      <div style="font-size:12px;min-height:18px;margin-bottom:12px;line-height:1.5;color:{statusColor}">{status}</div>
      <div class="modal-actions">
        <button onclick={close} disabled={cloning}>Cancel</button>
        <button class="primary" onclick={doClone} disabled={cloning}>
          {#if cloning}
            <div class="spinner" style="width:12px;height:12px;border-width:2px;margin:0 6px 0 0;display:inline-block;vertical-align:middle"></div>Cloning…
          {:else}
            Clone
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}
