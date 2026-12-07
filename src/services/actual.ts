/**
 * Actual Budget integration service.
 * Uses the @actual-app/api npm package per https://actualbudget.org/docs/api/
 *
 * All Actual operations run server-side only via Next.js API routes.
 */

import type { ToolCall } from './llm';
import fs from 'fs';
import path from 'path';

interface ActualTransaction {
  id?: string;
  date: string;       // YYYY-MM-DD
  amount: number;     // in cents (integer)
  payee_name?: string;
  imported_payee?: string;
  category?: string;
  notes?: string;
  account?: string;   // account ID
}

interface TransactionResult {
  success: boolean;
  message: string;
  data?: any;
}

interface ReportResult {
  success: boolean;
  message: string;
  data?: {
    totalSpent: number;
    totalIncome: number;
    balance?: number;
    categories: { name: string; amount: number }[];
    period: string;
  };
}

let actualInitialized = false;
let initPromiseCache: Promise<boolean> | null = null;

export async function getActualAPI() {
  try {
    const api = require('@actual-app/api');
    return api;
  } catch {
    return null;
  }
}

export async function initActual(): Promise<boolean> {
  if (actualInitialized) return true;
  if (initPromiseCache) return initPromiseCache;

  initPromiseCache = (async () => {
    const api = await getActualAPI();
    if (!api) {
      console.warn('Actual Budget API not available.');
      initPromiseCache = null;
      return false;
    }

    try {
      const dataDir = path.resolve(process.env.ACTUAL_DATA_DIR || './actual-data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      // Initialize local storage for Actual Budget
      const initConfig: any = { dataDir };
      if (process.env.ACTUAL_SERVER_URL && process.env.ACTUAL_PASSWORD) {
        initConfig.serverURL = process.env.ACTUAL_SERVER_URL;
        initConfig.password = process.env.ACTUAL_PASSWORD;
      }

      await api.init(initConfig);

      const syncId = process.env.ACTUAL_SYNC_ID;
      if (syncId && process.env.ACTUAL_SERVER_URL) {
        await api.downloadBudget(syncId);
      } else {
        const budgets = await api.getBudgets();
        if (budgets && budgets.length > 0) {
          await api.loadBudget(budgets[0].id);
        } else {
          // Automatically create a local default budget
          await api.runImport('حساب‌من', async () => {
            await api.createAccount({ name: 'کیف پول', balance: 0, offbudget: false });
            const generalGroupId = await api.createCategoryGroup({ name: 'عمومی', is_income: false });
            await api.createCategory({ name: 'خوراک', group_id: generalGroupId });
            await api.createCategory({ name: 'حمل و نقل', group_id: generalGroupId });
            await api.createCategory({ name: 'خرید', group_id: generalGroupId });

            const incomeGroupId = await api.createCategoryGroup({ name: 'درآمد', is_income: true });
            await api.createCategory({ name: 'حقوق', group_id: incomeGroupId });
          });
        }
      }

      actualInitialized = true;
      initPromiseCache = null;
      return true;
    } catch (err) {
      console.error('Error initializing Actual Budget API:', err);
      initPromiseCache = null;
      return false;
    }
  })();

  return initPromiseCache;
}

export async function executeToolCall(toolCall: ToolCall, context?: { accountId?: string }): Promise<TransactionResult | ReportResult> {
  switch (toolCall.name) {
    case 'add_transaction':
      return addTransaction({ ...toolCall.arguments, accountId: context?.accountId } as any);
    case 'get_financial_report':
      return getFinancialReport({ ...toolCall.arguments, accountId: context?.accountId } as any);
    default:
      return {
        success: false,
        message: `Unknown tool: ${toolCall.name}`,
      };
  }
}

async function addTransaction(args: {
  amount: number;
  payee: string;
  category?: string;
  date?: string;
  notes?: string;
  account?: string;
  accountId?: string;
}): Promise<TransactionResult> {
  const initialized = await initActual();
  if (!initialized) {
    return {
      success: false,
      message: 'خطا در بارگذاری پایگاه داده حسابداری Actual.',
    };
  }

  const api = await getActualAPI();

  try {
    const accounts = await api.getAccounts();
    if (!accounts || accounts.length === 0) {
      // Create a default account if none exists
      await api.createAccount({ name: 'کیف پول', balance: 0, offbudget: false });
    }
    const currentAccounts = await api.getAccounts();
    let accountId = args.accountId;

    if (!accountId) {
      if (args.account) {
        const match = currentAccounts.find((a: any) => a.name.toLowerCase() === args.account!.toLowerCase());
        accountId = match?.id;
      }
      if (!accountId) {
        accountId = currentAccounts[0]?.id;
      }
    }

    // Convert to integer cents or units
    const amountUnits = Math.round(args.amount);

    const transaction: any = {
      date: args.date || new Date().toISOString().split('T')[0],
      amount: amountUnits,
      payee_name: args.payee || 'فروشگاه',
      notes: args.notes || '',
    };

    // Try to find category or assign a default
    if (args.category) {
      const categories = await api.getCategories();
      const match = categories.find((c: any) => c.name.toLowerCase() === args.category!.toLowerCase());
      if (match) {
        transaction.category = match.id;
      }
    }

    const importedResult = await api.importTransactions(accountId, [transaction]);
    const realId = importedResult.added?.[0] || importedResult.updated?.[0]?.id || `tx_${Date.now()}`;

    const typeStr = args.amount < 0 ? 'هزینه' : 'درآمد';
    return {
      success: true,
      message: `✅ ${typeStr} ثبت شد: ${Math.abs(args.amount)} تومان به "${args.payee || 'نامشخص'}"`,
      data: {
        id: realId,
        amount: args.amount,
        payee: args.payee,
        category: args.category,
        date: transaction.date,
        notes: args.notes,
        status: 'actual_db',
      },
    };
  } catch (err: any) {
    console.error('Error adding transaction to Actual:', err);
    return {
      success: false,
      message: `خطا در ثبت تراکنش: ${err.message || 'نامشخص'}`,
    };
  }
}

export async function updateTransactionRecord(id: string, fields: {
  amount?: number;
  payee?: string;
  category?: string;
  date?: string;
  notes?: string;
}): Promise<{ success: boolean; message: string }> {
  const initialized = await initActual();
  if (!initialized) {
    return { success: false, message: 'خطا در اتصال به پایگاه داده Actual' };
  }

  const api = await getActualAPI();
  try {
    const updatePayload: any = {};
    if (fields.amount !== undefined) {
      updatePayload.amount = Math.round(fields.amount);
    }
    if (fields.payee !== undefined) {
      updatePayload.payee_name = fields.payee;
    }
    if (fields.notes !== undefined) {
      updatePayload.notes = fields.notes;
    }
    if (fields.date !== undefined) {
      updatePayload.date = fields.date;
    }

    if (fields.category) {
      const categories = await api.getCategories();
      const match = categories.find((c: any) => c.name.toLowerCase() === fields.category!.toLowerCase());
      if (match) {
        updatePayload.category = match.id;
      }
    }

    await api.updateTransaction(id, updatePayload);
    return { success: true, message: 'تراکنش با موفقیت ویرایش شد' };
  } catch (err: any) {
    console.error('Error updating transaction in Actual:', err);
    return { success: false, message: `خطا در ویرایش: ${err.message || 'نامشخص'}` };
  }
}

export async function deleteTransactionRecord(id: string): Promise<{ success: boolean; message: string }> {
  const initialized = await initActual();
  if (!initialized) {
    return { success: false, message: 'خطا در اتصال به پایگاه داده Actual' };
  }

  const api = await getActualAPI();
  try {
    await api.deleteTransaction(id);
    return { success: true, message: 'تراکنش با موفقیت حذف شد' };
  } catch (err: any) {
    console.error('Error deleting transaction in Actual:', err);
    return { success: false, message: `خطا در حذف: ${err.message || 'نامشخص'}` };
  }
}

async function getFinancialReport(args: {
  timeframe?: string;
  period?: string;
  category?: string;
}): Promise<ReportResult> {
  const initialized = await initActual();
  if (!initialized) {
    return {
      success: false,
      message: 'خطا در بارگذاری پایگاه داده حسابداری Actual.',
    };
  }

  const api = await getActualAPI();

  try {
    const now = new Date();
    let startDate: string;
    let endDate: string = now.toISOString().split('T')[0];
    let periodLabel: string;

    const timeframe = args.timeframe || args.period || 'this_month';

    // Helper to get Jalali day of month
    const getJalaliDay = (d: Date) => {
      const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { day: "numeric" }).formatToParts(d);
      const dayPart = parts.find(p => p.type === "day");
      return dayPart ? parseInt(dayPart.value, 10) : 1;
    };

    switch (timeframe) {
      case 'today':
        startDate = endDate;
        periodLabel = 'امروز';
        break;
      case 'this_week':
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - 7);
        startDate = weekStart.toISOString().split('T')[0];
        periodLabel = 'این هفته';
        break;
      case 'last_month':
        const currentMonthStart = new Date(now);
        currentMonthStart.setDate(now.getDate() - (getJalaliDay(now) - 1));

        const lastDayOfPrevMonth = new Date(currentMonthStart);
        lastDayOfPrevMonth.setDate(currentMonthStart.getDate() - 1);

        const prevMonthStart = new Date(lastDayOfPrevMonth);
        prevMonthStart.setDate(lastDayOfPrevMonth.getDate() - (getJalaliDay(lastDayOfPrevMonth) - 1));

        startDate = prevMonthStart.toISOString().split('T')[0];
        endDate = lastDayOfPrevMonth.toISOString().split('T')[0];
        periodLabel = 'ماه گذشته';
        break;
      case 'all_time':
        startDate = '2020-01-01';
        periodLabel = 'تمام زمان‌ها';
        break;
      default: // this_month
        const startOfThisMonth = new Date(now);
        startOfThisMonth.setDate(now.getDate() - (getJalaliDay(now) - 1));
        startDate = startOfThisMonth.toISOString().split('T')[0];
        periodLabel = 'این ماه';
    }

    const accounts = await api.getAccounts();
    let allTransactions: any[] = [];

    for (const account of accounts) {
      // Filter by specific chat/account if requested
      if ((args as any).accountId && account.id !== (args as any).accountId) {
        continue;
      }

      const txs = await api.getTransactions(account.id, startDate, endDate);
      if (txs) {
        allTransactions = allTransactions.concat(txs);
      }
    }

    // Aggregate by category
    const categoriesList = await api.getCategories();
    const catNameMap: Record<string, string> = {};
    for (const c of categoriesList) {
      catNameMap[c.id] = c.name;
    }

    const catMap: Record<string, number> = {};
    let totalSpent = 0;
    let totalIncome = 0;

    for (const tx of allTransactions) {
      const catName = catNameMap[tx.category] || tx.category || 'متفرقه';
      const amount = tx.amount || 0;

      if (amount < 0) {
        totalSpent += amount;
        if (!catMap[catName]) catMap[catName] = 0;
        catMap[catName] += amount;
      } else {
        totalIncome += amount;
      }
    }

    const categories = Object.entries(catMap)
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => a.amount - b.amount);

    return {
      success: true,
      message: `📊 خلاصه مالی برای ${periodLabel}`,
      data: {
        totalSpent,
        totalIncome,
        balance: totalIncome + totalSpent,
        categories,
        period: periodLabel,
      },
    };
  } catch (err: any) {
    console.error('Error generating report from Actual:', err);
    return {
      success: false,
      message: `خطا در تولید گزارش: ${err.message || 'نامشخص'}`,
    };
  }
}

export async function shutdownActual() {
  if (!actualInitialized) return;
  const api = await getActualAPI();
  if (api) {
    try {
      await api.shutdown();
    } catch {}
  }
  actualInitialized = false;
}
