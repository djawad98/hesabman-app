import { NextRequest, NextResponse } from 'next/server';
import { updateTransactionRecord, deleteTransactionRecord } from '@/services/actual';

export const runtime = 'nodejs';

export async function PUT(request: NextRequest) {
  try {
    const { id, amount, payee, category, notes, date } = await request.json();

    if (!id) {
      return NextResponse.json({ error: 'No transaction ID provided' }, { status: 400 });
    }

    const result = await updateTransactionRecord(id, {
      amount, payee, category, notes, date
    });

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: result.message });
  } catch (err: any) {
    return NextResponse.json({ error: 'Update failed', details: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'No transaction ID provided' }, { status: 400 });
    }

    const result = await deleteTransactionRecord(id);

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, message: result.message });
  } catch (err: any) {
    return NextResponse.json({ error: 'Delete failed', details: err.message }, { status: 500 });
  }
}
