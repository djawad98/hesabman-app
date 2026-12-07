import { useState, useRef, useEffect } from "react";
import { formatCurrency, formatJalaaliDate } from "@/lib/utils";
import { Check, X, Play, Square, Trash2, AlertCircle, Speech, Mic } from "lucide-react";

interface TransactionCardProps {
  data: any;
  audioBlob?: Blob;
  createdAt?: number;
  transcript?: string;
  onDelete?: (id: string) => void;
  onUpdate?: () => void;
}

const CATEGORIES = [
  "هزینه خوراک",
  "هزینه حمل و نقل",
  "هزینه پوشاک",
  "حقوق ماهانه",
  "دریافت بدهی",
  "سایر"
];

export function TransactionCard({ data: initialData, audioBlob, createdAt, transcript, onDelete, onUpdate }: TransactionCardProps) {
  const [data, setData] = useState(initialData);

  // Active editing field: 'payee' | 'amount' | 'category' | null
  const [activeField, setActiveField] = useState<string | null>(null);

  // Form states
  const [payee, setPayee] = useState(data.payee || "");
  const [amount, setAmount] = useState(Math.abs(data.amount || 0));
  const [isExpense, setIsExpense] = useState((data.amount || 0) < 0);
  const [category, setCategory] = useState(data.category || "");

  // Audio playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isDemo = data.status === 'demo_mode';

  const formattedTime = (createdAt || data.createdAt)
    ? new Date(createdAt || data.createdAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
    : (data.date && data.date.includes('T')
      ? new Date(data.date).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
      : new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }));

  useEffect(() => {
    setData(initialData);
    setPayee(initialData.payee || "");
    setAmount(Math.abs(initialData.amount || 0));
    setIsExpense((initialData.amount || 0) < 0);
    setCategory(initialData.category || "");
  }, [initialData]);

  const toggleAudio = () => {
    if (!audioBlob) return;

    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      return;
    }

    if (!audioRef.current) {
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
    }

    audioRef.current.onended = () => {
      setIsPlaying(false);
    };

    audioRef.current.play();
    setIsPlaying(true);
  };

  // Automatically update backend on change
  const saveChange = async (newPayee: string, newAmount: number, newIsExpense: boolean, newCategory: string) => {
    const finalAmount = newAmount * (newIsExpense ? -1 : 1);

    try {
      const res = await fetch("/api/transaction", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: data.id,
          amount: finalAmount,
          payee: newPayee,
          category: newCategory,
        }),
      });

      if (!res.ok) throw new Error("ویرایش ناموفق بود");

      setData((prev: any) => ({
        ...prev,
        amount: finalAmount,
        payee: newPayee,
        category: newCategory,
      }));

      if (onUpdate) {
        onUpdate();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async () => {
    if (!confirm("آیا از حذف این تراکنش اطمینان دارید؟")) return;

    try {
      const res = await fetch(`/api/transaction?id=${data.id}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("حذف ناموفق بود");

      if (onDelete) {
        onDelete(data.id);
      }
    } catch (err) {
      console.error(err);
      alert("خطا در حذف تراکنش");
    }
  };

  const handlePayeeSubmit = () => {
    saveChange(payee, amount, isExpense, category);
    setActiveField(null);
  };

  const handleAmountSubmit = () => {
    saveChange(payee, amount, isExpense, category);
    setActiveField(null);
  };

  const handleCategoryChange = (newCat: string) => {
    setCategory(newCat);
    saveChange(payee, amount, isExpense, newCat);
    setActiveField(null);
  };

  const handleTypeToggle = () => {
    const nextExpense = !isExpense;
    setIsExpense(nextExpense);
    saveChange(payee, amount, nextExpense, category);
  };

  return (
    <div className="mt-1.5 w-[80%] rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 transition-all text-slate-800 dark:text-slate-200">
      {/* Transcript Header if available and not 'انجام شد' */}
      {transcript && !transcript.includes("انجام شد") && transcript.trim() !== "" && (
        <div className="mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <p className="text-slate-500 italic font-medium">
            <Mic className="inline-block me-2 w-4"/>
            «{transcript}»
          </p>
        </div>
      )}

      <div className="flex items-start justify-between gap-3">
        {/* Left side: Title & Details */}
        <div className="flex items-start gap-2 flex-1 min-w-0">
          {data.success === false && (
            <div className="mt-0.5 shrink-0">
              <AlertCircle className="h-4 w-4 text-red-500" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            {/* Title / Payee inline edit */}
            {activeField === "payee" ? (
              <div className="flex items-center gap-1.5 w-full">
                <input
                  type="text"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handlePayeeSubmit();
                    if (e.key === "Escape") {
                      setPayee(data.payee || "");
                      setActiveField(null);
                    }
                  }}
                  className="font-semibold text-slate-900 dark:text-slate-100 bg-transparent border-b-2 border-blue-500 focus:outline-none w-full text-sm py-0 px-1"
                />
                <button
                  onClick={handlePayeeSubmit}
                  className="p-1 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setPayee(data.payee || "");
                    setActiveField(null);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <p
                onClick={() => !isDemo && setActiveField("payee")}
                className="font-semibold text-slate-900 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/50 rounded px-1 -mx-1 transition-colors truncate text-sm"
                title="برای ویرایش کلیک کنید"
              >
                {data.payee || "نامشخص"}
              </p>
            )}

            {/* Date and Category */}
            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
              <span>{formattedTime}</span>

              <span className="opacity-40">•</span>
              {activeField === "category" ? (
                <div className="flex items-center gap-1">
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    autoFocus
                    className="bg-transparent border-b-2 border-blue-500 text-[11px] font-normal focus:outline-none p-0 cursor-pointer text-slate-700 dark:text-slate-300"
                  >
                    <option value="">دسته بندی...</option>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    onClick={() => setActiveField(null)}
                    className="p-0.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <span
                  onClick={() => !isDemo && setActiveField("category")}
                  className="cursor-pointer bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/50 px-1.5 py-0.5 rounded text-[10px] font-medium hover:bg-blue-100 transition-colors"
                >
                  {data.category || "بدون دسته"}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right side: Type & Amount */}
        <div className="flex flex-col items-end shrink-0">
          <div className="flex items-center gap-1 font-semibold text-sm">
            {/* Type (+ / -) toggle */}
            <button
              onClick={handleTypeToggle}
              className={`cursor-pointer px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                isExpense ? "text-slate-900 dark:text-slate-100" : "text-emerald-600 dark:text-emerald-400"
              }`}
              title="برای تغییر نوع کلیک کنید"
            >
              {/* {isExpense ? "-" : "+"} */}
            </button>

            {/* Amount input/display */}
            {activeField === "amount" ? (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={amount || ""}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  autoFocus
                  dir="ltr"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAmountSubmit();
                    if (e.key === "Escape") {
                      setAmount(Math.abs(data.amount || 0));
                      setActiveField(null);
                    }
                  }}
                  className="font-semibold text-right bg-transparent border-b-2 border-blue-500 focus:outline-none w-20 text-sm py-0 px-1"
                />
                <button
                  onClick={handleAmountSubmit}
                  className="p-1 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  onClick={() => {
                    setAmount(Math.abs(data.amount || 0));
                    setActiveField(null);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <span
                onClick={() => !isDemo && setActiveField("amount")}
                className={`cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800/50 rounded px-1 -mx-1 transition-colors ${
                  isExpense ? "text-slate-900 dark:text-slate-100" : "text-emerald-600 dark:text-emerald-400"
                }`}
                title="برای تغییر مبلغ کلیک کنید"
              >
                {new Intl.NumberFormat('fa-IR').format(amount)}
              </span>
            )}
          </div>

          <span className="text-[9px] text-slate-400 mr-1 mt-0.5">تومان</span>

          {isDemo && (
            <span className="mt-1 inline-block rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
              نمایشی
            </span>
          )}
        </div>
      </div>

      {/* Action footer: Audio listen, Delete */}
      <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          {audioBlob && (
            <button
              onClick={toggleAudio}
              className={`flex items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                isPlaying
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
              <span>{isPlaying ? "توقف" : "پخش صدا"}</span>
            </button>
          )}
        </div>

        {!isDemo && (
          <button
            onClick={handleDelete}
            className="flex items-center gap-1 text-red-500 hover:text-red-600 dark:text-red-400 p-1 rounded transition-colors"
            title="حذف تراکنش"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>


    </div>
  );
}
