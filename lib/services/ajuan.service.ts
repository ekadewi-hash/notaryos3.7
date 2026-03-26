import { prisma } from "../prisma";

export type CreateAjuanInput = {
  tenantId: string;
  namaKlien: string;
  jenisAkta: string;
  deadline?: Date | null;
  nilaiTransaksi?: number | null;
};

export type ValidateAjuanInput = {
  ajuanId: string;
  tenantId: string;
  validatedBy: string;
  note?: string | null;
};

export type PickupAjuanInput = {
  ajuanId: string;
  tenantId: string;
  pickedUpBy: string;
  pickupProofUrl?: string | null;
};

function generateKodeAjuan(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AJU-${year}${month}-${rand}`;
}

export async function createAjuan(input: CreateAjuanInput) {
  const { tenantId, namaKlien, jenisAkta, deadline, nilaiTransaksi } = input;

  return prisma.ajuan.create({
    data: {
      tenantId,
      kodeAjuan: generateKodeAjuan(),
      judul: namaKlien,
      jenisAkta,
      deadline: deadline ?? null,
      nilaiTransaksi: nilaiTransaksi ?? null,
    },
  });
}

export async function validateAjuan(input: ValidateAjuanInput) {
  const { ajuanId, tenantId, validatedBy, note } = input;

  const ajuan = await prisma.ajuan.findFirst({
    where: { id: ajuanId, tenantId },
  });

  if (!ajuan) throw new Error("Ajuan tidak ditemukan.");
  if (ajuan.status !== "PENGAJUAN_DIBUAT") {
    throw new Error("Ajuan sudah divalidasi atau tidak dalam status yang dapat divalidasi.");
  }

  return prisma.$transaction([
    prisma.ajuan.update({
      where: { id: ajuanId },
      data: {
        status: "VERIFIKASI_DOKUMEN",
        validatedAt: new Date(),
        validatedBy,
        validationNote: note ?? null,
      },
    }),
    prisma.trackingLog.create({
      data: {
        ajuanId,
        catatan: note ? `Validasi: ${note}` : "Dokumen divalidasi",
        validatedAt: new Date(),
        validatedBy,
      },
    }),
  ]);
}

export async function pickupAjuan(input: PickupAjuanInput) {
  const { ajuanId, tenantId, pickedUpBy, pickupProofUrl } = input;

  const ajuan = await prisma.ajuan.findFirst({
    where: { id: ajuanId, tenantId },
  });

  if (!ajuan) throw new Error("Ajuan tidak ditemukan.");
  if (ajuan.isPickedUp) throw new Error("Ajuan sudah diambil sebelumnya.");

  return prisma.$transaction([
    prisma.ajuan.update({
      where: { id: ajuanId },
      data: {
        status: "SELESAI_ARSIP",
        isPickedUp: true,
        pickedUpAt: new Date(),
        pickedUpBy,
        pickupProofUrl: pickupProofUrl ?? null,
      },
    }),
    prisma.trackingLog.create({
      data: {
        ajuanId,
        catatan: `Dokumen diambil oleh ${pickedUpBy}`,
        validatedAt: new Date(),
        validatedBy: pickedUpBy,
        attachmentUrl: pickupProofUrl ?? null,
      },
    }),
  ]);
}

export const AJUAN_STATUS_ORDER = [
  "PENGAJUAN_DIBUAT",
  "VERIFIKASI_DOKUMEN",
  "PENYUSUNAN_DRAFT",
  "REVIEW_KOREKSI",
  "SIAP_TANDA_TANGAN",
  "PROSES_TANDA_TANGAN",
  "SELESAI_ARSIP",
] as const;

export type AjuanStatusKey = (typeof AJUAN_STATUS_ORDER)[number];

export async function advanceAjuanStatus(
  ajuanId: string,
  tenantId: string,
  processedBy: string,
  catatan?: string | null
) {
  const ajuan = await prisma.ajuan.findFirst({
    where: { id: ajuanId, tenantId },
  });

  if (!ajuan) throw new Error("Ajuan tidak ditemukan.");

  const currentIdx = AJUAN_STATUS_ORDER.indexOf(ajuan.status as AjuanStatusKey);
  if (currentIdx === -1 || currentIdx >= AJUAN_STATUS_ORDER.length - 1) {
    throw new Error("Ajuan sudah selesai atau status tidak valid.");
  }

  const nextStatus = AJUAN_STATUS_ORDER[currentIdx + 1];

  return prisma.$transaction([
    prisma.ajuan.update({
      where: { id: ajuanId },
      data: { status: nextStatus },
    }),
    prisma.trackingLog.create({
      data: {
        ajuanId,
        catatan: catatan ?? null,
        validatedAt: new Date(),
        validatedBy: processedBy,
      },
    }),
  ]);
}

export const JENIS_AKTA_OPTIONS = [
  "Akta Jual Beli (AJB)",
  "Perjanjian Pengikatan Jual Beli (PPJB)",
  "Akta Kuasa",
  "Akta Hibah",
  "Akta Wasiat",
  "Akta Pendirian PT",
  "Akta Pendirian CV",
  "Surat Keterangan Waris",
  "APHT (Hak Tanggungan)",
  "Akta Fidusia",
  "Lainnya",
] as const;

export const STATUS_LABELS: Record<string, string> = {
  PENGAJUAN_DIBUAT: "Pengajuan Dibuat",
  VERIFIKASI_DOKUMEN: "Verifikasi Dokumen",
  PENYUSUNAN_DRAFT: "Penyusunan Draft",
  REVIEW_KOREKSI: "Review & Koreksi",
  SIAP_TANDA_TANGAN: "Siap Tanda Tangan",
  PROSES_TANDA_TANGAN: "Proses Tanda Tangan",
  SELESAI_ARSIP: "Selesai & Arsip",
};

export const STATUS_COLORS: Record<string, string> = {
  PENGAJUAN_DIBUAT: "bg-gray-100 text-gray-700",
  VERIFIKASI_DOKUMEN: "bg-blue-100 text-blue-700",
  PENYUSUNAN_DRAFT: "bg-yellow-100 text-yellow-700",
  REVIEW_KOREKSI: "bg-orange-100 text-orange-700",
  SIAP_TANDA_TANGAN: "bg-purple-100 text-purple-700",
  PROSES_TANDA_TANGAN: "bg-indigo-100 text-indigo-700",
  SELESAI_ARSIP: "bg-green-100 text-green-700",
};
