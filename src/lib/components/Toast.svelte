<script lang="ts">
  import { toastMsg } from '$lib/stores';
</script>

{#if $toastMsg}
  <div class="toast {$toastMsg.type}">{$toastMsg.msg}</div>
{/if}
