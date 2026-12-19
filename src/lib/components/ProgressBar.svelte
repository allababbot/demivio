<script lang="ts">
  export let progress: number = 0;
  export let estimate: number = 0;

  $: percent = Math.min(100, Math.max(0, Math.round(progress * 100)));
</script>

<div class="card progress-card" role="status">
  <p class="progress-label">
    {#if estimate > 0}
      Memproses {estimate.toLocaleString("id-ID")} kombinasi… <span class="progress-percent">{percent}%</span>
    {:else}
      Memproses…
    {/if}
  </p>
  <div
    class="progress-bar"
    role="progressbar"
    aria-label="Kemajuan simulasi"
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow={percent}
  >
    <div class="progress-fill" style="width: {percent}%"></div>
  </div>
</div>

<style>
  .progress-card {
    padding: var(--space-4) var(--space-6);
  }

  .progress-label {
    margin: 0 0 var(--space-3);
    font-size: var(--text-sm);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .progress-percent {
    color: var(--text);
    font-weight: 700;
  }

  .progress-bar {
    width: 100%;
    height: 8px;
    background: var(--surface-alt);
    border: 1px solid var(--border);
    border-radius: var(--radius-full);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: var(--primary);
    border-radius: var(--radius-full);
    transition: width 0.2s ease;
  }
</style>
