import { folderRow, mapRow, query, route } from '@/lib/db';
import { requireUser } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return route(async () => {
    const user = await requireUser();
    const [maps, folders] = await Promise.all([
      query('SELECT * FROM maps WHERE user_id = $1 ORDER BY updated_at DESC', [user.id]),
      query('SELECT * FROM folders WHERE user_id = $1 ORDER BY name, created_at', [user.id]),
    ]);
    // Stream large libraries to avoid serverless platforms' buffered response limits.
    // Encode before splitting so multibyte text remains intact across chunk boundaries.
    const bytes = new TextEncoder().encode(JSON.stringify({ maps: maps.rows.map(mapRow), folders: folders.rows.map(folderRow) }));
    let offset = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= bytes.length) { controller.close(); return; }
        controller.enqueue(bytes.subarray(offset, offset + 64 * 1024));
        offset += 64 * 1024;
      },
    });
    return new Response(stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  });
}
