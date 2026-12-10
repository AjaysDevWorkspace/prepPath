// Issues short-lived tokens so the browser can upload a PDF straight to private Vercel Blob storage.
// The file never passes through a function, so Vercel's 4.5 MB request-body limit doesn't apply.
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const MAX_PDF_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as HandleUploadBody;
    const json = await handleUpload({
      body, request,
      onBeforeGenerateToken: async (pathname) => {
        const user = await currentUser();
        if (!user) throw new Error('Please sign in to upload.');
        if (!pathname.startsWith(`uploads/${user.id}/`) || pathname.includes('..')) throw new Error('Invalid upload path.');
        return { allowedContentTypes: ['application/pdf'], maximumSizeInBytes: MAX_PDF_BYTES, addRandomSuffix: true };
      },
    });
    return NextResponse.json(json);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Upload could not be authorised.' }, { status: 400 });
  }
}
