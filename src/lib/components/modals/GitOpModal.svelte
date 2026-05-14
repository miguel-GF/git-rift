<script lang="ts">
  import { gitOpModal, toast } from '$lib/stores';

  let running = $state(false);

  async function confirm() {
    if (!$gitOpModal) return;
    running = true;
    try { await $gitOpModal.onConfirm(); }
    catch (e) { toast(String(e), 'error'); }
    running = false;
    gitOpModal.set(null);
  }
</script>

{#if $gitOpModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) gitOpModal.set(null); }}>
    <div class="modal">
      <h3>{$gitOpModal.title}</h3>
      <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;line-height:1.6">{$gitOpModal.desc}</p>
      {#if $gitOpModal.warning}
        <div style="background:rgba(248,81,73,.08);border:1px solid rgba(248,81,73,.3);border-radius:6px;padding:10px 14px;font-size:12px;color:var(--accent-red);margin-bottom:16px;line-height:1.5">{$gitOpModal.warning}</div>
      {/if}
      <div class="modal-actions">
        <button onclick={() => gitOpModal.set(null)}>Cancel</button>
        <button class={$gitOpModal.danger ? 'danger-btn' : 'primary'} disabled={running} onclick={confirm}>
          {running ? 'Running…' : 'Proceed'}
        </button>
      </div>
    </div>
  </div>
{/if}
