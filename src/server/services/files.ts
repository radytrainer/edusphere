import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { documentCategorySchema } from "@/lib/schemas";
import { audit } from "../audit";
import type { CurrentUser } from "../auth";
import { db } from "../db";
import { badRequest, notFound } from "../errors";
import { assertStudentAccess } from "./students";

const root = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? "./uploads");
const MAX_PHOTO = 5 * 1024 * 1024, MAX_DOCUMENT = 15 * 1024 * 1024;

/** The type is decided by content. The browser-supplied name and MIME type are not trusted. */
export function sniff(b: Buffer): { ext: string; mime: string } | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { ext: "jpg", mime: "image/jpeg" };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return { ext: "pdf", mime: "application/pdf" };
  if (b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) && b.includes("word/document.xml"))
    return { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  return null;
}

async function store(file: File, max: number, imagesOnly: boolean) {
  if (file.size > max) throw badRequest(`The file is too large. The limit is ${max / 1024 / 1024} MB.`);
  const buffer = Buffer.from(await file.arrayBuffer());
  const type = sniff(buffer);
  if (!type || (imagesOnly && !type.mime.startsWith("image/"))) throw badRequest(imagesOnly ? "Upload a JPG, PNG or WebP image" : "Upload a PDF, Word (.docx), JPG, PNG or WebP file");
  const key = `${randomUUID()}.${type.ext}`;
  await mkdir(root(), { recursive: true });
  await writeFile(path.join(root(), key), buffer);
  return { key, mime: type.mime, size: buffer.length };
}
/** Keys are server-generated; basename() is a second guard against path traversal. */
export async function readStored(key: string) {
  try {
    return await readFile(path.join(root(), path.basename(key)));
  } catch {
    throw notFound("File");
  }
}
const remove = (key: string) => rm(path.join(root(), path.basename(key)), { force: true });
const IMAGE_MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const fileResponse = (data: Buffer, mime: string, download?: string) =>
  new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": mime, "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff",
      ...(download ? { "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(download)}` } : {}),
    },
  });
export const imageResponse = async (key: string) => fileResponse(await readStored(key), IMAGE_MIME[key.split(".").at(-1) ?? ""] ?? "application/octet-stream");

export async function setPhoto(studentId: string, file: File | null, user: CurrentUser) {
  await assertStudentAccess(studentId, user);
  const before = await db.student.findUniqueOrThrow({ where: { id: studentId }, select: { photoKey: true } });
  const stored = file && (await store(file, MAX_PHOTO, true));
  await db.$transaction(async (tx) => {
    await tx.student.update({ where: { id: studentId }, data: { photoKey: stored?.key ?? null } });
    await audit(tx, user, stored ? "photo_update" : "photo_remove", "student", studentId);
  });
  if (before.photoKey) await remove(before.photoKey);
}
export async function getPhoto(studentId: string, user: CurrentUser) {
  await assertStudentAccess(studentId, user);
  const { photoKey } = await db.student.findUniqueOrThrow({ where: { id: studentId }, select: { photoKey: true } });
  if (!photoKey) throw notFound("Photo");
  return imageResponse(photoKey);
}

export async function addDocument(studentId: string, file: File, category: z.infer<typeof documentCategorySchema>, user: CurrentUser) {
  await assertStudentAccess(studentId, user);
  const stored = await store(file, MAX_DOCUMENT, false);
  return db.$transaction(async (tx) => {
    const doc = await tx.studentDocument.create({
      data: { studentId, category, fileName: file.name.slice(0, 200), storageKey: stored.key, mimeType: stored.mime, size: stored.size, uploadedById: user.id },
      select: { id: true },
    });
    await audit(tx, user, "document_add", "student", studentId, { category, fileName: file.name });
    return doc;
  });
}
async function findDocument(studentId: string, documentId: string, user: CurrentUser) {
  await assertStudentAccess(studentId, user);
  const doc = await db.studentDocument.findFirst({ where: { id: documentId, studentId, archivedAt: null } });
  if (!doc) throw notFound("Document");
  return doc;
}
export async function downloadDocument(studentId: string, documentId: string, user: CurrentUser) {
  const doc = await findDocument(studentId, documentId, user);
  const data = await readStored(doc.storageKey);
  await audit(null, user, "document_download", "student", studentId, { fileName: doc.fileName });
  return fileResponse(data, doc.mimeType, doc.fileName);
}
export async function archiveDocument(studentId: string, documentId: string, user: CurrentUser) {
  const doc = await findDocument(studentId, documentId, user);
  await db.$transaction(async (tx) => {
    await tx.studentDocument.update({ where: { id: documentId }, data: { archivedAt: new Date() } });
    await audit(tx, user, "document_archive", "student", studentId, { fileName: doc.fileName });
  });
}

export async function setLogo(file: File | null, user: CurrentUser) {
  const before = await db.schoolSetting.findUnique({ where: { id: 1 } });
  const stored = file && (await store(file, MAX_PHOTO, true));
  if (stored && stored.mime === "image/webp") {
    await remove(stored.key);
    throw badRequest("Upload the logo as JPG or PNG, so it can be printed on PDF reports");
  }
  await db.schoolSetting.upsert({ where: { id: 1 }, create: { id: 1, logoKey: stored?.key }, update: { logoKey: stored?.key ?? null } });
  await audit(null, user, "logo_update", "settings", "1");
  if (before?.logoKey) await remove(before.logoKey);
}
