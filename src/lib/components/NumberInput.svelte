<script lang="ts">
  import { createEventDispatcher } from "svelte";

  export let value: number | null = null;
  export let min: number | undefined = undefined;
  export let max: number | undefined = undefined;
  export let placeholder: string = "";
  export let disabled: boolean = false;
  export let locked: boolean = false;
  export let showLock: boolean = false;
  export let invalid: boolean = false;
  export let id: string | undefined = undefined;

  const dispatch = createEventDispatcher();
  let inputElement: HTMLInputElement;
  let isFocused = false;

  // Format number (1000 -> 1.000)
  function format(val: number | null): string {
    if (val === null || val === undefined || isNaN(val)) return "";
    return new Intl.NumberFormat("id-ID").format(val);
  }

  // Parse formatted string (1.000 -> 1000)
  function parse(str: string): number | null {
    if (!str) return null;
    // 1. Remove dots (thousands separator)
    let s = str.replace(/\./g, "");
    // 2. Normalize comma to dot (decimal separator for JS)
    s = s.replace(",", ".");
    // 3. Remove all characters except digits, minus sign, and dot
    const cleanStr = s.replace(/[^-0-9.]/g, "");
    const num = parseFloat(cleanStr);
    return isNaN(num) ? null : num;
  }

  // Handle focus: show raw number
  function handleFocus() {
    isFocused = true;
    if (inputElement) {
      inputElement.value = value?.toString() ?? "";
    }
  }

  // Handle blur: show formatted string
  function handleBlur() {
    isFocused = false;
    if (inputElement) {
      inputElement.value = format(value);
    }
  }

  // Handle input changes
  function handleInput(event: Event) {
    const target = event.target as HTMLInputElement;
    const rawValue = target.value;

    // When type is text (unexpected during focus but possible), parse it
    // When type is number (expected during focus), valueAsNumber might work

    let newValue: number | null = null;

    if (target.type === "number") {
      newValue = target.valueAsNumber;
      if (isNaN(newValue)) newValue = null;
    } else {
      newValue = parse(rawValue);
    }

    value = newValue;
    dispatch("input", event);
  }

  // Initialize display value
  // We need to use action or reactive statement to set initial value because binding happens after mount
  $: if (inputElement && !isFocused) {
    inputElement.type = "text";
    inputElement.value = format(value);
  }

  function toggleLock() {
    locked = !locked;
    dispatch("lock", locked);
  }
</script>

<div class="input-wrapper">
  <input
    bind:this={inputElement}
    type="text"
    inputmode="numeric"
    {id}
    {placeholder}
    {disabled}
    {min}
    {max}
    aria-invalid={invalid || undefined}
    aria-describedby={invalid ? "validation-errors" : undefined}
    class:has-lock={showLock}
    class:is-invalid={invalid}
    on:focus={handleFocus}
    on:blur={handleBlur}
    on:input={handleInput}
  />

  {#if showLock}
    <button
      type="button"
      class="lock-btn"
      class:locked
      on:click={toggleLock}
      title={locked ? "Terkunci — klik untuk membuka" : "Klik untuk mengunci nilai"}
      aria-label={locked ? "Buka kunci nilai" : "Kunci nilai"}
      aria-pressed={locked}
    >
      {#if locked}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          ><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path
            d="M7 11V7a5 5 0 0 1 10 0v4"
          ></path></svg
        >
      {:else}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          ><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path
            d="M7 11V7a5 5 0 0 1 9.9-1"
          ></path></svg
        >
      {/if}
    </button>
  {/if}
</div>

<style>
  .input-wrapper {
    position: relative;
    width: 100%;
  }

  input {
    width: 100%;
    min-height: var(--control-size);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--text);
    font-size: var(--text-base);
    font-variant-numeric: tabular-nums;
    transition:
      border-color var(--transition),
      box-shadow var(--transition),
      background-color var(--transition);
  }

  input.has-lock {
    padding-right: 3rem;
  }

  input.is-invalid {
    border-color: var(--danger);
  }

  input:focus-visible {
    outline: none;
    border-color: var(--primary);
    background: var(--surface);
    box-shadow: 0 0 0 3px var(--focus-ring);
  }

  .lock-btn {
    position: absolute;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 44px;
    height: 44px;
    background: transparent;
    border: none;
    color: var(--text-muted);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-sm);
    transition:
      color var(--transition),
      background-color var(--transition);
  }

  .lock-btn:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  .lock-btn.locked {
    color: var(--primary-dark);
  }
</style>
