import { NextResponse } from 'next/server';
import { getPostBySlug } from '@/lib/notion';

/**
 * A blog post's cover at an address that never expires (Notion's own file links last about an hour).
 * Fetches a fresh link from Notion and serves the picture, cached a day by Vercel.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const post = await getPostBySlug(slug);
    const source = post?.coverSource;
    if (!source) return new NextResponse('Not found', { status: 404 });

    const image = await fetch(source, { cache: 'no-store' });
    if (!image.ok || !image.body) return new NextResponse('Image unavailable', { status: 502 });

    return new NextResponse(image.body, {
        headers: {
            'content-type': image.headers.get('content-type') || 'image/jpeg',
            'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
        },
    });
}
