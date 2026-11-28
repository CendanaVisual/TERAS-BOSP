import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function buildBkuMonthSheet(params: {
  monthTitle: string;
  prevMonthTitle: string;
  closingDayLabel: string;
  closingDateShort: string;
  schoolName: string;
  address: string;
  district: string;
  province: string;
  headmaster: string;
  treasurer: string;
  openingBank: number;
  transactions: Array<{
    no: number | "";
    tanggal: string;
    bukti: string;
    uraian: string;
    debit: number | "";
    kredit: number | "";
    subDetails?: string[];
  }>;
  jagirAmount: number;
  jagirStartNo: number;
  romanMonth: string;
}) {
  const rows: Array<Array<string | number>> = [
    ["BUKU KAS UMUM"],
    ["BOS REGULER"],
    [`BULAN ${params.monthTitle.toUpperCase()}`],
    [],
    [],
    ["Nama Sekolah", "", `: ${params.schoolName}`, "", "Format BOS-K3"],
    ["Alamat", "", `: ${params.address}`, "", "Dibuat oleh Sekolah"],
    ["Kota", "", `: ${params.district}`, "", "Dikirim ke Tim Manajemen Kab/Kota"],
    ["Provinsi", "", `: ${params.province}`],
    [],
    [
      "NO",
      "TANGGAL",
      "NO. BUKTI",
      "URAIAN",
      "PENERIMAAN (Debit)",
      "PENGELUARAN (Kredit)",
      "SALDO",
    ],
    [1, "", "", "Saldo Bank", params.openingBank > 0 ? params.openingBank : "", "", params.openingBank],
    [2, "", "", `Saldo Kas Tunai Bulan ${params.prevMonthTitle}`, "-", "", "-"],
  ];

  let runningSaldo = params.openingBank;
  let totalDebit = params.openingBank;
  let totalKredit = 0;

  for (const tx of params.transactions) {
    const debitNum = typeof tx.debit === "number" ? tx.debit : 0;
    const kreditNum = typeof tx.kredit === "number" ? tx.kredit : 0;
    runningSaldo = runningSaldo + debitNum - kreditNum;
    totalDebit += debitNum;
    totalKredit += kreditNum;

    rows.push([
      tx.no,
      tx.tanggal,
      tx.bukti,
      tx.uraian,
      tx.debit,
      tx.kredit,
      runningSaldo,
    ]);

    if (tx.subDetails) {
      for (const detail of tx.subDetails) {
        rows.push(["", "", "", detail, "", "", ""]);
      }
    }
  }

  // Standard ARKAS BOS-K3 JAGIR (Jasa Giro & Auto Debet Biaya Admin IBB) contra pair
  rows.push([
    params.jagirStartNo,
    params.closingDateShort,
    `JAGIR00${params.jagirStartNo}/BOS-R/SDN7PDN/${params.romanMonth}/2026`,
    "Auto Debet Biaya Administrasi IBB Rekening Giro BOS Reguler",
    params.jagirAmount,
    "",
    "",
  ]);
  rows.push([
    params.jagirStartNo + 1,
    params.closingDateShort,
    `JAGIR00${params.jagirStartNo + 1}/BOS-R/SDN7PDN/${params.romanMonth}/2026`,
    "Biaya Admin IBB Rekening Giro BOS Reguler",
    "",
    params.jagirAmount,
    "",
  ]);

  rows.push([]);
  rows.push(["", "", "", "", totalDebit, totalKredit, runningSaldo]);
  rows.push([]);
  rows.push(["", "", "", "", `Buku Kas Umum ditutup pada hari : ${params.closingDayLabel}`]);
  rows.push(["", "", "", "", "dengan keadaan sebagai berikut :"]);
  rows.push(["", "", "", "", "Saldo Bank", runningSaldo]);
  rows.push(["", "", "", "", "Saldo Kas Tunai", 0, "+"]);
  rows.push(["", "", "", "", "Saldo di BKU", runningSaldo]);
  rows.push([]);
  rows.push(["", "", "Mengetahui", "", "", `Denpasar, ${params.closingDateShort}`]);
  rows.push(["", "", `Kepala ${params.schoolName}`, "", "", "Bendahara / Guru"]);
  rows.push([]);
  rows.push([]);
  rows.push(["", "", params.headmaster, "", "", params.treasurer]);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 6 },
    { wch: 13 },
    { wch: 28 },
    { wch: 56 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ];
  return { ws, endingBalance: runningSaldo };
}

/**
 * Generates the official BKU ARKAS Format BOS-K3 multi-sheet monthly Excel template
 * matching the standard school BKU workbook structure (1 sheet per month).
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let schoolName = "SD Negeri 7 Pedungan";
  let address = "Jalan Pulau Moyo No. 63 Pedungan";
  let district = "Denpasar Selatan";
  let province = "Bali";
  let headmaster = "Made Wahyuni Indrawati, S.Pd.SD., M.Pd.";
  let treasurer = "Ni Luh Putu Sri Cahayani, S.Pd.";

  try {
    const profile = await prisma.schoolProfile.findFirst();
    if (profile) {
      schoolName = profile.name || schoolName;
      address = profile.address || address;
      district = profile.district || district;
      province = profile.province || province;
      headmaster = profile.headmaster || headmaster;
      treasurer = profile.treasurer || treasurer;
    }
  } catch {
    // Keep official defaults if DB unavailable
  }

  const wb = XLSX.utils.book_new();

  // Sheet 1: JANUARI 2026
  const jan = buildBkuMonthSheet({
    monthTitle: "Januari 2026",
    prevMonthTitle: "Desember 2025",
    closingDayLabel: "Jumat, 30 Januari 2026",
    closingDateShort: "30/01/2026",
    schoolName,
    address,
    district,
    province,
    headmaster,
    treasurer,
    openingBank: 0,
    romanMonth: "I",
    jagirAmount: 188919.83,
    jagirStartNo: 8,
    transactions: [
      {
        no: 3,
        tanggal: "14/01/2026",
        bukti: "0001/BOS-R/SDN7PDN/I/2026",
        uraian: "Pencairan SP2D Dana BOSP Reguler Tahap 1 Tahun 2026",
        debit: 257580000,
        kredit: "",
      },
      {
        no: 4,
        tanggal: "19/01/2026",
        bukti: "0002/BOS-R/SDN7PDN/I/2026",
        uraian: "Pembayaran daya dan jasa rekening listrik",
        debit: "",
        kredit: 348530,
      },
      {
        no: 5,
        tanggal: "19/01/2026",
        bukti: "0003/BOS-R/SDN7PDN/I/2026",
        uraian: "Pembayaran daya dan jasa Internet E-BIZNET Ruang Guru",
        debit: "",
        kredit: 777000,
      },
      {
        no: "",
        tanggal: "",
        bukti: "0003/BOS-R/SDN7PDN/I/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
      {
        no: 6,
        tanggal: "27/01/2026",
        bukti: "0004/BOS-R/SDN7PDN/I/2026",
        uraian: "Pembayaran jasa Instruktur Ekstrakurikuler Seni Lukis bulan Januari",
        debit: "",
        kredit: 400000,
      },
      {
        no: 7,
        tanggal: "27/01/2026",
        bukti: "0005/BOS-R/SDN7PDN/I/2026",
        uraian: "Jasa Angkut Sampah bulan Januari",
        debit: "",
        kredit: 600000,
      },
      {
        no: "",
        tanggal: "",
        bukti: "0005/BOS-R/SDN7PDN/I/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
    ],
  });
  XLSX.utils.book_append_sheet(wb, jan.ws, "Januari");

  // Sheet 2: FEBRUARI 2026 (carryover from Januari)
  const feb = buildBkuMonthSheet({
    monthTitle: "Februari 2026",
    prevMonthTitle: "Januari 2026",
    closingDayLabel: "Jumat, 27 Februari 2026",
    closingDateShort: "27/02/2026",
    schoolName,
    address,
    district,
    province,
    headmaster,
    treasurer,
    openingBank: jan.endingBalance,
    romanMonth: "II",
    jagirAmount: 183785.43,
    jagirStartNo: 7,
    transactions: [
      {
        no: 3,
        tanggal: "10/02/2026",
        bukti: "0006/BOS-R/SDN7PDN/II/2026",
        uraian: "Pembayaran daya dan jasa Internet E-BIZNET Ruang Guru",
        debit: "",
        kredit: 777000,
      },
      {
        no: "",
        tanggal: "",
        bukti: "0006/BOS-R/SDN7PDN/II/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
      {
        no: 4,
        tanggal: "18/02/2026",
        bukti: "0007/BOS-R/SDN7PDN/II/2026",
        uraian: "Konsumsi Siswa 20 orang Seleksi PORJAR Tingkat Gugus x @Rp 20.000,- = Rp 400.000,00",
        debit: "",
        kredit: 400000,
      },
      {
        no: "",
        tanggal: "",
        bukti: "0007/BOS-R/SDN7PDN/II/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
      {
        no: 5,
        tanggal: "25/02/2026",
        bukti: "0008/BOS-R/SDN7PDN/II/2026",
        uraian: "ATK untuk mendukung pembelajaran dan administrasi sekolah",
        debit: "",
        kredit: 2950000,
        subDetails: [
          "Kertas HVS 70 gram A4 20 Rim x @Rp 60.000,- = Rp 1.200.000,00",
          "Kertas HVS 70 gram F4 25 Rim x @Rp 70.000,- = Rp 1.750.000,00",
        ],
      },
      {
        no: "",
        tanggal: "",
        bukti: "0008/BOS-R/SDN7PDN/II/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
      {
        no: 6,
        tanggal: "27/02/2026",
        bukti: "0009/BOS-R/SDN7PDN/II/2026",
        uraian: "Pengadaan Buku Cerita & Literasi Perpustakaan",
        debit: "",
        kredit: 6832500,
        subDetails: [
          "Buku Cerita Rakyat Nusantara 50 Buah x @Rp 60.000,- = Rp 3.000.000,00",
          "Buku Literasi Kurikulum Merdeka 65 Buah x @Rp 58.962,- = Rp 3.832.500,00",
        ],
      },
      {
        no: "",
        tanggal: "",
        bukti: "0009/BOS-R/SDN7PDN/II/2026",
        uraian: "Biaya Administrasi Bank",
        debit: "",
        kredit: 6500,
      },
    ],
  });
  XLSX.utils.book_append_sheet(wb, feb.ws, "Februari");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="Template_BKU_ARKAS_BOS_K3_2026.xlsx"',
    },
  });
}
