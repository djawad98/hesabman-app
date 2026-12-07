"use client";

import { motion } from "framer-motion";
import { Mic, Square, Trash2 } from "lucide-react";

interface RecordButtonProps {
  isRecording: boolean;
  onStart: () => void;
  onStop: () => void;
  onCancelRecord?: () => void;
  volume?: number;
}

export function RecordButton({
  isRecording,
  onStart,
  onStop,
  onCancelRecord,
  volume = 0,
}: RecordButtonProps) {
  const scale = 1 + Math.min(volume * 2, 0.5);

  const handleClick = () => {
    if (isRecording) {
      onStop();
    } else {
      onStart();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center py-2 relative">
      <div className="relative flex items-center justify-center h-20 w-full">
        {/* Cancel button during recording */}
        {isRecording && onCancelRecord && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={onCancelRecord}
            className="absolute -left-10 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-red-50 hover:text-red-500 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400 shadow-sm transition-colors"
            title="لغو ضبط"
          >
            <Trash2 className="h-4 w-4" />
          </motion.button>
        )}

        {/* Pulsing rings for recording state */}
        <div className="relative flex items-center justify-center h-20 w-20">
          {isRecording && (
            <>
              <motion.div
                className="absolute inset-0 rounded-full bg-red-500/20"
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.3, 0.1, 0.3],
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <motion.div
                className="absolute inset-2 rounded-full bg-red-500/30"
                animate={{ scale }}
                transition={{ type: "spring", bounce: 0, duration: 0.1 }}
              />
            </>
          )}

          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={handleClick}
            className={`
              relative z-10 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-colors
              ${
                isRecording
                  ? "bg-red-500 text-white shadow-red-500/40 hover:bg-red-600"
                  : "bg-blue-600 text-white shadow-blue-600/40 hover:bg-blue-700"
              }
            `}
          >
            {isRecording ? (
              <Square className="h-5 w-5 fill-current" />
            ) : (
              <Mic className="h-6 w-6" />
            )}
          </motion.button>
        </div>
      </div>

      <p className="mt-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium text-center whitespace-nowrap">
        {isRecording
          ? "برای توقف ضربه بزنید"
          : "برای ضبط ضربه بزنید"}
      </p>
    </div>
  );
}
