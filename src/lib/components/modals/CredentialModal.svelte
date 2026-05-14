<script lang="ts">
  import { credentialModal, toast, refreshAll, AUTH_ERROR } from '$lib/stores';
  import * as git from '$lib/git';

  const SERVICES: Record<string, { name: string; tokenUrl: string; description: string; passLabel: string }> = {
    'github.com':    { name: 'GitHub',    tokenUrl: 'https://github.com/settings/tokens/new?scopes=repo', description: 'GitHub requires a Personal Access Token (PAT) instead of your password.', passLabel: 'Personal Access Token' },
    'gitlab.com':    { name: 'GitLab',    tokenUrl: 'https://gitlab.com/-/profile/personal_access_tokens', description: 'GitLab requires a Personal Access Token with "read_repository" and "write_repository" scopes.', passLabel: 'Personal Access Token' },
    'bitbucket.org': { name: 'Bitbucket', tokenUrl: 'https://bitbucket.org/account/settings/app-passwords/new', description: 'Bitbucket requires an App Password instead of your account password.', passLabel: 'App Password' },
  };

  let username  = $state('');
  let password  = $state('');
  let showPass  = $state(false);
  let statusMsg = $state('');
  let statusColor = $state('');
  let saving    = $state(false);
  let remoteUrl = $state('');
  let service   = $state<typeof SERVICES[string] | null>(null);

  $effect(() => {
    if ($credentialModal) {
      username = ''; password = ''; statusMsg = ''; statusColor = ''; saving = false;
      git.getRemoteUrl().then(url => {
        remoteUrl = url || '';
        if (remoteUrl && !remoteUrl.startsWith('http')) {
          statusMsg = 'SSH remotes use SSH keys, not passwords. Configure your SSH key instead.';
          statusColor = 'var(--accent-orange)';
          service = null;
          return;
        }
        try {
          const host = new URL(url || '').hostname;
          service = SERVICES[host] || null;
        } catch { service = null; }
      });
    }
  });

  function close() { credentialModal.set(null); }

  async function saveCredentials() {
    if (!username.trim() || !password.trim()) {
      statusMsg = 'Please fill in both fields.'; statusColor = 'var(--accent-red)'; return;
    }
    if (!remoteUrl.startsWith('http')) {
      statusMsg = 'Cannot save credentials for SSH remotes.'; statusColor = 'var(--accent-red)'; return;
    }
    saving = true;
    statusMsg = 'Testing credentials…'; statusColor = 'var(--text-secondary)';

    const testResult = await git.testCredential({ remoteUrl, username, password });
    if (!testResult.success) {
      statusMsg = '✕  ' + (testResult.error?.split('\n')[0] || 'Authentication failed');
      statusColor = 'var(--accent-red)';
      saving = false;
      return;
    }

    const u = new URL(remoteUrl);
    const storeResult = await git.storeCredential({ protocol: u.protocol.replace(':',''), host: u.hostname, username, password });
    saving = false;
    if (!storeResult.success) {
      statusMsg = '✕  Could not save credentials: ' + (storeResult.error || '');
      statusColor = 'var(--accent-red)';
      return;
    }

    statusMsg = '✓  Credentials saved!'; statusColor = 'var(--accent-green)';
    const pendingOp = $credentialModal?.pendingOp;
    setTimeout(async () => {
      credentialModal.set(null);
      if (pendingOp) {
        const r = await pendingOp();
        if (r && !r.success) toast(r.error?.split('\n')[0] || 'Operation failed', 'error');
        else if (r?.success) { toast('Operation complete', 'success'); await refreshAll(); }
      }
    }, 600);
  }

  async function openTokenLink() {
    if (service) await git.openUrl(service.tokenUrl);
  }
</script>

{#if $credentialModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="min-width:420px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--accent-cyan)" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <div>
            <div style="font-weight:600;font-size:15px">Authentication Required</div>
            <div style="font-size:12px;color:var(--text-secondary)">{service ? service.name : remoteUrl}</div>
          </div>
        </div>
        <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;line-height:1;padding:0 2px">✕</button>
      </div>

      {#if service}
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;line-height:1.6">{service.description}</p>
        <button onclick={openTokenLink} style="display:flex;align-items:center;gap:8px;width:100%;background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;padding:10px 14px;color:var(--accent-cyan);font-size:13px;cursor:pointer;margin-bottom:16px;text-align:left">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          Create a {service.passLabel}
        </button>
      {/if}

      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:6px">Username</label>
      <input type="text" bind:value={username} placeholder="your username" autocomplete="username" style="margin-bottom:14px">

      <label style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:6px">{service?.passLabel || 'Password / Token'}</label>
      <div style="position:relative;margin-bottom:8px">
        <input type={showPass ? 'text' : 'password'} bind:value={password} placeholder="paste your token here" autocomplete="current-password" style="margin-bottom:0;padding-right:42px;width:100%">
        <button onclick={() => showPass = !showPass} style="position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:15px;padding:0;line-height:1">👁</button>
      </div>

      <div style="font-size:12px;min-height:20px;margin-bottom:12px;line-height:1.5;color:{statusColor}">{statusMsg}</div>
      <div class="modal-actions">
        <button onclick={close}>Cancel</button>
        <button class="primary" disabled={saving} onclick={saveCredentials}>
          {saving ? 'Testing…' : 'Test & Save'}
        </button>
      </div>
    </div>
  </div>
{/if}
