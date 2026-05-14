<script lang="ts">
  import { sshKeyModal, toast } from '$lib/stores';
  import * as git from '$lib/git';
  import type { SshKey } from '$lib/git';

  let keys       = $state<SshKey[]>([]);
  let loading    = $state(false);
  let generating = $state(false);
  let showForm   = $state(false);
  let keyType    = $state<'ed25519' | 'rsa'>('ed25519');
  let comment    = $state('');
  let keyName    = $state('id_ed25519');
  let newPubKey  = $state('');

  $effect(() => {
    if ($sshKeyModal) { loadKeys(); showForm = false; newPubKey = ''; }
  });

  async function loadKeys() {
    loading = true;
    keys = await git.listSshKeys();
    loading = false;
  }

  async function generate() {
    if (!keyName.trim()) { toast('Enter a key name', 'error'); return; }
    generating = true;
    newPubKey = '';
    const r = await git.generateSshKey(keyType, comment || 'GitRift key', keyName);
    generating = false;
    if (r.success) {
      toast('SSH key generated!', 'success');
      newPubKey = r.publicKey || '';
      showForm = false;
      await loadKeys();
    } else {
      toast(r.error?.split('\n')[0] || 'Generation failed', 'error');
    }
  }

  function copyKey(key: string) {
    navigator.clipboard.writeText(key);
    toast('Public key copied to clipboard', 'success');
  }

  function close() { sshKeyModal.set(false); }

  $effect(() => { if (keyType === 'ed25519') keyName = 'id_ed25519'; else keyName = 'id_rsa'; });
</script>

{#if $sshKeyModal}
  <div class="modal-overlay" onclick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div class="modal" style="min-width:520px;max-width:680px;max-height:80vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
      <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid var(--border);flex-shrink:0">
        <div style="display:flex;align-items:center;gap:10px">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--accent-orange)" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
          <span style="font-weight:600;font-size:14px">SSH Key Manager</span>
        </div>
        <div style="display:flex;gap:8px">
          <button onclick={() => showForm = !showForm} style="background:var(--accent-cyan);border:none;color:var(--bg-deepest);padding:5px 12px;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
            + Generate Key
          </button>
          <button onclick={close} style="background:none;border:none;color:var(--text-dim);cursor:pointer;font-size:20px;padding:0 2px">✕</button>
        </div>
      </div>

      <div style="flex:1;overflow-y:auto;padding:16px">
        {#if showForm}
          <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:8px;padding:16px;margin-bottom:16px">
            <div style="font-weight:600;font-size:13px;margin-bottom:12px;color:var(--text-primary)">Generate new SSH key</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">
              <div>
                <label style="font-size:11px;color:var(--text-secondary);display:block;margin-bottom:4px">Key type</label>
                <select bind:value={keyType} style="width:100%;background:var(--bg-hover);border:1px solid var(--border);border-radius:5px;padding:7px 10px;color:var(--text-primary);font-family:'Outfit',sans-serif;font-size:13px;outline:none">
                  <option value="ed25519">Ed25519 (recommended)</option>
                  <option value="rsa">RSA 4096</option>
                </select>
              </div>
              <div>
                <label style="font-size:11px;color:var(--text-secondary);display:block;margin-bottom:4px">File name</label>
                <input type="text" bind:value={keyName} placeholder="id_ed25519" style="margin-bottom:0">
              </div>
            </div>
            <div style="margin-bottom:12px">
              <label style="font-size:11px;color:var(--text-secondary);display:block;margin-bottom:4px">Comment (email or label)</label>
              <input type="text" bind:value={comment} placeholder="you@example.com" style="margin-bottom:0">
            </div>
            <div style="display:flex;gap:8px">
              <button onclick={() => showForm = false} style="background:var(--bg-hover);border:1px solid var(--border);color:var(--text-secondary);padding:7px 14px;border-radius:5px;font-size:12px;cursor:pointer;font-family:'Outfit',sans-serif">Cancel</button>
              <button onclick={generate} disabled={generating} style="background:var(--accent-cyan);border:none;color:var(--bg-deepest);padding:7px 14px;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
                {generating ? 'Generating…' : 'Generate'}
              </button>
            </div>
          </div>
        {/if}

        {#if newPubKey}
          <div style="background:rgba(63,185,80,.08);border:1px solid rgba(63,185,80,.3);border-radius:8px;padding:14px;margin-bottom:16px">
            <div style="font-size:12px;font-weight:600;color:var(--accent-green);margin-bottom:8px">Key generated! Copy and add to your Git service:</div>
            <pre style="font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--text-secondary);word-break:break-all;white-space:pre-wrap;margin-bottom:10px">{newPubKey}</pre>
            <button onclick={() => copyKey(newPubKey)} style="background:var(--accent-green);border:none;color:#000;padding:6px 14px;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer;font-family:'Outfit',sans-serif">
              Copy public key
            </button>
          </div>
        {/if}

        {#if loading}
          <div class="loading"><div class="spinner"></div>Loading keys…</div>
        {:else if keys.length === 0}
          <div style="padding:20px;text-align:center;color:var(--text-dim);font-size:13px">
            No SSH keys found in ~/.ssh/
          </div>
        {:else}
          {#each keys as k}
            <div class="ssh-key-item">
              <div class="ssh-key-name">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="var(--accent-orange)" stroke-width="2"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
                {k.name}
                <span class="ssh-key-type">{k.type}</span>
              </div>
              <div class="ssh-key-value">{k.publicKey.split(' ').slice(0, 2).join(' ').slice(0, 80)}…</div>
              <div class="ssh-key-actions">
                <button onclick={() => copyKey(k.publicKey)} style="background:var(--bg-hover);border:1px solid var(--border);color:var(--text-secondary);padding:4px 10px;border-radius:4px;font-size:11px;cursor:pointer;font-family:'Outfit',sans-serif">
                  Copy public key
                </button>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  </div>
{/if}
