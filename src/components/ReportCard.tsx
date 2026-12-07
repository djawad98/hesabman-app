import { motion } from "framer-motion";
import { formatCurrency } from "@/lib/utils";

export function ReportCard({ data }: { data: any }) {
  if (!data) return null;

  const totalSpent = Math.abs(data.totalSpent || 0);
  const totalIncome = data.totalIncome || 0;
  const balance = data.balance !== undefined ? data.balance : (totalIncome - totalSpent);
  const categories = data.categories || [];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="bg-slate-50 p-4 dark:bg-slate-800/50">
        <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">
          خلاصه ({data.period || "دوره"})
        </h3>
        <div className="mt-2 grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">مجموع هزینه‌ها</p>
            <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {formatCurrency(totalSpent)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">درآمد</p>
            <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(totalIncome)}
            </p>
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">موجودی (تراز)</p>
          <p className={`text-2xl font-bold ${balance >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"}`}>
            {balance < 0 ? "-" : ""}{formatCurrency(Math.abs(balance))}
          </p>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            بیشترین هزینه‌ها
          </h4>
          <div className="space-y-3">
            {categories.slice(0, 5).map((cat: any, i: number) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="text-slate-700 dark:text-slate-300">
                  {cat.name}
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(Math.abs(cat.amount))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
