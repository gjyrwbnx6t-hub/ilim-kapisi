import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: { text?: string };
  try {
    body = (await request.json()) as { text?: string };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  const text = (body.text ?? "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 2000) {
    return NextResponse.json(
      { error: "Çevrilecek metin 1-2000 karakter arasında olmalı." },
      { status: 400 },
    );
  }

  const upstream = new URL("https://translate.googleapis.com/translate_a/single");
  upstream.searchParams.set("client", "gtx");
  upstream.searchParams.set("sl", "ar");
  upstream.searchParams.set("tl", "tr");
  upstream.searchParams.set("dt", "t");
  upstream.searchParams.set("q", text);

  try {
    const response = await fetch(upstream, {
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      },
      next: { revalidate: 60 * 60 * 24 * 30 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Çeviri hizmetine ulaşılamadı." },
        { status: 502 },
      );
    }

    const payload = (await response.json()) as unknown;
    const segments =
      Array.isArray(payload) && Array.isArray(payload[0]) ? payload[0] : [];
    const translation = segments
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("")
      .trim();

    if (!translation) {
      return NextResponse.json(
        { error: "Çeviri oluşturulamadı." },
        { status: 502 },
      );
    }

    return NextResponse.json({ translation });
  } catch {
    return NextResponse.json(
      { error: "Çeviri hizmetine bağlanılamadı." },
      { status: 502 },
    );
  }
}
