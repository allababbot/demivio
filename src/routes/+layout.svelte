<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/stores';
  import "../app.css";
  import TopBar from "$lib/components/TopBar.svelte";

  let showHelp = false;
  let activeHelpTab: "kalkulator" | "rekonsiliasi" | "mutasi-bank" | "ekstraktor" = "kalkulator";
  let closeBtn: HTMLButtonElement | undefined;
  let modalEl: HTMLDivElement | undefined;
  let lastFocused: HTMLElement | null = null;

  function handleHelpClick() {
    lastFocused = document.activeElement as HTMLElement | null;
    showHelp = true;
    tick().then(() => closeBtn?.focus());
  }

  function closeHelp() {
    showHelp = false;
    lastFocused?.focus();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (showHelp && e.key === "Escape") {
      closeHelp();
    }
  }

  // Keep Tab cycling inside the modal while it is open (aria-modal contract).
  function trapTab(e: KeyboardEvent) {
    if (e.key !== "Tab" || !modalEl) return;
    const focusables = modalEl.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<TopBar onHelpClick={handleHelpClick} home={$page.url.pathname === '/'} />

<!-- Modal for Help -->
{#if showHelp}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-labelledby="help-title"
    tabindex="-1"
    on:click={closeHelp}
    on:keydown={trapTab}
  >
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="modal" bind:this={modalEl} on:click|stopPropagation>
      <div class="modal-header">
        <h2 id="help-title">Cara Menggunakan Demivio</h2>
        <button bind:this={closeBtn} class="close-btn" aria-label="Tutup" on:click={closeHelp}>×</button>
      </div>
      <div class="modal-content">
        <div class="help-tabs">
          <button
            class="help-tab"
            aria-pressed={activeHelpTab === "kalkulator"}
            class:active={activeHelpTab === "kalkulator"}
            on:click={() => (activeHelpTab = "kalkulator")}
          >
            Kalkulator PPN
          </button>
          <button
            class="help-tab"
            aria-pressed={activeHelpTab === "rekonsiliasi"}
            class:active={activeHelpTab === "rekonsiliasi"}
            on:click={() => (activeHelpTab = "rekonsiliasi")}
          >
            Rekonsiliasi
          </button>
          <button
            class="help-tab"
            aria-pressed={activeHelpTab === "mutasi-bank"}
            class:active={activeHelpTab === "mutasi-bank"}
            on:click={() => (activeHelpTab = "mutasi-bank")}
          >
            Mutasi Bank
          </button>
          <button
            class="help-tab"
            aria-pressed={activeHelpTab === "ekstraktor"}
            class:active={activeHelpTab === "ekstraktor"}
            on:click={() => (activeHelpTab = "ekstraktor")}
          >
            Ekstraktor
          </button>
        </div>

        {#if activeHelpTab === "kalkulator"}
          <div class="help-tab-content">
            <p>
              <strong>Demivio (Kalkulator)</strong> adalah simulasi PPN (Pajak Pertambahan
              Nilai) yang membantu Anda menemukan kombinasi Harga Satuan, Kuantitas,
              dan Potongan/Diskon yang pas untuk mencapai target PPN yang Anda inginkan.
            </p>

            <h3>Langkah-langkah:</h3>
            <ol>
              <li>
                <strong>Isi Transaksi Acuan:</strong> Masukkan perkiraan harga satuan,
                kuantitas, dan potongan atau diskon. Anda dapat mengunci nilai tertentu
                agar hasil simulasi hanya berdasarkan nilai tersebut.
              </li>
              <li>
                <strong>Target PPN:</strong> Masukkan nilai PPN yang Anda inginkan.
              </li>
              <li>
                <strong>Parameter Simulasi:</strong> Sesuaikan rentang toleransi
                dan batas pencarian (min/max) untuk Harga, Jumlah, dan Diskon jika
                diperlukan.
              </li>
              <li>
                <strong>Jalankan:</strong> Klik tombol "Jalankan". Sistem akan mencari
                kombinasi terbaik yang mendekati atau sama dengan target PPN Anda.
              </li>
              <li>
                <strong>Hasil:</strong> Lihat tabel hasil. Kombinasi dengan kualitas
                terbaik adalah yang paling akurat.
              </li>
            </ol>

            <p
              style="margin-top: 1rem; font-size: 0.9em; color: var(--text-muted);"
            >
              <em
                >Tip: Semakin kecil rentang parameter pencarian, proses simulasi
                akan semakin cepat.</em
              >
            </p>
          </div>
        {:else if activeHelpTab === "rekonsiliasi"}
          <div class="help-tab-content">
            <p>
              <strong>Rekonsiliasi</strong> membantu Anda membandingkan dan
              mencocokkan data penjualan antara sumber <strong>Coretax</strong>
              dan <strong>Aplikasi Penjualan</strong> internal Anda secara otomatis.
            </p>

            <h3>Langkah-langkah:</h3>
            <ol>
              <li>
                <strong>Persiapkan Data:</strong> Unduh format template CSV dengan
                mengklik tombol ikon unduh (↓) di sudut kanan masing-masing kotak
                upload.
              </li>
              <li>
                <strong>Upload Coretax:</strong> Masukkan file CSV dari sumber
                Coretax. Sistem akan mengekstrak informasi Nilai DPP, PPN, dan
                yang terpenting: <strong>Referensi</strong>.
              </li>
              <li>
                <strong>Upload Aplikasi Penjualan:</strong> Masukkan file CSV
                dari sumber aplikasi internal. Sistem akan mengekstrak Nilai
                DPP, PPN, dan <strong>Referensi</strong>.
              </li>
              <li>
                <strong>Rekonsiliasi Otomatis:</strong> Setelah kedua file diunggah,
                tabel hasil akan langsung menampilkan perbandingan kedua sumber berdasarkan
                Referensi yang sama.
              </li>
              <li>
                <strong>Analisis & Filter:</strong> Gunakan kolom filter di bagian
                atas tabel untuk mencari nilai yang "Ada Selisih", "Hanya Coretax",
                atau yang cocok.
              </li>
              <li>
                <strong>Lihat Detail:</strong> Klik pada baris mana saja di tabel
                untuk memunculkan rincian sumber aslinya beserta nomor faktur dari
                Coretax dan Aplikasi.
              </li>
            </ol>

            <p
              style="margin-top: 1rem; font-size: 0.9em; color: var(--text-muted);"
            >
              <em
                >Tip: Anda bisa men-sortir kolom apa saja (seperti Selisih DPP)
                untuk mencari ketidaksesuaian tertinggi dengan cepat.</em
              >
            </p>
          </div>
        {:else if activeHelpTab === "mutasi-bank"}
          <div class="help-tab-content">
            <p>
              <strong>Mutasi Bank</strong> mengubah raw data mutasi BCA, BNI, dan BRI
              menjadi Excel dengan kolom standar: keterangan, tanggal, debit, kredit,
              saldo, dan status validasi.
            </p>

            <h3>Langkah-langkah:</h3>
            <ol>
              <li>
                <strong>Upload File:</strong> Drag & drop atau pilih satu atau lebih file
                mutasi bank dalam format CSV, XLS, atau TXT.
              </li>
              <li>
                <strong>Periksa Deteksi Bank:</strong> Sistem otomatis mengenali BCA, BNI,
                atau BRI dan menampilkan preview tabel standar.
              </li>
              <li>
                <strong>Isi Saldo Awal BNI:</strong> Untuk file BNI, masukkan saldo awal
                karena file sumber tidak memuat kolom saldo berjalan.
              </li>
              <li>
                <strong>Export Excel:</strong> Klik "Excel File Ini" untuk satu file atau
                "Export Semua Excel" untuk workbook gabungan.
              </li>
            </ol>
          </div>
        {:else if activeHelpTab === "ekstraktor"}
          <div class="help-tab-content">
            <p>
              <strong>Ekstraktor</strong> mengekstrak data terstruktur dari file PDF dokumen pajak.
              Pilih format dokumen terlebih dahulu — <strong>BPPU</strong> untuk Bukti Pemotongan/Pemungutan
              Unifikasi, atau <strong>Faktur Pajak</strong> untuk e-Faktur DJP.
            </p>

            <h3>Langkah-langkah:</h3>
            <ol>
              <li>
                <strong>Pilih Format Dokumen:</strong> Gunakan dropdown untuk memilih antara
                BPPU atau Faktur Pajak. Area upload baru aktif setelah format dipilih.
              </li>
              <li>
                <strong>Pilih File PDF:</strong> Drag & drop atau klik untuk memilih satu
                atau lebih file PDF.
              </li>
              <li>
                <strong>Ekstrak:</strong> Klik tombol "Ekstrak". Sistem akan membaca setiap
                PDF dan mengekstrak data sesuai format yang dipilih.
              </li>
              <li>
                <strong>Periksa Hasil:</strong> Hasil ditampilkan per tab untuk setiap file.
                Data BPPU menampilkan identitas penerima, pemotong, dan objek pajak.
                Data Faktur menampilkan penjual, pembeli, dan daftar barang/jasa.
              </li>
              <li>
                <strong>Export Excel:</strong> Klik tombol "Excel" untuk mengunduh hasil per
                file, atau "Export Semua Excel" untuk menggabungkan semua file ke satu spreadsheet.
              </li>
            </ol>

            <p style="margin-top: 1rem; font-size: 0.9em; color: var(--text-muted);">
              <em>Tip: Setelah melihat hasil, klik "Upload Lagi" untuk memproses file baru —
              format yang dipilih akan tetap diingat.</em>
            </p>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<slot />

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgb(19 20 22 / 0.48);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
    padding: var(--space-4);
  }

  .modal {
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    width: 100%;
    max-width: 700px;
    max-height: 85vh;
    overflow: hidden;
    box-shadow: var(--shadow-lg);
    display: flex;
    flex-direction: column;
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: var(--space-3) var(--space-4) var(--space-3) var(--space-6);
    background: var(--surface-alt);
    border-bottom: 1px solid var(--border-strong);
  }

  .modal-header h2 {
    margin: 0;
    font-size: var(--text-base);
    font-weight: 700;
  }

  .close-btn {
    background: none;
    border: none;
    font-size: 1.25rem;
    cursor: pointer;
    color: var(--text-muted);
    transition:
      color var(--transition),
      background-color var(--transition);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: var(--radius-sm);
    flex-shrink: 0;
  }

  .close-btn:hover {
    color: var(--danger);
    background: var(--bg-hover);
  }

  .modal-content {
    padding: 0 var(--space-6) var(--space-6);
    color: var(--text);
    line-height: 1.6;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    min-height: 0;
  }

  .help-tabs {
    display: flex;
    gap: var(--space-2);
    margin-bottom: var(--space-6);
    border-bottom: 1px solid var(--border);
    padding-top: var(--space-2);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .help-tabs::-webkit-scrollbar {
    display: none;
  }

  .help-tab {
    background: transparent;
    border: none;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-muted);
    min-height: var(--control-size);
    padding: var(--space-2) var(--space-3);
    cursor: pointer;
    border-bottom: 2px solid transparent;
    transition:
      color var(--transition),
      border-color var(--transition);
    margin-bottom: -1px;
    white-space: nowrap;
  }

  .help-tab:hover {
    color: var(--text);
  }

  .help-tab.active {
    color: var(--primary-dark);
    border-bottom-color: var(--primary);
  }

  .help-tab-content {
    animation: fadeIn 0.2s ease-out;
  }
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(5px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .help-tab-content p {
    margin-top: 0;
    margin-bottom: 1rem;
  }

  .help-tab-content h3 {
    font-family: var(--font-body);
    margin-top: 1.5rem;
    margin-bottom: 0.75rem;
    color: var(--primary);
    font-size: 1.1rem;
  }

  .help-tab-content ol {
    padding-left: 1.5rem;
    margin: 0;
  }

  .help-tab-content li {
    margin-bottom: 0.5rem;
  }
</style>
