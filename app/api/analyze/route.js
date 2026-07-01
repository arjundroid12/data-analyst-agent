/**
 * POST /api/analyze
 * Body: { question, csvSchema }
 * Returns: SSE stream with agent events
 *   { type: "step", data: { action } }
 *   { type: "code", data: { code } }
 *   { type: "done", data: {} }
 *   { type: "error", data: { message } }
 */

import { runAnalyst } from "@/lib/analyst.js";

export async function POST(req) {
  const { question, csvSchema } = await req.json();

  if (!question || !csvSchema) {
    return new Response(JSON.stringify({ error: "question and csvSchema required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      };

      try {
        send({ type: "step", data: { action: "starting", question } });

        const result = await runAnalyst(question, csvSchema, {
          onStep: (step) => send({ type: "step", data: step }),
          onCodeGenerated: (c) => send({ type: "code", data: c }),
        });

        send({ type: "done", data: {} });
      } catch (err) {
        console.error("Analyst error:", err);
        send({ type: "error", data: { message: err.message } });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
