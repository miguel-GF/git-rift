<script lang="ts">
  import { branchModalOpen, toast, refreshAll } from '$lib/stores';
  import * as git from '$lib/git';

  let name = $state('');
  let el = $state<HTMLInputElement | undefined>(undefined);

  $effect(() => { if ($branchModalOpen && el) setTimeout(() => el!.focus(), 50); });

  async function create() {
    if (!name.trim()) return;
    const r = await git.createBranch(name.trim());
    if (r.success) {
      toast(`Branch "${name.trim()}" created`, 'success');
      branchModalOpen.set(false);
      name = '';
      await refreshAll();
    } else {
      toast(r.error || 'Failed to create branch', 'error');
    }
  }

  function close() { branchModalOpen.set(false); name = ''; }
</script>

{#if $branchModalOpen}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal">
      <h3>Create New Branch</h3>
      <input type="text" bind:this={el} bind:value={name} placeholder="Branch name…" onkeydown={(e) => e.key === 'Enter' && create()}>
      <div class="modal-actions">
        <button onclick={close}>Cancel</button>
        <button class="primary" onclick={create} disabled={!name.trim()}>Create</button>
      </div>
    </div>
  </div>
{/if}
