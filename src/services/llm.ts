export interface ToolCall {
  name: string;
  arguments: Record<string, any>;
}

export interface LLMResponse {
  message: string;
  toolCalls?: ToolCall[];
}

export async function processWithLLM(text: string, intentResult: any): Promise<LLMResponse> {
  const intent = intentResult.intent;
  const baseURL = process.env.LLM_BASE_URL || 'http://localhost:20128/v1';
  const apiKey = process.env.LLM_API_KEY || "local-development-placeholder";
  const model = process.env.LLM_MODEL || 'gpt-4o';

  const tools = [
    {
      type: 'function',
      function: {
        name: 'add_transaction',
        description: 'Record an income, expense, or payment in the user\'s budget.',
        parameters: {
          type: 'object',
          properties: {
            amount: {
              type: 'number',
              description: 'Transaction amount in standard units (e.g. 15.50). Negative for expense, positive for income.',
            },
            payee: {
              type: 'string',
              description: 'Name of the merchant, person, or payee (e.g. Starbucks, Uber, Salary).',
            },
            category: {
              type: 'string',
              description: 'Category name (e.g. Food, Transport, Rent, Income).',
            },
            date: {
              type: 'string',
              description: 'Date in YYYY-MM-DD format. Default to today if not provided.',
            },
            notes: {
              type: 'string',
              description: 'Additional notes or memo for the transaction.',
            },
            account: {
              type: 'string',
              description: 'Account name (e.g. Checking, Cash, Credit Card).',
            },
          },
          required: ['amount', 'payee'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_financial_report',
        description: 'Generate a financial summary, balance check, or expense breakdown.',
        parameters: {
          type: 'object',
          properties: {
            timeframe: {
              type: 'string',
              enum: ['today', 'this_week', 'this_month', 'last_month', 'all_time'],
              description: 'Timeframe for the report. If user asks for general balance, remaining money, or total balance, default to "all_time".',
            },
            category: {
              type: 'string',
              description: 'Specific category to filter by.',
            },
          },
        },
      },
    },
  ];

  const currentDate = new Date().toISOString().split('T')[0];

  try {
    const res = await fetch(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: `You are an expert personal accountant assistant. Today's date is ${currentDate}.
The user communicates via voice. Parse their message and invoke the appropriate tool if required.
Intent provided by Jev: ${intent}.
${intentResult.category ? `Category suggested by Jev: ${intentResult.category}. Use this category if applicable.` : ''}
If they want to log an expense, use a negative amount for 'amount'.
If they want to log an income, use a positive amount for 'amount'.
IMPORTANT: Always reply to the user in Farsi (Persian).`,
          },
          { role: 'user', content: text },
        ],
        tools,
        tool_choice: 'auto',
        stream: false,
      }),
    });

    if (!res.ok) {
      console.warn(`LLM API returned error: ${res.statusText}`);
      return fallbackLLM(text, intent, intentResult.category);
    }

    const data = await res.json();
    const choice = data.choices?.[0];

    if (!choice) {
      return { message: 'Sorry, I couldn\'t process that.' };
    }

    const toolCalls: ToolCall[] = [];
    if (choice.message?.tool_calls) {
      for (const call of choice.message.tool_calls) {
        toolCalls.push({
          name: call.function.name,
          arguments: JSON.parse(call.function.arguments),
        });
      }
    }

    return {
      message: choice.message?.content || '',
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    };
  } catch (err) {
    console.error('Error invoking local LLM API:', err);
    return fallbackLLM(text, intent, intentResult.category);
  }
}

function convertPersianNumbers(str: string): string {
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str.replace(/[۰-۹]/g, w => String(persian.indexOf(w)))
            .replace(/[٠-٩]/g, w => String(arabic.indexOf(w)));
}

// Convert words like "پنجاه هزار" or "یک میلیون و دویست هزار" to a number
function parsePersianWordsToNumber(text: string): number {
  const units: Record<string, number> = {
    'صفر': 0, 'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4,
    'پنج': 5, 'شش': 6, 'شیش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9,
    'ده': 10, 'یازده': 11, 'دوازده': 12, 'سیزده': 13, 'چهارده': 14,
    'پانزده': 15, 'پونزده': 15, 'شانزده': 16, 'شونزده': 16,
    'هفده': 17, 'هجده': 18, 'نوزده': 19,
    'بیست': 20, 'سی': 30, 'چهل': 40, 'پنجاه': 50,
    'شصت': 60, 'هفتاد': 70, 'هشتاد': 80, 'نود': 90,
    'صد': 100, 'دویست': 200, 'سیصد': 300, 'چهارصد': 400,
    'پانصد': 500, 'پونسد': 500, 'ششصد': 600, 'شیشصد': 600,
    'هفتصد': 700, 'هشتصد': 800, 'نهصد': 900
  };

  const scales: Record<string, number> = {
    'هزار': 1000,
    'میلیون': 1000000,
    'ملیون': 1000000,
    'میلیارد': 1000000000,
    'ملیارد': 1000000000
  };

  // Clean and split words
  const words = text
    .replace(/[​-‍﻿]/g, '')
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w && w !== 'و');

  let total = 0;
  let current = 0;
  let matchedAny = false;

  for (const word of words) {
    if (units[word] !== undefined) {
      current += units[word];
      matchedAny = true;
    } else if (scales[word] !== undefined) {
      if (current === 0) current = 1;
      current *= scales[word];
      total += current;
      current = 0;
      matchedAny = true;
    }
  }

  total += current;
  return matchedAny ? total : 0;
}

function extractAmount(text: string): number {
  // 1. Try raw digits (including Persian/Arabic numerals)
  const normalized = convertPersianNumbers(text);
  const digitMatch = normalized.match(/\b\d+(\.\d+)?\b/);
  if (digitMatch) {
    return parseFloat(digitMatch[0]);
  }

  // 2. Try spelled-out Persian words
  const parsedWords = parsePersianWordsToNumber(text);
  if (parsedWords > 0) {
    return parsedWords;
  }

  return 0;
}

function fallbackLLM(text: string, intent: string, category?: string): LLMResponse {
  if (intent === 'transaction_entry') {
    let amount = extractAmount(text);

    // Check if income or expense
    const isIncome = /دریافت|حقوق|واریز|درآمد|گرفتم|فروختم/.test(text);
    if (!isIncome) {
      amount = -amount;
    }

    return {
      message: `ثبت تراکنش: ${text}`,
      toolCalls: [
        {
          name: 'add_transaction',
          arguments: {
            amount: amount,
            payee: isIncome ? 'واریز کننده' : 'فروشگاه',
            category: category || (isIncome ? 'حقوق ماهانه' : 'هزینه خوراک'),
            date: new Date().toISOString().split('T')[0],
            notes: text,
          },
        },
      ],
    };
  }

  if (intent === 'report_request') {
    return {
      message: 'در حال آماده‌سازی گزارش مالی...',
      toolCalls: [
        {
          name: 'get_financial_report',
          arguments: {
            timeframe: 'this_month',
          },
        },
      ],
    };
  }

  return {
    message: "صدای شما را شنیدم، اما متوجه منظور شما نشدم.",
  };
}
