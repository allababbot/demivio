<script lang="ts">
  import { onMount } from "svelte";
  import { browser } from "$app/environment";
  import { formatRupiah } from "$lib";
  import type { CachedSimulation } from "$lib/db";
  import { getAllCachedSimulations, deleteCachedSimulation } from "$lib/db";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher<{
    load: CachedSimulation;
  }>();

  let entries: CachedSimulation[] = [];
  let open = false;

  async function refresh() {
    if (!browser) return;
    entries = await getAllCachedSimulations();
  }

  onMount(refresh);

  async function handleDelete(id: string) {
    await deleteCachedSimulation(id);
    await refresh();
  }

  function handleLoad(entry: CachedSimulation) {
    dispatch("load", entry);
    open = false;
  }

  function formatDate(ts: number): string {
    return new Date(ts).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
</script>

<div class="history-wrapper">
  <button
    class="btn btn-sm btn-outline"
    on:click={() => {
      open = !open;
      if (open) refresh();
    }}
    title="Riwayat pencarian"
    aria-expanded={open}
    aria-label={`Riwayat pencarian, ${entries.length} entri`}
  >
    Riwayat ({entries.length})
  </button>

  {#if open}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="history-overlay" on:click={() => (open = false)}></div>
  {/if}

  {#if open && entries.length > 0}
    <div class="history-dropdown">
      {#each entries as entry (entry.id)}
        <div class="history-item">
          <button
            class="history-load"
            on:click={() => handleLoad(entry)}
            title="Muat hasil ini"
          >
            <div class="history-meta">
              <span class="history-target">
                PPN {formatRupiah(entry.config.targetPpn)}
              </span>
              <span class="history-ref">
                Ref: {formatRupiah(entry.config.referenceTransaction.unitPrice)}
                × {entry.config.referenceTransaction.quantity}
              </span>
            </div>
            <div class="history-info">
              <span>{entry.results.length} hasil</span>
              <span class="history-date">{formatDate(entry.timestamp)}</span>
            </div>
          </button>
          <button
            class="history-delete"
            on:click|stopPropagation={() => handleDelete(entry.id)}
            title="Hapus"
            aria-label="Hapus entri riwayat"
          >
            ✕
          </button>
        </div>
      {/each}
    </div>
  {:else if open}
    <div class="history-dropdown history-empty">Belum ada riwayat.</div>
  {/if}
</div>

<svelte:window
  on:keydown={(e) => {
    if (e.key === "Escape") open = false;
  }}
/>

<style>
  .history-overlay {
    position: fixed;
    inset: 0;
    z-index: 49;
  }

  .history-wrapper {
    position: relative;
  }

  .history-dropdown {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    min-width: 280px;
    max-height: 320px;
    overflow-y: auto;
    background: var(--bg-card);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    z-index: 50;
    padding: var(--space-1);
  }

  .history-empty {
    padding: var(--space-4);
    text-align: center;
    color: var(--text-muted);
    font-size: var(--text-sm);
  }

  .history-item {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    border-radius: var(--radius-sm);
    transition: background-color var(--transition);
  }

  .history-item:hover {
    background: var(--bg-hover);
  }

  .history-load {
    flex: 1;
    min-height: var(--control-size);
    background: none;
    border: none;
    padding: var(--space-2) var(--space-3);
    text-align: left;
    cursor: pointer;
    color: var(--text);
    font-size: var(--text-sm);
    line-height: 1.35;
  }

  .history-meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .history-target {
    font-weight: 600;
    font-size: var(--text-sm);
  }

  .history-ref {
    color: var(--text-muted);
    font-size: var(--text-xs);
  }

  .history-info {
    display: flex;
    gap: var(--space-2);
    margin-top: 2px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .history-delete {
    background: none;
    border: none;
    cursor: pointer;
    color: var(--text-muted);
    font-size: var(--text-sm);
    min-width: 36px;
    min-height: 36px;
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    transition:
      color var(--transition),
      background-color var(--transition);
  }

  .history-delete:hover {
    color: var(--danger);
    background: var(--danger-muted);
  }
</style>
