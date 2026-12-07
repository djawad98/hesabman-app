export interface JevIntentResult {
  intent: 'transaction_entry' | 'report_request' | 'general_query' | 'unknown';
  category?: string;
  transaction_type?: 'expense' | 'income';
  confidence: number;
  rawResponse?: any;
}

export async function detectIntent(text: string): Promise<JevIntentResult> {
  const baseURL = process.env.JEV_BASE_URL || 'https://api.codiv.ai';
  const apiKey = process.env.JEV_API_KEY || "local-development-placeholder";
  const model = process.env.JEV_MODEL || 'openjev-latest';

  try {
    const res = await fetch(`${baseURL}/v1/systemone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        state: text,
        questions: {
          intent: {
            type: "choice",
            instructions: "Classify the user intent",
            criteria: {
              "transaction_entry": "User wants to record a payment, deposit, expense, income, or transfer.",
              "report_request": "User is asking for a financial report, spending summary, balance check, or budget overview.",
              "general_query": "User is asking general questions, greeting, or chatting.",
              "unknown": "None of the above."
            }
          },
          transaction_type: {
            type: "choice",
            instructions: "Is this transaction an expense (money spent) or an income (money received)?",
            criteria: {
              "expense": "User spent money, paid for something, bought an item, or gave money.",
              "income": "User received money, got paid salary, collected debt, or earned money."
            }
          },
          category: {
            type: "choice",
            instructions: "Determine the financial category of this transaction",
            criteria: {
              "هزینه خوراک": "Food, dining, groceries, eating out, snacks, lunch, dinner",
              "هزینه حمل و نقل": "Transport, taxi, fuel, Snapp, Tapsi, subway, bus",
              "هزینه پوشاک": "Clothing, shoes, shopping, apparel",
              "حقوق ماهانه": "Salary, regular wages, monthly income from work",
              "دریافت بدهی": "Receiving debt, getting back borrowed money, loan repayment",
              "سایر": "Other expenses or general uncategorized items"
            }
          }
        }
      }),
    });

    if (!res.ok) {
      console.warn(`Jev API error: ${res.statusText}`);
      return fallbackIntent(text);
    }

    const data = await res.json();
    const intentAnswer = data.answers?.intent;
    const typeAnswer = data.answers?.transaction_type;
    const categoryAnswer = data.answers?.category;

    if (intentAnswer && intentAnswer.choice) {
      return {
        intent: intentAnswer.choice as any,
        category: categoryAnswer?.choice,
        transaction_type: typeAnswer?.choice as 'expense' | 'income',
        confidence: intentAnswer.confidence || 0.8,
        rawResponse: data,
      };
    }

    return fallbackIntent(text);
  } catch (err) {
    console.error('Error invoking Jev Intent API:', err);
    return fallbackIntent(text);
  }
}

function fallbackIntent(text: string): JevIntentResult {
  const lower = text.toLowerCase();
  let category = 'سایر';
  let transaction_type: 'expense' | 'income' = 'expense';

  if (lower.includes('اسنپ') || lower.includes('تپسی') || lower.includes('تاکسی') || lower.includes('بنزین') || lower.includes('مترو')) {
    category = 'هزینه حمل و نقل';
  } else if (lower.includes('ناهار') || lower.includes('شام') || lower.includes('غذا') || lower.includes('رستوران') || lower.includes('نان') || lower.includes('خوراک')) {
    category = 'هزینه خوراک';
  } else if (lower.includes('لباس') || lower.includes('کفش') || lower.includes('شلوار') || lower.includes('پوشاک')) {
    category = 'هزینه پوشاک';
  } else if (lower.includes('حقوق') || lower.includes('دستمزد')) {
    category = 'حقوق ماهانه';
  } else if (lower.includes('بدهی') || lower.includes('طلب')) {
    category = 'دریافت بدهی';
  }

  if (lower.includes('دریافت') || lower.includes('حقوق') || lower.includes('واریز') || lower.includes('درآمد') || lower.includes('گرفتم') || lower.includes('فروختم')) {
    transaction_type = 'income';
  }

  if (lower.includes('spent') || lower.includes('paid') || lower.includes('bought') || lower.includes('deposit') || lower.includes('earned') || lower.includes('خرج') || lower.includes('خرید') || lower.includes('پرداخت') || lower.includes('دریافت') || lower.includes('خوردم') || lower.includes('دادم') || lower.includes('گرفتم') || lower.includes('تومن') || lower.includes('تومان')) {
    return { intent: 'transaction_entry', category, transaction_type, confidence: 0.9 };
  }
  if (lower.includes('report') || lower.includes('summary') || lower.includes('balance') || lower.includes('how much') || lower.includes('گزارش') || lower.includes('خلاصه') || lower.includes('چقدر')) {
    return { intent: 'report_request', confidence: 0.9 };
  }
  return { intent: 'general_query', confidence: 0.5 };
}
