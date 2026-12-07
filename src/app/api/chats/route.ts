import { NextRequest, NextResponse } from 'next/server';
import { getActualAPI, initActual } from '@/services/actual';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const initialized = await initActual();
  if (!initialized) {
    return NextResponse.json({ error: 'Database not initialized' }, { status: 500 });
  }

  const api = await getActualAPI();
  try {
    const accounts = await api.getAccounts();
    const chats = [];

    for (const acc of accounts) {
      const balance = await api.getAccountBalance(acc.id);
      chats.push({
        id: acc.id,
        name: acc.name,
        balance: balance,
      });
    }

    return NextResponse.json({ chats });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to fetch chats', details: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const initialized = await initActual();
  if (!initialized) {
    return NextResponse.json({ error: 'Database not initialized' }, { status: 500 });
  }

  const api = await getActualAPI();
  try {
    const { name } = await request.json();
    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }

    const accountId = await api.createAccount({ name, balance: 0, offbudget: false });

    return NextResponse.json({
      id: accountId,
      name,
      balance: 0
    });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to create chat', details: err.message }, { status: 500 });
  }
}
