import { getStore } from "@/server/db/client";
import { assertLocalMutation, handle, parseJsonBody } from "@/server/http";

export const dynamic = "force-dynamic";
export async function GET() {
  return handle(() => getStore().listSources());
}
export async function POST(request: Request) {
  return handle(async () => {
    assertLocalMutation(request);
    return getStore().createSource(await parseJsonBody(request));
  }, 201);
}
