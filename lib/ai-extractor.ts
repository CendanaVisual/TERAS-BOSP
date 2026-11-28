import { GoogleGenAI, Type, type Schema } from "@google/genai";
import OpenAI from "openai";
import { z } from "zod";
import {
  BOSP_COMPONENTS,
  normalizeBospComponent,
  type BospComponent,
} from "./bosp-constants";
import {
  parseBkuBosK3Spreadsheet,
  type BkuMonthlySummary,
  type BkuSchoolMetadata,
} from "./bku-bos-k3-parser";
import type { ParsedDocumentContent } from "./file-parser";

export const extractedExpenseSchema = z.object({
  componentCategory: z.string(),
  accountCode: z.string(),
  description: z.string(),
  transactionDate: z.string().nullable().optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
  fundSource: z.enum(["BOSP_REGULER", "BOSP_KINERJA"]),
  plannedAmount: z.number().nonnegative(),
  realizedAmount: z.number().nonnegative(),
});

export const extractedPeriodSchema = z.object({
  fiscalYear: z.number().int().min(2015).max(2040),
  stage: z.enum(["TAHAP_1", "TAHAP_2", "TAHUNAN"]),
  openingBalance: z.number().nonnegative(),
  regularReceived: z.number().nonnegative(),
  performanceReceived: z.number().nonnegative(),
  totalReceived: z.number().nonnegative(),
  totalSpent: z.number().nonnegative(),
  endingBalance: z.number(),
  notes: z.string(),
  expenses: z.array(extractedExpenseSchema),
});

export type ExtractedBospData = z.infer<typeof extractedPeriodSchema> & {
  extractionMode:
    | "ai-gemini"
    | "ai-openai"
    | "ai-gemini-bku"
    | "ai-openai-bku"
    | "bku-bos-k3"
    | "heuristic-fallback";
  formatDetected?: "BKU_BOS_K3" | "ARKAS_GENERIC";
  monthlySummaries?: BkuMonthlySummary[];
  schoolMetadata?: BkuSchoolMetadata;
  warning?: string;
};

const SYSTEM_PROMPT = `Anda adalah Akuntan Publik & Auditor Dana BOSP (Bantuan Operasional Satuan Pendidikan) Kementerian Pendidikan Indonesia yang ahli membaca seluruh format laporan Excel/PDF ARKAS dan BOSP Salur (BKU Format BOS-K3, RKAS, K7/K7a/K7b, SPTJM, maupun Rekap Realisasi Penggunaan Dana BOSP).

Tugas Anda:
1. Baca seluruh sheet/halaman dokumen laporan keuangan sekolah (Excel/PDF) yang diberikan secara teliti.
2. Identifikasi metadata periode:
   - fiscalYear (integer, misal 2025 atau 2026)
   - stage ("TAHAP_1" untuk Jan-Jun / Tahap 1, "TAHAP_2" untuk Jul-Des / Tahap 2, atau "TAHUNAN" untuk laporan 1 tahun / lintas tahap)
   - openingBalance (Saldo Awal / Sisa Tahun Lalu / Saldo Bank bulan pertama)
   - regularReceived (Penerimaan Dana BOSP Reguler)
   - performanceReceived (Penerimaan Dana BOSP Kinerja, isi 0 jika tidak ada)
   - totalReceived (Total Dana BOSP Diterima = regularReceived + performanceReceived)
   - totalSpent (Total Realisasi Belanja)
   - endingBalance (Sisa Saldo Akhir = openingBalance + totalReceived - totalSpent)
   - notes (ringkasan singkat 1 kalimat mengenai dokumen sumber)
3. Ekstrak setiap baris rincian kegiatan/belanja yang sah ke dalam array "expenses".
   - Abaikan baris carryover Saldo Bank/Kas Tunai, transaksi contra JAGIR (Auto Debet / Biaya Admin IBB Rekening Giro), mutasi internal kas, dan baris subtotal/jumlah total.
   - Jika tidak ada kolom Anggaran/RKAS (seperti pada BKU), isi plannedAmount sama dengan realizedAmount.
4. Petakan setiap item belanja ke SALAH SATU dari 12 Komponen Standar BOSP berikut secara persis:
${BOSP_COMPONENTS.map((c, idx) => `   ${idx + 1}. "${c}"`).join("\n")}
5. Gunakan fundSource "BOSP_KINERJA" jika uraian/sumber/sheet menyebut BOSP Kinerja / Sekolah Penggerak / Prestasi, dan "BOSP_REGULER" untuk selainnya.
6. Pastikan seluruh nilai uang berupa angka numerik murni dalam Rupiah (tanpa "Rp", tanpa pemisah ribuan, tidak negatif).`;

const BKU_CLASSIFIER_SYSTEM_PROMPT = `Anda adalah Auditor BOSP Kemendikdasmen RI. Klasifikasikan setiap uraian transaksi belanja dari Buku Kas Umum (BKU) BOS-K3 sekolah ke SALAH SATU dari 12 Komponen Standar Penggunaan Dana BOSP berikut secara persis:
${BOSP_COMPONENTS.map((c, idx) => `${idx + 1}. "${c}"`).join("\n")}

Panduan pemetaan baku:
- Rekening listrik, internet, E-BIZNET, modem, telekomunikasi, air, jasa angkut sampah -> "Pembiayaan Langganan Daya dan Jasa"
- Pembelian buku pelajaran/cerita/PPMB/Deep Learning, majalah, program literasi Nyalanesia, ATK perpustakaan -> "Pengembangan Perpustakaan"
- Jasa instruktur/pelatih ekstrakurikuler, konsumsi siswa lomba/PORJAR/PSR/Sispres/Turnamen, BPJS atlet, sewa pakaian tari, alat olahraga/seni/rindik, hadiah lomba -> "Pelaksanaan Kegiatan Pembelajaran dan Ekstrakurikuler"
- Fotocopy soal SAS/US/STS/Sumatif, konsumsi TKA/asesmen/ujian -> "Pelaksanaan Kegiatan Asesmen dan Evaluasi Pembelajaran"
- ATK sekolah, materai, biaya administrasi bank, alat kebersihan, UKS/P3K, pompa galon, spanduk/umbul-umbul/bendera, map ijazah/piagam/bingkai, papan profil/visi misi, tinta printer, baterai -> "Pelaksanaan Administrasi Kegiatan Sekolah"
- Workshop guru, seminar, KKG, pelatihan, honor narasumber -> "Pengembangan Profesi Guru dan Tenaga Kependidikan"
- Pemeliharaan gedung/WC/ruang, upah tukang, service kipas/AC/vacuum/CCTV, lampu & fitting, teralis jendela, meja/kursi, tanaman taman, gembok/grendel, papan nama gedung -> "Pemeliharaan Sarana dan Prasarana Sekolah"
- Pengadaan laptop, printer, speaker, mixer amplifier, standing break, kamera CCTV baru, pointer laser, proyektor -> "Penyediaan Alat Multimedia Pembelajaran"
- Honorarium bulanan guru/tendik non-ASN -> "Pembayaran Honor"
- PPDB / SPMB / MPLS -> "Penerimaan Peserta Didik Baru (PPDB)"`;

const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    fiscalYear: { type: Type.INTEGER },
    stage: {
      type: Type.STRING,
      enum: ["TAHAP_1", "TAHAP_2", "TAHUNAN"],
    },
    openingBalance: { type: Type.NUMBER },
    regularReceived: { type: Type.NUMBER },
    performanceReceived: { type: Type.NUMBER },
    totalReceived: { type: Type.NUMBER },
    totalSpent: { type: Type.NUMBER },
    endingBalance: { type: Type.NUMBER },
    notes: { type: Type.STRING },
    expenses: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          componentCategory: {
            type: Type.STRING,
            enum: [...BOSP_COMPONENTS],
          },
          accountCode: { type: Type.STRING },
          description: { type: Type.STRING },
          transactionDate: { type: Type.STRING },
          month: { type: Type.INTEGER },
          fundSource: {
            type: Type.STRING,
            enum: ["BOSP_REGULER", "BOSP_KINERJA"],
          },
          plannedAmount: { type: Type.NUMBER },
          realizedAmount: { type: Type.NUMBER },
        },
        required: [
          "componentCategory",
          "accountCode",
          "description",
          "fundSource",
          "plannedAmount",
          "realizedAmount",
        ],
      },
    },
  },
  required: [
    "fiscalYear",
    "stage",
    "openingBalance",
    "regularReceived",
    "performanceReceived",
    "totalReceived",
    "totalSpent",
    "endingBalance",
    "notes",
    "expenses",
  ],
};

const BKU_CLASSIFIER_GEMINI_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    classifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          componentCategory: {
            type: Type.STRING,
            enum: [...BOSP_COMPONENTS],
          },
        },
        required: ["index", "componentCategory"],
      },
    },
  },
  required: ["classifications"],
};

const OPENAI_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    fiscalYear: { type: "integer" },
    stage: { type: "string", enum: ["TAHAP_1", "TAHAP_2", "TAHUNAN"] },
    openingBalance: { type: "number" },
    regularReceived: { type: "number" },
    performanceReceived: { type: "number" },
    totalReceived: { type: "number" },
    totalSpent: { type: "number" },
    endingBalance: { type: "number" },
    notes: { type: "string" },
    expenses: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          componentCategory: {
            type: "string",
            enum: [...BOSP_COMPONENTS],
          },
          accountCode: { type: "string" },
          description: { type: "string" },
          fundSource: {
            type: "string",
            enum: ["BOSP_REGULER", "BOSP_KINERJA"],
          },
          plannedAmount: { type: "number" },
          realizedAmount: { type: "number" },
        },
        required: [
          "componentCategory",
          "accountCode",
          "description",
          "fundSource",
          "plannedAmount",
          "realizedAmount",
        ],
      },
    },
  },
  required: [
    "fiscalYear",
    "stage",
    "openingBalance",
    "regularReceived",
    "performanceReceived",
    "totalReceived",
    "totalSpent",
    "endingBalance",
    "notes",
    "expenses",
  ],
};

function parseIndoNumber(raw: string): number {
  const cleaned = raw.replace(/rp\.?/gi, "").replace(/\s+/g, "").trim();
  if (!cleaned) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", ".")) || 0;
  }
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, "")) || 0;
  }
  const numeric = Number(cleaned.replace(/[^\d.-]/g, ""));
  return Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
}

function finalizeExtractedPayload(
  raw: z.infer<typeof extractedPeriodSchema>,
  mode: ExtractedBospData["extractionMode"],
  extras?: {
    warning?: string;
    formatDetected?: "BKU_BOS_K3" | "ARKAS_GENERIC";
    monthlySummaries?: BkuMonthlySummary[];
    schoolMetadata?: BkuSchoolMetadata;
  }
): ExtractedBospData {
  const normalizedExpenses = raw.expenses
    .filter(
      (e) =>
        e.description.trim().length > 0 &&
        (e.plannedAmount > 0 || e.realizedAmount > 0)
    )
    .map((e) => {
      const realizedAmount = Math.max(0, Math.round(e.realizedAmount));
      const rawPlanned = Math.max(0, Math.round(e.plannedAmount));
      const plannedAmount = rawPlanned > 0 ? rawPlanned : realizedAmount;
      return {
        componentCategory: normalizeBospComponent(
          e.componentCategory || e.description
        ),
        accountCode: e.accountCode.trim() || "5.1.02.01.01.0024",
        description: e.description.trim(),
        transactionDate: e.transactionDate?.trim() || null,
        month: e.month && e.month >= 1 && e.month <= 12 ? e.month : null,
        fundSource: e.fundSource,
        plannedAmount,
        realizedAmount,
      };
    });

  const summedSpent = normalizedExpenses.reduce(
    (sum, item) => sum + item.realizedAmount,
    0
  );
  const totalSpent = summedSpent > 0 ? summedSpent : Math.round(raw.totalSpent);
  const regularReceived = Math.round(raw.regularReceived);
  const performanceReceived = Math.round(raw.performanceReceived);
  const totalReceived =
    raw.totalReceived > 0
      ? Math.round(raw.totalReceived)
      : regularReceived + performanceReceived;
  const openingBalance = Math.round(raw.openingBalance);
  const endingBalance = openingBalance + totalReceived - totalSpent;

  return {
    fiscalYear: raw.fiscalYear,
    stage: raw.stage,
    openingBalance,
    regularReceived:
      regularReceived > 0
        ? regularReceived
        : Math.max(0, totalReceived - performanceReceived),
    performanceReceived,
    totalReceived,
    totalSpent,
    endingBalance,
    notes: raw.notes,
    expenses: normalizedExpenses,
    extractionMode: mode,
    formatDetected: extras?.formatDetected ?? "ARKAS_GENERIC",
    monthlySummaries: extras?.monthlySummaries,
    schoolMetadata: extras?.schoolMetadata,
    warning: extras?.warning,
  };
}

function resolveProvider(): {
  provider: "gemini" | "openai" | "none";
  apiKey: string;
} {
  const configuredProvider = (process.env.AI_PROVIDER || "auto").toLowerCase();
  const primaryKey = (process.env.AI_API_KEY || "").trim();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();

  if (configuredProvider === "gemini" && (primaryKey || geminiKey)) {
    return { provider: "gemini", apiKey: primaryKey || geminiKey };
  }
  if (configuredProvider === "openai" && (primaryKey || openaiKey)) {
    return { provider: "openai", apiKey: primaryKey || openaiKey };
  }

  if (primaryKey) {
    if (primaryKey.startsWith("sk-")) {
      return { provider: "openai", apiKey: primaryKey };
    }
    return { provider: "gemini", apiKey: primaryKey };
  }
  if (geminiKey) return { provider: "gemini", apiKey: geminiKey };
  if (openaiKey) return { provider: "openai", apiKey: openaiKey };

  return { provider: "none", apiKey: "" };
}

function getGeminiCandidateModels(): string[] {
  const configuredModel = process.env.AI_MODEL?.trim();
  return [
    ...(configuredModel ? [configuredModel] : []),
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
  ].filter((m, idx, arr) => arr.indexOf(m) === idx);
}

function formatFriendlyAiError(aiError: unknown): string {
  const raw = aiError instanceof Error ? aiError.message : String(aiError);
  if (
    raw.includes("SERVICE_DISABLED") ||
    raw.includes("aiplatform.googleapis.com")
  ) {
    return "API Vertex AI belum diaktifkan pada project Google Cloud kunci AQ. Anda. Gunakan kunci gratis Google AI Studio dari aistudio.google.com/apikey, atau aktifkan Vertex AI API di Google Cloud Console.";
  }
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("API key not valid") ||
    raw.includes("401")
  ) {
    return "AI_API_KEY tidak valid atau kedaluwarsa. Periksa kembali API key pada Vercel Environment Variables.";
  }
  if (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("quota")
  ) {
    return "Kuota AI_API_KEY sementara penuh (rate limit).";
  }
  return "Layanan AI eksternal sedang tidak dapat dijangkau.";
}

/**
 * Classifies unique BKU descriptions into the 12 BOSP components via a fast, compact AI batch call,
 * preserving 100% deterministic Rupiah accuracy from the BOS-K3 parser.
 */
async function classifyUniqueDescriptionsWithAI(
  descriptions: string[],
  provider: "gemini" | "openai",
  apiKey: string
): Promise<Map<string, BospComponent>> {
  const map = new Map<string, BospComponent>();
  if (descriptions.length === 0) return map;

  const CHUNK_SIZE = 100;
  const chunks: string[][] = [];
  for (let start = 0; start < descriptions.length; start += CHUNK_SIZE) {
    chunks.push(descriptions.slice(start, start + CHUNK_SIZE));
  }

  const classifyChunk = async (chunk: string[]) => {
    const listText = chunk
      .map((desc, idx) => `${idx}: ${desc.slice(0, 160)}`)
      .join("\n");

    const prompt = `Klasifikasikan ${chunk.length} uraian belanja BKU BOSP berikut ke 12 Komponen Standar BOSP:\n${listText}`;

    if (provider === "gemini") {
      const candidateModels = getGeminiCandidateModels();
      const clientConfigs: Array<{ apiKey: string; enterprise?: boolean }> = [
        { apiKey },
        ...(apiKey.startsWith("AQ.") ? [{ enterprise: true, apiKey }] : []),
      ];

      let chunkDone = false;
      let lastErr: unknown = null;

      for (const clientConfig of clientConfigs) {
        if (chunkDone) break;
        const ai = new GoogleGenAI(clientConfig);
        for (const model of candidateModels) {
          try {
            const response = await ai.models.generateContent({
              model,
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              config: {
                systemInstruction: BKU_CLASSIFIER_SYSTEM_PROMPT,
                temperature: 0.0,
                responseMimeType: "application/json",
                responseSchema: BKU_CLASSIFIER_GEMINI_SCHEMA,
              },
            });

            const jsonText = response.text;
            if (!jsonText) continue;
            const parsed = JSON.parse(jsonText) as {
              classifications?: Array<{
                index: number;
                componentCategory: string;
              }>;
            };
            for (const entry of parsed.classifications || []) {
              const targetDesc = chunk[entry.index];
              if (targetDesc) {
                map.set(
                  targetDesc,
                  normalizeBospComponent(entry.componentCategory)
                );
              }
            }
            chunkDone = true;
            break;
          } catch (err) {
            lastErr = err;
            const status =
              typeof err === "object" && err !== null && "status" in err
                ? Number((err as { status?: unknown }).status)
                : 0;
            if (status === 401 || status === 403) break;
          }
        }
      }

      if (!chunkDone && lastErr) {
        throw lastErr;
      }
    } else {
      const openai = new OpenAI({ apiKey });
      const completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0,
        messages: [
          { role: "system", content: BKU_CLASSIFIER_SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "bku_component_classification",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                classifications: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    properties: {
                      index: { type: "integer" },
                      componentCategory: {
                        type: "string",
                        enum: [...BOSP_COMPONENTS],
                      },
                    },
                    required: ["index", "componentCategory"],
                  },
                },
              },
              required: ["classifications"],
            },
          },
        },
      });
      const content = completion.choices[0]?.message?.content;
      if (content) {
        const parsed = JSON.parse(content) as {
          classifications?: Array<{ index: number; componentCategory: string }>;
        };
        for (const entry of parsed.classifications || []) {
          const targetDesc = chunk[entry.index];
          if (targetDesc) {
            map.set(targetDesc, normalizeBospComponent(entry.componentCategory));
          }
        }
      }
    }
  };

  await Promise.all(chunks.map((chunk) => classifyChunk(chunk)));

  return map;
}

function extractWithHeuristicFallback(
  doc: ParsedDocumentContent
): ExtractedBospData {
  const text = doc.extractedText || "";
  const yearMatch = text.match(/20(2[0-9]|3[0-5])/);
  const fiscalYear = yearMatch
    ? Number(yearMatch[0])
    : new Date().getFullYear();

  const lowerText = text.toLowerCase();
  let stage: "TAHAP_1" | "TAHAP_2" | "TAHUNAN" = "TAHAP_1";
  if (
    lowerText.includes("tahap 2") ||
    lowerText.includes("tahap ii") ||
    lowerText.includes("semester 2")
  ) {
    stage = "TAHAP_2";
  } else if (
    lowerText.includes("tahunan") ||
    lowerText.includes("januari - desember")
  ) {
    stage = "TAHUNAN";
  }

  let openingBalance = 0;
  let regularReceived = 0;
  let performanceReceived = 0;
  let totalReceived = 0;

  const expenses: Array<z.infer<typeof extractedExpenseSchema>> = [];

  if (doc.fileKind === "excel" && doc.sheetRows.length > 0) {
    let headerIdx = -1;
    const colMap = {
      code: -1,
      comp: -1,
      desc: -1,
      source: -1,
      planned: -1,
      realized: -1,
    };

    for (let i = 0; i < doc.sheetRows.length; i++) {
      const cells = doc.sheetRows[i].cells;
      const joined = cells.join(" ").toLowerCase();

      if (headerIdx === -1) {
        if (
          joined.includes("saldo awal") ||
          joined.includes("sisa tahun lalu")
        ) {
          const nums = cells.map(parseIndoNumber).filter((n) => n > 0);
          if (nums.length > 0) openingBalance = nums[nums.length - 1];
        }
        if (
          joined.includes("bosp reguler") &&
          !joined.includes("peserta didik") &&
          (joined.includes("terima") || joined.includes("penerimaan"))
        ) {
          const nums = cells.map(parseIndoNumber).filter((n) => n > 0);
          if (nums.length > 0) regularReceived = nums[nums.length - 1];
        }
        if (
          joined.includes("bosp kinerja") &&
          (joined.includes("terima") || joined.includes("penerimaan"))
        ) {
          const nums = cells.map(parseIndoNumber).filter((n) => n > 0);
          if (nums.length > 0) performanceReceived = nums[nums.length - 1];
        }
        if (
          joined.includes("total diterima") ||
          joined.includes("total penerimaan")
        ) {
          const nums = cells.map(parseIndoNumber).filter((n) => n > 0);
          if (nums.length > 0) totalReceived = nums[nums.length - 1];
        }
      }

      if (
        headerIdx === -1 &&
        (joined.includes("uraian") || joined.includes("kegiatan")) &&
        (joined.includes("realisasi") ||
          joined.includes("anggaran") ||
          joined.includes("rkas") ||
          joined.includes("pengeluaran"))
      ) {
        headerIdx = i;
        cells.forEach((c, ci) => {
          const h = c.toLowerCase();
          if (h.includes("kode") || h.includes("rekening") || h.includes("bukti"))
            colMap.code = ci;
          else if (h.includes("komponen")) colMap.comp = ci;
          else if (
            h.includes("uraian") ||
            h.includes("kegiatan") ||
            h.includes("belanja")
          )
            colMap.desc = ci;
          else if (h.includes("sumber")) colMap.source = ci;
          else if (
            h.includes("anggaran") ||
            h.includes("rkas") ||
            h.includes("pagu")
          )
            colMap.planned = ci;
          else if (
            h.includes("realisasi") ||
            h.includes("keluar") ||
            h.includes("kredit") ||
            h.includes("jumlah")
          )
            colMap.realized = ci;
        });
      } else if (headerIdx !== -1 && i > headerIdx) {
        const desc = colMap.desc >= 0 ? cells[colMap.desc] || "" : "";
        const code = colMap.code >= 0 ? cells[colMap.code] || "" : "";
        const compRaw = colMap.comp >= 0 ? cells[colMap.comp] || "" : "";
        const sourceRaw = colMap.source >= 0 ? cells[colMap.source] || "" : "";
        const planned =
          colMap.planned >= 0
            ? parseIndoNumber(cells[colMap.planned] || "")
            : 0;
        const realized =
          colMap.realized >= 0
            ? parseIndoNumber(cells[colMap.realized] || "")
            : 0;

        const descLower = desc.toLowerCase();
        if (
          desc.length >= 3 &&
          !descLower.startsWith("total") &&
          !descLower.startsWith("jumlah") &&
          (planned > 0 || realized > 0)
        ) {
          expenses.push({
            componentCategory: normalizeBospComponent(compRaw || desc),
            accountCode: code || "5.1.02.01.01.0024",
            description: desc,
            fundSource: sourceRaw.toLowerCase().includes("kinerja")
              ? "BOSP_KINERJA"
              : "BOSP_REGULER",
            plannedAmount: planned || realized,
            realizedAmount: realized,
          });
        }
      }
    }
  } else if (text) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      const codeMatch = line.match(/(5\.\d+\.\d+\.\d+\.\d+\.\d+)/);
      if (codeMatch) {
        const numbers = Array.from(
          line.matchAll(/(\d{1,3}(?:[.,]\d{3})+)/g)
        ).map((m) => parseIndoNumber(m[1]));
        if (numbers.length >= 1) {
          const realized = numbers[numbers.length - 1];
          const planned =
            numbers.length >= 2 ? numbers[numbers.length - 2] : realized;
          const desc = line
            .replace(codeMatch[1], "")
            .replace(/(\d{1,3}(?:[.,]\d{3})+)/g, "")
            .replace(/\s+/g, " ")
            .trim();
          if (desc.length >= 4) {
            expenses.push({
              componentCategory: normalizeBospComponent(desc),
              accountCode: codeMatch[1],
              description: desc.slice(0, 180),
              fundSource: line.toLowerCase().includes("kinerja")
                ? "BOSP_KINERJA"
                : "BOSP_REGULER",
              plannedAmount: planned,
              realizedAmount: realized,
            });
          }
        }
      }
    }
  }

  const totalSpent = expenses.reduce((sum, e) => sum + e.realizedAmount, 0);
  if (totalReceived === 0) {
    totalReceived = regularReceived + performanceReceived;
  }

  return finalizeExtractedPayload(
    {
      fiscalYear,
      stage,
      openingBalance,
      regularReceived,
      performanceReceived,
      totalReceived,
      totalSpent,
      endingBalance: openingBalance + totalReceived - totalSpent,
      notes: `Hasil pembacaan otomatis dari file ${doc.fileName}. Harap periksa kembali angka sebelum mempublikasikan.`,
      expenses,
    },
    "heuristic-fallback",
    {
      warning:
        "AI_API_KEY belum diisi di environment (.env / Vercel). Sistem menggunakan parser tabel lokal; tambahkan Gemini/OpenAI API key untuk klasifikasi AI penuh.",
    }
  );
}

export async function extractBospWithAI(
  doc: ParsedDocumentContent
): Promise<ExtractedBospData> {
  const { provider, apiKey } = resolveProvider();

  // 1. PRIORITY PATH: Official BKU ARKAS Format BOS-K3 (Multi-sheet Monthly Workbook)
  if (doc.fileKind === "excel" && doc.sheetRows.length > 0) {
    const bkuResult = parseBkuBosK3Spreadsheet(doc.sheetRows, doc.fileName);
    if (bkuResult) {
      let mode: ExtractedBospData["extractionMode"] = "bku-bos-k3";
      let aiWarning: string | undefined;

      if (provider !== "none" && bkuResult.expenses.length > 0) {
        // Deduplicate descriptions (skip trivial bank admin fees) so AI classifies hundreds of BKU rows cleanly & fast
        const uniqueDescs = Array.from(
          new Set(
            bkuResult.expenses
              .filter(
                (e) =>
                  !e.description
                    .toLowerCase()
                    .startsWith("biaya administrasi bank")
              )
              .map((e) => e.description)
          )
        );

        try {
          const aiCategoryMap = await classifyUniqueDescriptionsWithAI(
            uniqueDescs,
            provider,
            apiKey
          );
          for (const item of bkuResult.expenses) {
            const aiCat = aiCategoryMap.get(item.description);
            if (aiCat) {
              item.componentCategory = aiCat;
            }
          }
          mode = provider === "gemini" ? "ai-gemini-bku" : "ai-openai-bku";
        } catch (aiErr) {
          console.warn(
            "BKU AI semantic classification fallback to deterministic rules:",
            aiErr
          );
          aiWarning = `${formatFriendlyAiError(aiErr)} Seluruh angka BKU BOS-K3 (${bkuResult.monthlySummaries.length} bulan, ${bkuResult.expenses.length} transaksi) tetap akurat 100% dan telah dipetakan otomatis ke 12 Komponen BOSP.`;
        }
      }

      return finalizeExtractedPayload(
        {
          fiscalYear: bkuResult.fiscalYear,
          stage: bkuResult.stage,
          openingBalance: bkuResult.openingBalance,
          regularReceived: bkuResult.regularReceived,
          performanceReceived: bkuResult.performanceReceived,
          totalReceived: bkuResult.totalReceived,
          totalSpent: bkuResult.totalSpent,
          endingBalance: bkuResult.endingBalance,
          notes: bkuResult.notes,
          expenses: bkuResult.expenses,
        },
        mode,
        {
          formatDetected: "BKU_BOS_K3",
          monthlySummaries: bkuResult.monthlySummaries,
          schoolMetadata: bkuResult.schoolMetadata,
          warning: aiWarning,
        }
      );
    }
  }

  // 2. GENERIC ARKAS / RKAS / PDF PATH
  if (provider === "none") {
    return extractWithHeuristicFallback(doc);
  }

  const userPrompt = `Ekstrak laporan BOSP berikut ke format JSON terstruktur.
Nama File: ${doc.fileName}
Format: ${doc.fileKind.toUpperCase()}

Isi Teks / Tabel Dokumen:
${doc.extractedText || "(Teks PDF kosong atau berupa pindaian gambar, baca langsung dari lampiran PDF)."}`;

  if (provider === "gemini") {
    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [{ text: userPrompt }];

    if (
      doc.fileKind === "pdf" &&
      doc.rawBase64 &&
      doc.rawBase64.length < 18_000_000
    ) {
      parts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: doc.rawBase64,
        },
      });
    }

    const candidateModels = getGeminiCandidateModels();
    const clientConfigs: Array<{ apiKey: string; enterprise?: boolean }> = [
      { apiKey },
      ...(apiKey.startsWith("AQ.") ? [{ enterprise: true, apiKey }] : []),
    ];

    let lastError: unknown = null;

    for (const clientConfig of clientConfigs) {
      const ai = new GoogleGenAI(clientConfig);
      for (const model of candidateModels) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0.1,
              responseMimeType: "application/json",
              responseSchema: GEMINI_RESPONSE_SCHEMA,
            },
          });

          const jsonText = response.text;
          if (!jsonText) {
            throw new Error(`Model ${model} mengembalikan respons kosong.`);
          }
          const parsedJson = JSON.parse(jsonText);
          const validated = extractedPeriodSchema.parse(parsedJson);
          return finalizeExtractedPayload(validated, "ai-gemini");
        } catch (aiError) {
          lastError = aiError;
          const status =
            typeof aiError === "object" &&
            aiError !== null &&
            "status" in aiError
              ? Number((aiError as { status?: unknown }).status)
              : 0;
          console.warn(
            `Gemini attempt failed (enterprise=${Boolean(clientConfig.enterprise)}, model=${model}, status=${status})`
          );
          if (status === 401 || status === 403) {
            break;
          }
        }
      }
    }

    console.error(
      "All Gemini extraction attempts failed, using heuristic fallback:",
      lastError
    );
    const fallback = extractWithHeuristicFallback(doc);
    return {
      ...fallback,
      warning: `${formatFriendlyAiError(lastError)} Data tetap berhasil diekstrak memakai parser tabel lokal sehingga Anda dapat langsung memeriksa dan mempublikasikan laporan.`,
    };
  }

  // OpenAI Structured Outputs
  try {
    const openai = new OpenAI({ apiKey });
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.1,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "bosp_extraction_schema",
          strict: true,
          schema: OPENAI_JSON_SCHEMA,
        },
      },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error("OpenAI API mengembalikan respons kosong.");
    }
    const parsedJson = JSON.parse(content);
    const validated = extractedPeriodSchema.parse(parsedJson);
    return finalizeExtractedPayload(validated, "ai-openai");
  } catch (aiError) {
    console.error(
      "OpenAI extraction failed, using heuristic fallback:",
      aiError
    );
    const fallback = extractWithHeuristicFallback(doc);
    return {
      ...fallback,
      warning: `${formatFriendlyAiError(aiError)} Data tetap berhasil diekstrak memakai parser tabel lokal sehingga Anda dapat langsung memeriksa dan mempublikasikan laporan.`,
    };
  }
}
