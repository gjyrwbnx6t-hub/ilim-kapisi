import { NextResponse } from "next/server";

export const runtime = "nodejs";

const LANGUAGE_CODES = {
  "ar-SA": "ar",
  "en-US": "en",
  "tr-TR": "tr",
} as const;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const text = url.searchParams.get("text")?.trim() ?? "";
  const requestedLanguage = url.searchParams.get("lang") ?? "ar-SA";

  if (!text || text.length > 200) {
    return NextResponse.json(
      { error: "Seslendirilecek metin 1-200 karakter arasında olmalı." },
      { status: 400 },
    );
  }

  if (!(requestedLanguage in LANGUAGE_CODES)) {
    return NextResponse.json({ error: "Desteklenmeyen dil." }, { status: 400 });
  }

  const language =
    LANGUAGE_CODES[requestedLanguage as keyof typeof LANGUAGE_CODES];
  const upstream = new URL("https://translate.google.com/translate_tts");
  upstream.searchParams.set("ie", "UTF-8");
  upstream.searchParams.set("client", "tw-ob");
  upstream.searchParams.set("tl", language);
  upstream.searchParams.set("q", text);

  try {
    const response = await fetch(upstream, {
      headers: {
        Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      },
      next: { revalidate: 60 * 60 * 24 * 30 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Ses hizmetine ulaşılamadı." },
        { status: 502 },
      );
    }

    const audio = await response.arrayBuffer();
    return new Response(audio, {
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "audio/mpeg",
        "Cache-Control": "public, max-age=2592000, immutable",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Ses hizmetine bağlanılamadı." },
      { status: 502 },
    );
  }
}
