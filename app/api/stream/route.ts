import { NextRequest } from "next/server";
import { getSession } from "@/app/lib/auth";
import { sroiEmitter, type RealtimeEvent } from "@/app/lib/realtime";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
        );
      };

      send({ type: "CONNECTED", timestamp: new Date().toISOString() });

      const onEvent = (evt: RealtimeEvent) => {
        if (evt.orgId === session.orgId) {
          send(evt);
        }
      };

      sroiEmitter.on("event", onEvent);

      const keepAlive = setInterval(() => {
        controller.enqueue(encoder.encode(": keepalive\n\n"));
      }, 20000);

      request.signal.addEventListener("abort", () => {
        clearInterval(keepAlive);
        sroiEmitter.off("event", onEvent);
        try {
          controller.close();
        } catch {
          // ignore already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
