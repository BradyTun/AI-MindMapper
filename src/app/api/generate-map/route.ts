import { NextResponse } from 'next/server';
import { HttpError, assertMutationOrigin, readJson, route } from '@/lib/db';
import { titleSchema } from '@/lib/validation';
import { extractJsonObject, outlineToDocument } from '@/lib/prompt-map';
import { z } from 'zod';

export const runtime = 'nodejs';

const schema = z.object({
  prompt: z.string().trim().min(4).max(6000),
  title: titleSchema.optional(),
});

export async function POST(request: Request) {
  return route(async () => {
    assertMutationOrigin(request);
    const body = schema.parse(await readJson(request));
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) throw new HttpError(503, 'OpenRouter is not configured. Set OPENROUTER_API_KEY.', 'OPENROUTER_NOT_CONFIGURED');
    const configured = process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free';
    const models = [configured, 'openrouter/free'].filter((m, i, a) => a.indexOf(m) === i);

    const messages = [
      { role: 'system', content: 'You turn a user prompt into a mind map outline. Return ONLY valid JSON with this shape: {"title":"short title","nodes":[{"text":"topic","children":[{"text":"subtopic","children":[]}]}]}. Keep it concise, practical, and well-structured. 4-8 top-level nodes, 2-5 children each when useful. No markdown, no explanation.' },
      { role: 'user', content: body.prompt },
    ];

    let lastError = 'OpenRouter request failed.';
    for (const model of models) {
      for (const useJsonFormat of [true, false]) {
        const payload: Record<string, unknown> = { model, temperature: 0.4, messages };
        if (useJsonFormat) payload.response_format = { type: 'json_object' };
        let response: Response;
        try {
          response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${key}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://kyawko-maps.vercel.app',
              'X-Title': 'Kyawko Maps',
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(45000),
          });
        } catch (e) {
          lastError = e instanceof Error ? e.message : 'OpenRouter request failed.';
          continue;
        }
        const data = await response.json().catch(() => ({} as { error?: { message?: string }; choices?: Array<{ message?: { content?: unknown } }> })) as { error?: { message?: string }; choices?: Array<{ message?: { content?: unknown } }> };
        if (!response.ok) {
          lastError = typeof data?.error?.message === 'string' ? data.error.message : `OpenRouter request failed (${response.status}).`;
          // If format unsupported or model issue, try next attempt/model.
          continue;
        }
        const content = data?.choices?.[0]?.message?.content;
        const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((p) => (p && typeof p === 'object' && 'text' in p && typeof (p as {text?:unknown}).text === 'string' ? (p as {text:string}).text : '')).join('') : '';
        if (!text) { lastError = 'OpenRouter returned an empty response.'; continue; }
        let outline: unknown;
        try { outline = extractJsonObject(text); } catch { lastError = 'Model returned invalid JSON.'; continue; }
        const document = outlineToDocument((outline ?? {}) as Record<string, unknown>, body.title || body.prompt);
        const titleValue = outline && typeof outline === 'object' && 'title' in outline ? (outline as { title?: unknown }).title : undefined;
        const title = typeof titleValue === 'string' && titleValue.trim() ? titleValue.trim().slice(0, 160) : (body.title || body.prompt).trim().slice(0, 160);
        return NextResponse.json({ title, document, model });
      }
    }
    throw new HttpError(502, lastError, 'OPENROUTER_ERROR');
  });
}
