<script lang="ts">
    import Decimal from "decimal.js";
    import type { SerializableSimulationConfig, SerializableSimulationResult, WorkerResponse } from "$lib/worker-types";
    import { validateFormInputDetails } from "$lib/validation";
    import { estimateCombinationsSimple } from "$lib/simulator";
    import { exportResultsToExcel } from "$lib/exportExcel";
    import ReferenceForm from "$lib/components/ReferenceForm.svelte";
    import TargetForm from "$lib/components/TargetForm.svelte";
    import ParametersPanel from "$lib/components/ParametersPanel.svelte";
    import ResultsTable from "$lib/components/ResultsTable.svelte";
    import ProgressBar from "$lib/components/ProgressBar.svelte";

    import HistoryPanel from "$lib/components/HistoryPanel.svelte";
    import { onMount, onDestroy } from "svelte";
    import { browser } from "$app/environment";
    import { saveToCache, getFromCache } from "$lib/db";
    import type { CachedSimulation } from "$lib/db";

    // Reference transaction
    let refPrice = 50000;
    let refQuantity = 20;
    let refDiscount = 15000;
    let targetPpn = 120000;

    // Lock states
    let isPriceLocked = false;
    let isQtyLocked = false;
    let isDiscountLocked = false;

    // Parameter defaults (reactive to reference values)
    let priceMin = 0;
    let priceMax = Math.round(refPrice * 1.25);
    let discountMin = 0;
    let discountMax = Math.round(refDiscount * 1.25);
    let qtyMin = 1;
    let qtyMax = Math.round(refQuantity * 1.25);
    let topN = 100;
    let tolerance = 1;
    let showParameters = false;

    // Track previous reference values for reactive defaults
    let prevRefPrice = refPrice;
    let prevRefQuantity = refQuantity;
    let prevRefDiscount = refDiscount;

    $: if (refPrice !== prevRefPrice) {
        priceMin = 0;
        priceMax = Math.round(refPrice * 1.25);
        prevRefPrice = refPrice;
    }

    $: if (refQuantity !== prevRefQuantity) {
        qtyMin = 1;
        qtyMax = Math.round(refQuantity * 1.25);
        prevRefQuantity = refQuantity;
    }

    $: if (refDiscount !== prevRefDiscount) {
        discountMin = 0;
        discountMax = Math.round(refDiscount * 1.25);
        prevRefDiscount = refDiscount;
    }

    // Simulation state
    let simResults: SerializableSimulationResult[] = [];
    let simFallback: SerializableSimulationResult[] = [];
    let simError: string | null = null;
    let simUnlockHint: string | null = null;
    let simRunning = false;
    let simProgress = 0;
    let simEstimate = 0;
    let simElapsed = 0;
    let currentGenerationId = 0;
    let validationErrors: string[] = [];
    let invalidFields: Record<string, boolean> = {};
    // Track workers that are still active (including those that have completed but not yet finalized)
    let activeWorkers = 0;
    let pendingWorkers = 0; // Workers that have been started but not yet completed
    let progressMap = new Map<number, number>();

    // Web Workers
    let workers: Worker[] = [];
    const numWorkers = (browser && navigator.hardwareConcurrency) || 4;

    onMount(() => {
        if (browser) {
            for (let i = 0; i < numWorkers; i++) {
                const worker = new Worker(new URL("$lib/simulator.worker.ts", import.meta.url), { type: "module" });
                workers = [...workers, worker];
            }
        }
    });

    // Keyboard shortcuts
    function handleKeydown(e: KeyboardEvent) {
        if (e.ctrlKey && e.key === "Enter") {
            e.preventDefault();
            if (!simRunning) handleSimulate();
        } else if (e.key === "Escape" && simRunning) {
            handleCancel();
        } else if (e.ctrlKey && e.key === "e") {
            e.preventDefault();
            if (simResults.length > 0) exportResultsToExcel(simResults, "demivio-kalkulator.xlsx");
        }
    }

    onMount(() => {
        if (browser) {
            document.addEventListener("keydown", handleKeydown);
        }
    });

    onDestroy(() => {
        if (browser) {
            document.removeEventListener("keydown", handleKeydown);
        }
        workers.forEach((w) => {
            w.terminate();
        });
        workers = [];
    });

    function finalizeSimulation(
        workerResults: SerializableSimulationResult[][],
        startTime: number,
        baseConfig: SerializableSimulationConfig,
        genId: number,
    ) {
        // Only process if this is the latest generation
        if (genId !== currentGenerationId) return;

        const allResults = workerResults.flat();

        // Separate in-tolerance from out-of-tolerance (fallback) results
        const inTolerance = allResults.filter((r) => !r.outOfTolerance);
        const outTolerance = allResults.filter((r) => r.outOfTolerance);

        const dedup = (arr: SerializableSimulationResult[]) =>
            Array.from(
                new Map(
                    arr.map((r) => [
                        `${r.transaction.unitPrice}|${r.transaction.quantity}|${r.transaction.discount}`,
                        r,
                    ]),
                ).values(),
            );

        const uniqueIn = dedup(inTolerance);
        uniqueIn.sort((a, b) => {
            const aPerfect = a.ppnDifference === 0;
            const bPerfect = b.ppnDifference === 0;
            if (aPerfect && !bPerfect) return -1;
            if (!aPerfect && bPerfect) return 1;
            return a.score - b.score;
        });

        simElapsed = performance.now() - startTime;
        simRunning = false;
        simProgress = 1;

        if (uniqueIn.length > 0) {
            simResults = uniqueIn.slice(0, topN);
            simError = null;
            simUnlockHint = null;
            saveToCache(baseConfig, simResults).catch(console.error);
        } else {
            simResults = [];
            simError = null;
            // Show best out-of-tolerance candidates sorted by smallest ppnDifference
            const uniqueOut = dedup(outTolerance);
            uniqueOut.sort((a, b) => a.ppnDifference - b.ppnDifference);
            simFallback = uniqueOut.slice(0, topN);

            // Build unlock hint only if some parameters are locked and no fallback was found
            if (simFallback.length === 0 && (isPriceLocked || isQtyLocked || isDiscountLocked)) {
                const locked: string[] = [];
                if (isPriceLocked) locked.push("harga satuan");
                if (isQtyLocked) locked.push("kuantitas");
                if (isDiscountLocked) locked.push("potongan");
                simUnlockHint = `Tidak ada kombinasi yang ditemukan. Coba buka kunci ${locked.join(", ")} untuk memperluas pencarian.`;
            } else {
                simUnlockHint = null;
            }
        }
    }

    async function handleSimulate() {
        if (workers.length === 0) {
            simError = "Worker tidak tersedia";
            return;
        }

        // Validate inputs
        invalidFields = {};
        const details = validateFormInputDetails({
            refPrice,
            refQuantity,
            refDiscount,
            targetPpn,
            priceMin,
            priceMax,
            discountMin,
            discountMax,
            qtyMin,
            qtyMax,
            isPriceLocked,
            isQtyLocked,
            isDiscountLocked,
        });
        validationErrors = details.map((d) => d.message);
        invalidFields = Object.fromEntries(
            details.flatMap((d) => d.fields.map((f) => [f, true])),
        );
        if (details.length > 0) {
            return;
        }

        simError = null;
        simUnlockHint = null;
        simResults = [];
        simFallback = [];
        simRunning = true;
        simProgress = 0;
        simElapsed = 0;
        currentGenerationId++;
        const genId = currentGenerationId;

        const startTime = performance.now();

        // Resolve effective ranges
        const effPriceMin = isPriceLocked ? (refPrice ?? 0) : (priceMin ?? 0);
        const effPriceMax = isPriceLocked ? (refPrice ?? 0) : (priceMax ?? 1000000);
        const effDiscountMin = isDiscountLocked ? (refDiscount ?? 0) : (discountMin ?? 0);
        const effDiscountMax = isDiscountLocked ? (refDiscount ?? 0) : (discountMax ?? 1000000);
        const effQtyMin = isQtyLocked ? (refQuantity ?? 1) : (qtyMin ?? 1);
        const effQtyMax = isQtyLocked ? (refQuantity ?? 1) : (qtyMax ?? 1000);

        // Auto-compute step sizes to cap combinations at ~5M
        const MAX_COMBINATIONS = 5_000_000;
        const qtyCount = Math.max(1, effQtyMax - effQtyMin + 1);
        const discountRange = effDiscountMax - effDiscountMin;
        const priceRange = effPriceMax - effPriceMin;
        const autoDiscountStep = Math.max(
            1,
            Math.ceil(discountRange / Math.max(1, Math.floor(MAX_COMBINATIONS / qtyCount))),
        );
        const autoPriceStep = Math.max(1, Math.ceil(priceRange / Math.max(1, Math.floor(MAX_COMBINATIONS / qtyCount))));

        const baseConfig: SerializableSimulationConfig = {
            referenceTransaction: {
                unitPrice: refPrice ?? 0,
                quantity: refQuantity ?? 0,
                discount: refDiscount ?? 0,
            },
            targetPpn: targetPpn ?? 0,
            tolerance: tolerance,
            priceMin: effPriceMin,
            priceMax: effPriceMax,
            discountMin: effDiscountMin,
            discountMax: effDiscountMax,
            quantityMin: effQtyMin,
            quantityMax: effQtyMax,
            quantityStep: 1,
            priceStep: autoPriceStep,
            discountStep: autoDiscountStep,
            alpha: 1,
            beta: 0.1,
            topNResults: topN,
        };

        // Create Decimal-based config for estimate
        const decimalConfig = {
            priceMin: new Decimal(baseConfig.priceMin),
            priceMax: new Decimal(baseConfig.priceMax),
            discountMin: new Decimal(baseConfig.discountMin),
            discountMax: new Decimal(baseConfig.discountMax),
            discountStep: new Decimal(baseConfig.discountStep),
            quantityMin: new Decimal(baseConfig.quantityMin),
            quantityMax: new Decimal(baseConfig.quantityMax),
            quantityStep: new Decimal(baseConfig.quantityStep),
        };

        // Caching check
        const cached = await getFromCache(baseConfig);
        if (cached) {
            simResults = cached;
            simElapsed = performance.now() - startTime;
            simRunning = false;
            simProgress = 1;
            return;
        }

        // Compute estimate upfront so ProgressBar shows immediately
        simEstimate = estimateCombinationsSimple(decimalConfig);

        // Parallel worker execution
        activeWorkers = 0;
        progressMap = new Map<number, number>();
        pendingWorkers = 0;
        let workerResults: SerializableSimulationResult[][] = Array(workers.length).fill([]);

        const fullQtyRange = baseConfig.quantityMax - baseConfig.quantityMin;
        const sliceSize = Math.max(1, Math.floor(fullQtyRange / workers.length));

        workers.forEach((worker, i) => {
            const startQty = baseConfig.quantityMin + i * sliceSize;

            // If startQty already exceeds quantityMax, this worker has no work to do
            if (startQty > baseConfig.quantityMax) {
                return;
            }

            const endQty =
                i === workers.length - 1
                    ? baseConfig.quantityMax
                    : Math.min(startQty + sliceSize - 1, baseConfig.quantityMax);

            const workerConfig = {
                ...baseConfig,
                quantityMin: startQty,
                quantityMax: endQty,
            };

            // Increment pending workers count for this worker
            pendingWorkers++;
            // Increment active workers count
            activeWorkers++;

            worker.onerror = (error) => {
                console.error("Worker error:", error);
                simError = "Worker Error: Terjadi kesalahan di background thread.";
                simRunning = false;
                // Decrement pending workers on error
                if (pendingWorkers > 0) pendingWorkers--;
                // Decrement active workers on error
                if (activeWorkers > 0) activeWorkers--;
                // Still try to finalize if all workers have completed
                if (activeWorkers === 0 && pendingWorkers === 0) {
                    finalizeSimulation(workerResults, startTime, baseConfig, genId);
                }
            };

            worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
                const response = event.data;

                // Ignore stale responses from previous generations
                if (response.generationId !== genId) return;

                if (response.type === "progress") {
                    progressMap.set(i, response.progress);
                    // Only update progress if we have at least one progress report
                    if (progressMap.size > 0) {
                        const totalProgress =
                            Array.from(progressMap.values()).reduce((a, b) => a + b, 0) / workers.length;
                        simProgress = totalProgress;
                        simEstimate = response.estimate * workers.length;
                    }
                } else if (response.type === "partial_result") {
                    simResults = [...simResults, ...response.results];
                } else if (response.type === "result") {
                    // Update workerResults for this worker
                    workerResults[i] = response.results;
                    // Decrement pending workers count
                    if (pendingWorkers > 0) pendingWorkers--;
                    // Decrement active workers count
                    if (activeWorkers > 0) activeWorkers--;

                    // Check if all workers have finished
                    if (activeWorkers === 0 && pendingWorkers === 0) {
                        finalizeSimulation(workerResults, startTime, baseConfig, genId);
                    }
                } else if (response.type === "error") {
                    simError = response.message;
                    simRunning = false;
                    // Decrement pending workers on error
                    if (pendingWorkers > 0) pendingWorkers--;
                    // Decrement active workers count
                    if (activeWorkers > 0) activeWorkers--;
                    // Still try to finalize if all workers have completed
                    if (activeWorkers === 0 && pendingWorkers === 0) {
                        finalizeSimulation(workerResults, startTime, baseConfig, genId);
                    }
                }
            };

            worker.postMessage({
                type: "start",
                config: workerConfig,
                generationId: genId,
            });
        });
    }

    function handleCancel() {
        // Increment generation ID to mark this as a new simulation
        currentGenerationId++;
        // Cancel all workers
        workers.forEach((w) => {
            w.postMessage({ type: "cancel" });
        });
        // Update state
        simRunning = false;
        simProgress = 0;
        simFallback = [];
        simUnlockHint = null;
        // Reset progress tracking for next simulation
        if (progressMap) progressMap.clear();
    }

    function handleLoadHistory(entry: CachedSimulation) {
        // Restore form state from cached config
        const cfg = entry.config;
        refPrice = cfg.referenceTransaction.unitPrice;
        refQuantity = cfg.referenceTransaction.quantity;
        refDiscount = cfg.referenceTransaction.discount;
        targetPpn = cfg.targetPpn;
        tolerance = cfg.tolerance;
        priceMin = cfg.priceMin;
        priceMax = cfg.priceMax;
        discountMin = cfg.discountMin;
        discountMax = cfg.discountMax;
        qtyMin = cfg.quantityMin;
        qtyMax = cfg.quantityMax;
        topN = cfg.topNResults;

        // Restore results
        simResults = entry.results;
        simFallback = [];
        simError = null;
        simUnlockHint = null;
        simElapsed = 0;
        simRunning = false;
        simProgress = 0;
        validationErrors = [];
        invalidFields = {};
    }
</script>

<div class="container animate-in">
    <div class="dashboard-grid">
        <!-- SIDEBAR: Inputs -->
        <aside class="sidebar">
            <div class="input-stack">
                <ReferenceForm
                    bind:refPrice
                    bind:refQuantity
                    bind:refDiscount
                    bind:isPriceLocked
                    bind:isQtyLocked
                    bind:isDiscountLocked
                    {invalidFields}
                />

                <TargetForm bind:targetPpn {invalidFields} />

                <ParametersPanel
                    bind:showParameters
                    bind:priceMin
                    bind:priceMax
                    bind:discountMin
                    bind:discountMax
                    bind:qtyMin
                    bind:qtyMax
                    bind:topN
                    bind:tolerance
                    {invalidFields}
                />

                {#if validationErrors.length > 0}
                    <div class="error-panel animate-in" id="validation-errors" role="alert">
                        <h3 class="error-title">Terjadi Kesalahan</h3>
                        <ul class="error-list">
                            {#each validationErrors as err}
                                <li>{err}</li>
                            {/each}
                        </ul>
                    </div>
                {/if}

                <div class="action-row">
                    <button class="btn btn-primary btn-run" on:click={handleSimulate} disabled={simRunning}>
                        {#if simRunning}
                            <div class="spinner"></div>
                            <span>Memproses...</span>
                        {:else}
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2.5"
                                stroke-linecap="round"
                                stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg
                            >
                            <span>Jalankan Simulasi</span>
                        {/if}
                    </button>

                    {#if simRunning}
                        <button class="btn btn-outline btn-cancel" on:click={handleCancel}> Batal </button>
                    {/if}
                </div>

                <HistoryPanel on:load={(e) => handleLoadHistory(e.detail)} />
            </div>
        </aside>

        <!-- MAIN CONTENT: Results -->
        <main class="main-content">
            {#if simRunning}
                <ProgressBar progress={simProgress} estimate={simEstimate} />
            {/if}

            {#if simError}
                <div class="error-panel error-full animate-in" role="alert">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        ><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line
                            x1="12"
                            y1="16"
                            x2="12.01"
                            y2="16"
                        ></line></svg
                    >
                    <p>{simError}</p>
                </div>
            {/if}

            {#if simUnlockHint}
                <div class="error-panel error-full hint-panel animate-in" role="status">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        ><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg
                    >
                    <p>{simUnlockHint}</p>
                </div>
            {/if}

            <ResultsTable results={simResults} fallback={simFallback} {simElapsed} {simRunning} />
        </main>
    </div>
</div>

<style>
    .input-stack {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
    }

    .action-row {
        display: flex;
        gap: var(--space-3);
    }

    .btn-run {
        flex: 1;
        height: 48px;
        font-weight: 700;
        gap: var(--space-2);
        border-radius: var(--radius-card);
    }

    .btn-cancel {
        background: var(--danger-muted);
        color: var(--danger);
        border-color: var(--danger);
    }

    .btn-cancel:hover {
        background: var(--danger);
        color: var(--on-danger);
    }

    .error-panel {
        background: var(--danger-muted);
        border: 1px solid var(--danger);
        padding: var(--space-4);
        border-radius: var(--radius-md);
        color: var(--danger);
    }

    .error-title {
        font-size: var(--text-xs);
        font-weight: 700;
        text-transform: uppercase;
        margin-bottom: var(--space-2);
    }

    .error-list {
        margin: 0;
        padding-left: var(--space-5);
        font-size: var(--text-sm);
    }

    .error-full {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        margin-bottom: var(--space-4);
    }

    .error-full p {
        margin: 0;
        font-weight: 500;
    }

    .hint-panel {
        background: var(--warning-muted);
        border-color: var(--warning);
        color: var(--warning);
    }

    .spinner {
        width: 18px;
        height: 18px;
        border: 3px solid color-mix(in srgb, var(--on-accent) 30%, transparent);
        border-radius: 50%;
        border-top-color: var(--on-accent);
        animation: spin 1s ease-in-out infinite;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }
</style>
