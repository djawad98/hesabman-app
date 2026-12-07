import { OpenAI, toFile } from "openai";
import { NextResponse } from "next/server";

const openai = new OpenAI({
  baseURL: process.env.LLM_BASE_URL || "http://localhost:20128/v1",
  apiKey: process.env.LLM_API_KEY || "local-development-placeholder",
});

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = (formData.get("file") || formData.get("audio")) as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadFile = await toFile(buffer, file.name || "audio.webm", {
      type: file.type || "audio/webm",
    });

    const response = await openai.audio.transcriptions.create({
      file: uploadFile,
      model: "dg/nova-3",
      language: "fa",
      prompt: "۱۰۰۰، ۲۰۰۰۰، ۵۰۰۰۰، ۱۰۰۰۰۰۰. تمام مبالغ و اعداد را حتماً به صورت عددی بنویسید (مثلاً ۵۰۰۰۰ به جای پنجاه هزار).",
    });

    return NextResponse.json({ text: response.text });
  } catch (error: any) {
    console.error("Transcription error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
