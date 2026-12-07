import { Chat } from "@/components/Chat";

export default function Home() {
  return (
    <main className="flex h-[100dvh] flex-col items-center justify-between p-0 max-w-md mx-auto relative overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="flex-1 w-full overflow-hidden flex flex-col relative bg-white dark:bg-slate-900 shadow-sm">
        <Chat />
      </div>
    </main>
  );
}