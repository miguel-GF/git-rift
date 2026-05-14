<script lang="ts">
  import { inputModal, toast } from '$lib/stores';

  let value = $state('');
  let busy  = $state(false);
  let el    = $state<HTMLInputElement | undefined>(undefined);

  $effect(() => {
    if ($inputModal) {
      value = $inputModal.initialValue ?? '';
      busy  = false;
      setTimeout(() => el?.focus(), 50);
    }
  });

  function close() { if (!busy) inputModal.set(null); }

  async function confirm() {
    if (!value.trim() || !$inputModal) return;
    busy = true;
    try { await $inputModal.onConfirm(value.trim()); }
    catch (e) { toast(String(e), 'error'); }
    busy = false;
    inputModal.set(null);
  }
</script>

{#if $inputModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal">
      <h3>{$inputModal.title}</h3>
      <input
        type="text"
        bind:this={el}
        bind:value
        placeholder={$inputModal.placeholder}
        onkeydown={(e) => e.key === 'Enter' && confirm()}
        style="margin-bottom:16px"
      >
      <div class="modal-actions">
        <button onclick={close} disabled={busy}>Cancel</button>
        <button class="primary" onclick={confirm} disabled={!value.trim() || busy}>
          {busy ? 'Working…' : 'Confirm'}
        </button>
      </div>
    </div>
  </div>
{/if}
