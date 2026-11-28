import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { getSession } from "@/lib/auth";
import {
  serializeBudgetPeriod,
  type SerializedSchoolProfile,
} from "@/lib/bosp-queries";
import { prisma } from "@/lib/prisma";
import { PdfPreviewClient } from "@/components/public/PdfPreviewClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DocumentPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const periodRecord = await prisma.budgetPeriod.findUnique({
    where: { id },
    include: {
      expenses: {
        orderBy: [{ month: "asc" }, { accountCode: "asc" }],
      },
    },
  });

  if (!periodRecord) {
    notFound();
  }

  if (periodRecord.status !== "PUBLISHED") {
    const session = await getSession();
    if (!session) {
      return (
        <div className="min-h-screen flex items-center justify-center bali-canvas-bg px-4">
          <Card className="max-w-md w-full border-[#DECFA8] bg-[#FFFDF9]">
            <CardContent className="py-10 text-center space-y-4">
              <Lock className="mx-auto h-9 w-9 text-[#B8862D]" />
              <h1 className="font-display text-lg font-bold text-[#141923]">
                Dokumen Belum Dipublikasikan
              </h1>
              <p className="text-sm text-[#5A5347]">
                Pratinjau laporan berstatus Draft hanya dapat diakses oleh
                Bendahara atau Operator Sekolah yang sudah login.
              </p>
              <Link href="/admin/login">
                <Button variant="gold">Masuk ke Portal Admin</Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      );
    }
  }

  const schoolRecord = await prisma.schoolProfile.findFirst();
  const school: SerializedSchoolProfile = schoolRecord
    ? {
        id: schoolRecord.id,
        name: schoolRecord.name,
        npsn: schoolRecord.npsn,
        address: schoolRecord.address,
        headmaster: schoolRecord.headmaster,
        treasurer: schoolRecord.treasurer,
        phone: schoolRecord.phone,
        email: schoolRecord.email,
        district: schoolRecord.district,
        province: schoolRecord.province,
        updatedAt: schoolRecord.updatedAt.toISOString(),
      }
    : {
        id: "default",
        name: "SD Negeri 7 Pedungan",
        npsn: "50103107",
        address:
          "Jalan Pulau Moyo No. 63 Pedungan, Kec. Denpasar Selatan, Kota Denpasar, Bali",
        headmaster: "Made Wahyuni Indrawati, S.Pd.SD., M.Pd.",
        treasurer: "Ni Luh Putu Sri Cahayani, S.Pd.",
        phone: "",
        email: "sdn7pedungan63@gmail.com",
        district: "Denpasar Selatan",
        province: "Bali",
        updatedAt: new Date().toISOString(),
      };

  const serializedPeriod = serializeBudgetPeriod(periodRecord);
  const originalIsPdf = Boolean(
    periodRecord.documentMimeType?.toLowerCase().includes("pdf") ||
      periodRecord.documentName?.toLowerCase().endsWith(".pdf")
  );

  return (
    <PdfPreviewClient
      school={school}
      period={serializedPeriod}
      originalIsPdf={originalIsPdf}
    />
  );
}
