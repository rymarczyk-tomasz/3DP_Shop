export const noStore = { "Cache-Control": "no-store" };

export function refuse(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: noStore });
}

// A file to save, kept by no cache and never opened as another type.
export function fileResponse(
  body: BodyInit,
  { fileName, contentType }: { fileName: string; contentType: string },
): Response {
  return new Response(body, {
    headers: {
      ...noStore,
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
