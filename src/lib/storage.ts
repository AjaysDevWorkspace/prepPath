// Where uploaded PDFs live. Locally: .data/uploads on disk. On Vercel: a private Vercel Blob store
// (the function filesystem is read-only and temporary, so local files would be lost).
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { ApiError } from './auth';

export const blobStorage = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export const isBlobPath = (p: string) => /^https:\/\/[a-z0-9-]+\.(?:private\.)?blob\.vercel-storage\.com\//i.test(p);

export async function saveLocalPdf(buffer: Buffer) {
  if (process.env.VERCEL) throw new ApiError(500, 'File storage is not configured. Connect a private Vercel Blob store to this project.');
  const dir = path.join(process.cwd(), '.data', 'uploads');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, randomUUID() + '.pdf');
  await writeFile(file, buffer, { flag: 'wx' });
  return file;
}

export async function readStored(storagePath: string): Promise<Buffer> {
  if (!isBlobPath(storagePath)) return readFile(storagePath);
  const { get } = await import('@vercel/blob');
  const result = await get(storagePath, { access: 'private', useCache: false });
  if (!result || !result.stream) throw new ApiError(404, 'The stored PDF could not be found.');
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

export async function deleteStored(storagePath: string) {
  if (!isBlobPath(storagePath)) return;
  const { del } = await import('@vercel/blob');
  await del(storagePath).catch(() => undefined);
}
