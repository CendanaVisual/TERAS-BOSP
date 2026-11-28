export const BOSP_COMPONENTS = [
  "Penerimaan Peserta Didik Baru (PPDB)",
  "Pengembangan Perpustakaan",
  "Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler",
  "Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran",
  "Pelaksanaan Administrasi Kegiatan Sekolah",
  "Pengembangan Profesi Guru dan Tenaga Kependidikan",
  "Pembiayaan Langganan Daya dan Jasa",
  "Pemeliharaan Sarana dan Prasarana Sekolah",
  "Penyediaan Alat Multimedia Pembelajaran",
  "Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian",
  "Penyelenggaraan Kegiatan dalam Mendukung Keterserapan Lulusan",
  "Pembayaran Honor",
] as const;

export type BospComponent = (typeof BOSP_COMPONENTS)[number];

export const BOSP_COMPONENT_SHORT_LABELS: Record<BospComponent, string> = {
  "Penerimaan Peserta Didik Baru (PPDB)": "PPDB",
  "Pengembangan Perpustakaan": "Perpustakaan",
  "Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler": "Pembelajaran & Ekskul",
  "Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran": "Asesmen & Evaluasi",
  "Pelaksanaan Administrasi Kegiatan Sekolah": "Administrasi Sekolah",
  "Pengembangan Profesi Guru dan Tenaga Kependidikan": "Pengembangan PTK",
  "Pembiayaan Langganan Daya dan Jasa": "Daya & Jasa",
  "Pemeliharaan Sarana dan Prasarana Sekolah": "Pemeliharaan Sarpras",
  "Penyediaan Alat Multimedia Pembelajaran": "Alat Multimedia",
  "Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian": "Kompetensi Keahlian",
  "Penyelenggaraan Kegiatan dalam Mendukung Keterserapan Lulusan": "Keterserapan Lulusan",
  "Pembayaran Honor": "Pembayaran Honor",
};

export const BOSP_COMPONENT_COLORS: Record<BospComponent, string> = {
  "Penerimaan Peserta Didik Baru (PPDB)": "#1E3A5F",
  "Pengembangan Perpustakaan": "#B8862D",
  "Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler": "#0D6E52",
  "Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran": "#2B5B84",
  "Pelaksanaan Administrasi Kegiatan Sekolah": "#6D4C2F",
  "Pengembangan Profesi Guru dan Tenaga Kependidikan": "#15803D",
  "Pembiayaan Langganan Daya dan Jasa": "#0369A1",
  "Pemeliharaan Sarana dan Prasarana Sekolah": "#9A6B21",
  "Penyediaan Alat Multimedia Pembelajaran": "#334155",
  "Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian": "#78716C",
  "Penyelenggaraan Kegiatan dalam Mendukung Keterserapan Lulusan": "#57534E",
  "Pembayaran Honor": "#0F766E",
};

export const BUDGET_STAGE_LABELS = {
  TAHAP_1: "Tahap 1 (Januari – Juni)",
  TAHAP_2: "Tahap 2 (Juli – Desember)",
  TAHUNAN: "Tahunan (Rekap 1 Tahun)",
} as const;

export const BUDGET_STAGE_SHORT_LABELS = {
  TAHAP_1: "Tahap 1",
  TAHAP_2: "Tahap 2",
  TAHUNAN: "Tahunan",
} as const;

export const FUND_SOURCE_LABELS = {
  BOSP_REGULER: "BOSP Reguler",
  BOSP_KINERJA: "BOSP Kinerja",
} as const;

export const FEEDBACK_ROLES = [
  "Orang Tua / Wali Murid",
  "Komite Sekolah",
  "Masyarakat Umum",
  "Guru / Tenaga Kependidikan",
] as const;

export function formatRupiah(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatRupiahCompact(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!Number.isFinite(num)) return "Rp 0";
  if (Math.abs(num) >= 1_000_000_000) {
    return `Rp ${(num / 1_000_000_000).toFixed(2).replace(".", ",")} M`;
  }
  if (Math.abs(num) >= 1_000_000) {
    return `Rp ${(num / 1_000_000).toFixed(1).replace(".", ",")} Jt`;
  }
  return formatRupiah(num);
}

export function formatPercentage(realized: number, planned: number): number {
  if (!Number.isFinite(planned) || planned <= 0) {
    return realized > 0 ? 100 : 0;
  }
  return Math.round((realized / planned) * 1000) / 10;
}

export const MONTH_NAMES_ID = [
  "",
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export function getMonthNameId(month: number | null | undefined): string {
  if (!month || month < 1 || month > 12) return "-";
  return MONTH_NAMES_ID[month] ?? "-";
}

/**
 * Normalizes arbitrary category text or BKU transaction description into one of the 12 official BOSP components.
 */
export function normalizeBospComponent(input: string): BospComponent {
  const text = input.toLowerCase().trim();
  const exact = BOSP_COMPONENTS.find((c) => c.toLowerCase() === text);
  if (exact) return exact;

  // 1. PPDB
  if (text.includes("ppdb") || text.includes("penerimaan peserta didik") || text.includes("spmb") || text.includes("mpls")) {
    return "Penerimaan Peserta Didik Baru (PPDB)";
  }

  // 2. Pengembangan Perpustakaan (books, magazines, literacy programs)
  if (
    text.includes("perpustakaan") ||
    text.includes("pojok baca") ||
    text.includes("majalah") ||
    text.includes("nyalanesia") ||
    (text.includes("buku") && !text.includes("buku agenda") && !text.includes("buku kas"))
  ) {
    return "Pengembangan Perpustakaan";
  }

  // 4. Asesmen & Evaluasi (check before pembelajaran because "konsumsi TKA" / "soal SAS/US/STS")
  if (
    text.includes("asesmen") ||
    text.includes("evaluasi") ||
    text.includes("ujian") ||
    text.includes("ulangan") ||
    text.includes("sumatif") ||
    text.includes("sumastif") ||
    text.includes("soal sas") ||
    text.includes("soal us") ||
    text.includes("anbk") ||
    text.includes("konsumsi tka") ||
    /\btka\b/.test(text)
  ) {
    return "Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran";
  }

  // 6. Pengembangan Profesi PTK
  if (
    text.includes("profesi") ||
    text.includes("workshop") ||
    text.includes("pelatihan") ||
    text.includes("seminar") ||
    text.includes("diklat") ||
    text.includes("kkg") ||
    text.includes("mgmp") ||
    text.includes("narasumber") ||
    text.includes("kombel")
  ) {
    return "Pengembangan Profesi Guru dan Tenaga Kependidikan";
  }

  // 7. Langganan Daya & Jasa (listrik, internet, telekomunikasi, modem, sampah)
  if (
    text.includes("daya dan jasa") ||
    text.includes("listrik") ||
    text.includes("internet") ||
    text.includes("biznet") ||
    text.includes("modem") ||
    text.includes("telekomunikasi") ||
    text.includes("pdam") ||
    text.includes("angkut sampah") ||
    text.includes("telepon")
  ) {
    return "Pembiayaan Langganan Daya dan Jasa";
  }

  // 9. Penyediaan Alat Multimedia Pembelajaran (check before sarpras & administrasi!)
  if (
    text.includes("multimedia") ||
    text.includes("laptop") ||
    text.includes("komputer") ||
    text.includes("chromebook") ||
    text.includes("proyektor") ||
    text.includes("printer") ||
    text.includes("speaker") ||
    text.includes("mixer amplifier") ||
    text.includes("standing break") ||
    text.includes("pointer laser") ||
    (text.includes("kamera cctv") && !text.includes("pemeliharaan") && !text.includes("jasa tukang"))
  ) {
    return "Penyediaan Alat Multimedia Pembelajaran";
  }

  // 3. Pembelajaran & Ekstrakurikuler (ekskul, instruktur, lomba, PORJAR, PSR, atlet, rindik, matras, spanduk lomba/outing)
  if (
    text.includes("pembelajaran") ||
    text.includes("ekstrakurikuler") ||
    text.includes("ekstra ") ||
    text.includes("ekskul") ||
    text.includes("instruktur") ||
    text.includes("pelatih") ||
    text.includes("porjar") ||
    text.includes("psr") ||
    text.includes("sispres") ||
    text.includes("lomba") ||
    text.includes("turnamen") ||
    text.includes("tournamen") ||
    text.includes("footsal") ||
    text.includes("futsal") ||
    text.includes("atlet") ||
    text.includes("pendaftaran rys") ||
    text.includes("sewa pakaian") ||
    text.includes("matras") ||
    text.includes("pelampung renang") ||
    text.includes("rindik") ||
    text.includes("outing")
  ) {
    return "Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler";
  }

  // 8. Pemeliharaan Sarana & Prasarana (gedung, tukang, service, kipas, AC, meja, kursi, teralis, lampu, tanaman, gembok, papan nama)
  if (
    text.includes("sarana") ||
    text.includes("prasarana") ||
    text.includes("sarpras") ||
    text.includes("pemeliharaan") ||
    text.includes("perbaikan") ||
    text.includes("rehab") ||
    text.includes("service") ||
    text.includes("tukang") ||
    text.includes("jasa pasang") ||
    text.includes("teralis") ||
    text.includes("saluran listrik") ||
    text.includes("lampu") ||
    text.includes("fitting") ||
    text.includes("kipas angin") ||
    text.includes("ac polytron") ||
    /\bac\b/.test(text) ||
    text.includes("meja kayu") ||
    text.includes("kursi kayu") ||
    text.includes("tanaman") ||
    text.includes("gembok") ||
    text.includes("grendel") ||
    text.includes("tiang galvanized") ||
    text.includes("pelampung, palu") ||
    text.includes("papan nama gedung")
  ) {
    return "Pemeliharaan Sarana dan Prasarana Sekolah";
  }

  // 10 & 11 SMK/SLB
  if (text.includes("kompetensi keahlian") || text.includes("kejuruan") || text.includes("pkl")) {
    return "Penyelenggaraan Kegiatan Peningkatan Kompetensi Keahlian";
  }
  if (text.includes("keterserapan") || text.includes("lulusan") || text.includes("bursa kerja") || text.includes("tracer")) {
    return "Penyelenggaraan Kegiatan dalam Mendukung Keterserapan Lulusan";
  }

  // 12. Pembayaran Honor (guru non-ASN / tendik bulanan)
  if (text.includes("honor") || text.includes("upah") || text.includes("gaji")) {
    return "Pembayaran Honor";
  }

  // 5. Administrasi Kegiatan Sekolah (ATK, materai, kebersihan, UKS/P3K, biaya admin bank, spanduk, ijazah, piagam, tinta, baterai, bendera)
  if (
    text.includes("administrasi") ||
    text.includes("atk") ||
    text.includes("materai") ||
    text.includes("kebersihan") ||
    text.includes("uks") ||
    text.includes("p3k") ||
    text.includes("pompa galon") ||
    text.includes("spanduk") ||
    text.includes("umbul") ||
    text.includes("bendera") ||
    text.includes("ijazah") ||
    text.includes("piagam") ||
    text.includes("bingkai") ||
    text.includes("tinta printer") ||
    text.includes("baterai") ||
    text.includes("sarung tangan") ||
    text.includes("papan profil") ||
    text.includes("papan visi") ||
    text.includes("papan 7") ||
    text.includes("ingke") ||
    text.includes("habis pakai")
  ) {
    return "Pelaksanaan Administrasi Kegiatan Sekolah";
  }

  return "Pelaksanaan Administrasi Kegiatan Sekolah";
}
