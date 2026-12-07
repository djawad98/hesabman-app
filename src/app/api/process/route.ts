import { NextRequest, NextResponse } from 'next/server';
import { detectIntent } from '@/services/jev';
import { processWithLLM } from '@/services/llm';
import { executeToolCall } from '@/services/actual';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  try {
    const { text, accountId } = await request.json();
    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 });
    }

    // Step 1: Detect intent using Jev
    const intentResult = await detectIntent(text);

    // Step 2: Process with local LLM for entity extraction / tool calling
    const llmResult = await processWithLLM(text, intentResult);

    // Step 3: Execute tool calls against Actual Budget if needed
    let toolResults: any[] = [];
    if (llmResult.toolCalls && llmResult.toolCalls.length > 0) {
      for (const toolCall of llmResult.toolCalls) {
        const result = await executeToolCall(toolCall, { accountId });
        toolResults.push({
          tool: toolCall.name,
          args: toolCall.arguments,
          result,
        });
      }
    }

    return NextResponse.json({
      intent: intentResult,
      llm: {
        message: llmResult.message,
      },
      toolResults,
    });
  } catch (err: any) {
    console.error('Process error:', err);
    console.error('Error stack:', err.stack);
    return NextResponse.json(
      { error: 'Processing failed', details: err.message, stack: err.stack },
      { status: 500 }
    );
  }
}
