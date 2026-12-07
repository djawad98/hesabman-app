import { useState, useRef, useEffect } from "react";
import { Play, Square, Trash2, WifiOff } from "lucide-react";
import { formatJalaaliDate } from "@/lib/utils";

interface OfflineQueueCardProps {
  item: {
    id: string;
    blob: Blob;
    createdAt: number;
  };
  onDelete: (id: string) => void;
}

export function OfflineQueueCard({ item, onDelete }: OfflineQueueCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Auto-cleanup audio URL
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, []);

  const toggleAudio = () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      return;
    }

    if (!audioRef.current) {
      const audioUrl = URL.createObjectURL(item.blob);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
    }

    audioRef.current.onended = () => {
      setIsPlaying(false);
    };

    audioRef.current.play();
    setIsPlaying(true);
  };

  const formattedTime = new Date(item.createdAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="w-full flex justify-end">
      <div className="max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed shadow-sm bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 rounded-br-none border-2 border-orange-200 dark:border-orange-900/50 relative overflow-hidden">
        {/* Striped offline background effect */}
        <div className="absolute inset-0 opacity-5 dark:opacity-[0.02] pointer-events-none" style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, #000 10px, #000 20px)' }} />

        <div className="flex items-center gap-2 mb-2 relative z-10">
          <WifiOff className="w-4 h-4 text-orange-500" />
          <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">در انتظار اینترنت برای ارسال...</span>
        </div>

        <div className="flex items-center justify-between gap-4 mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 relative z-10">
          <div className="flex items-center gap-2">
            <button
              onClick={toggleAudio}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors text-sm font-medium ${
                isPlaying
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
                  : "bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
              }`}
            >
              {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? "توقف" : "پخش صدا"}</span>
            </button>
            <span className="text-[10px] text-slate-400 font-mono" dir="ltr">{formattedTime}</span>
          </div>

          <button
            onClick={() => onDelete(item.id)}
            className="flex items-center gap-1 text-red-500 hover:text-red-600 dark:text-red-400 p-2 bg-red-50 dark:bg-red-950/30 rounded-lg transition-colors"
            title="حذف"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
