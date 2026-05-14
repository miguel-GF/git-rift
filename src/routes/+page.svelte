<script lang="ts">
  import '../app.css';
  import { currentRepo, theme } from '$lib/stores';
  import Welcome from '$lib/components/Welcome.svelte';
  import Toolbar from '$lib/components/Toolbar.svelte';
  import BranchPanel from '$lib/components/BranchPanel.svelte';
  import CommitGraph from '$lib/components/CommitGraph.svelte';
  import StagingPanel from '$lib/components/StagingPanel.svelte';
  import ContextMenu from '$lib/components/ContextMenu.svelte';
  import Toast from '$lib/components/Toast.svelte';
  import CloneModal from '$lib/components/modals/CloneModal.svelte';
  import GitOpModal from '$lib/components/modals/GitOpModal.svelte';
  import CredentialModal from '$lib/components/modals/CredentialModal.svelte';
  import BranchModal from '$lib/components/modals/BranchModal.svelte';
  import InputModal from '$lib/components/modals/InputModal.svelte';
  import FileHistoryModal from '$lib/components/modals/FileHistoryModal.svelte';
  import GitignoreModal from '$lib/components/modals/GitignoreModal.svelte';
  import BlameModal from '$lib/components/modals/BlameModal.svelte';
  import BranchCompareModal from '$lib/components/modals/BranchCompareModal.svelte';
  import StatsModal from '$lib/components/modals/StatsModal.svelte';
  import SSHKeyModal from '$lib/components/modals/SSHKeyModal.svelte';
  import ConflictEditorModal from '$lib/components/modals/ConflictEditorModal.svelte';

  $effect(() => {
    document.body.classList.toggle('light', $theme === 'light');
  });
</script>

<svelte:head>
  <title>GitRift</title>
</svelte:head>

{#if $currentRepo}
  <Toolbar />
  <div class="main-layout">
    <BranchPanel />
    <CommitGraph />
    <StagingPanel />
  </div>
{:else}
  <Welcome />
{/if}

<!-- Global overlays — always mounted -->
<ContextMenu />
<Toast />
<CloneModal />
<GitOpModal />
<CredentialModal />
<BranchModal />
<InputModal />
<FileHistoryModal />
<GitignoreModal />
<BlameModal />
<BranchCompareModal />
<StatsModal />
<SSHKeyModal />
<ConflictEditorModal />
