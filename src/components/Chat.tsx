"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RecordButton } from "./RecordButton";
import { TransactionCard } from "./TransactionCard";
import { ReportCard } from "./ReportCard";
import { OfflineQueueCard } from "./OfflineQueueCard";
import { get, set } from 'idb-keyval';
import { X, Filter, Plus, Menu, ChevronRight } from "lucide-react";
import { formatCurrency, formatJalaaliDate } from "@/lib/utils";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  audioBlob?: Blob;
  toolResults?: any[];
  isProcessing?: boolean;
  abortController?: AbortController;
};

type OfflineQueueItem = {
  id: string;
  blob: Blob;
  createdAt: number;
};

interface ChatItem {
  id: string;
  name: string;
  balance: number;
}

const CATEGORIES = [
  "هزینه خوراک",
  "هزینه حمل و نقل",
  "هزینه پوشاک",
  "حقوق ماهانه",
  "دریافت بدهی",
  "سایر"
];

export function Chat() {
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [newChatTitle, setNewChatTitle] = useState("");

  const [messages, setMessages] = useState<Message[]>([]);
  const [offlineItems, setOfflineItems] = useState<OfflineQueueItem[]>([]);

  // Filtering states
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "week" | "month">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [volume, setVolume] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const isCancelledRecordingRef = useRef<boolean>(false);
  const prevMessagesCount = useRef(0);

  const activeChat = useMemo(() => {
    return chats.find((c) => c.id === activeChatId) || chats[0] || null;
  }, [chats, activeChatId]);

  // Fetch chats from backend
  const fetchChats = async () => {
    try {
      const res = await fetch("/api/chats");
      if (res.ok) {
        const data = await res.json();
        setChats(data.chats || []);
        if (data.chats && data.chats.length > 0 && !activeChatId) {
          setActiveChatId(data.chats[0].id);
        }
      }
    } catch (err) {
      console.error("Failed to load chats:", err);
    }
  };

  useEffect(() => {
    fetchChats();
  }, []);

  // Load chat history when activeChatId changes
  useEffect(() => {
    if (!activeChatId) return;

    const loadChatHistory = async () => {
      const saved = await get(`messages_${activeChatId}`);
      if (saved && Array.isArray(saved) && saved.length > 0) {
        setMessages(saved);
      } else {
        const chatObj = chats.find((c) => c.id === activeChatId);
        const name = chatObj?.name || "کیف پول";
        setMessages([
          {
            id: `welcome_${activeChatId}`,
            role: "assistant",
            content: `سلام! این گفتگوی «${name}» است. می‌توانید تراکنش‌های مربوط به این بخش را در اینجا ثبت کنید.`,
            createdAt: Date.now(),
          },
        ]);
      }
    };

    loadChatHistory();
  }, [activeChatId]);

  // Persist messages whenever they change
  useEffect(() => {
    if (activeChatId && messages.length > 0) {
      set(`messages_${activeChatId}`, messages);
    }
  }, [messages, activeChatId]);

  // Auto scroll only when new messages arrive
  useEffect(() => {
    if (messages.length > prevMessagesCount.current) {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
    prevMessagesCount.current = messages.length;
  }, [messages, offlineItems]);

  // Load offline queue on mount
  useEffect(() => {
    const loadQueue = async () => {
      const queue: any[] = (await get("offline_queue")) || [];
      const normalizedQueue: OfflineQueueItem[] = queue.map((item, index) => {
        if (item instanceof Blob) {
          return {
            id: `legacy_${Date.now()}_${index}`,
            blob: item,
            createdAt: Date.now(),
          };
        }
        return item;
      });
      setOfflineItems(normalizedQueue);
    };
    loadQueue();
  }, []);

  // Sync offline queue when online
  useEffect(() => {
    const syncOffline = async () => {
      const queue: any[] = (await get("offline_queue")) || [];
      if (!queue || queue.length === 0) return;

      const normalizedQueue: OfflineQueueItem[] = queue.map((item, index) => {
        if (item instanceof Blob) {
          return {
            id: `legacy_${Date.now()}_${index}`,
            blob: item,
            createdAt: Date.now(),
          };
        }
        return item;
      });

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "assistant",
          content: `اینترنت متصل شد! در حال ارسال ${normalizedQueue.length} پیام صوتی ذخیره‌شده...`,
          createdAt: Date.now(),
        },
      ]);

      await set("offline_queue", []);
      setOfflineItems([]);

      for (const item of normalizedQueue) {
        const validBlob =
          item.blob instanceof Blob
            ? item.blob
            : new Blob([item.blob as any], { type: "audio/webm" });
        await handleAudioUpload(validBlob);
      }
    };

    window.addEventListener("online", syncOffline);
    if (typeof window !== "undefined" && navigator.onLine) {
      syncOffline();
    }

    return () => window.removeEventListener("online", syncOffline);
  }, [activeChatId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCreateChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newChatTitle.trim()) return;

    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newChatTitle.trim() }),
      });

      if (res.ok) {
        const newChat = await res.json();
        setChats((prev) => [...prev, newChat]);
        setActiveChatId(newChat.id);
        setNewChatTitle("");
        setIsCreatingChat(false);
        setIsDrawerOpen(false);
      }
    } catch (err) {
      console.error(err);
      alert("خطا در ایجاد گفتگو");
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;

      const updateVolume = () => {
        if (!analyserRef.current) return;
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setVolume(avg / 255);
        rafRef.current = requestAnimationFrame(updateVolume);
      };
      updateVolume();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (audioContextRef.current) {
          audioContextRef.current.close();
        }
        stream.getTracks().forEach((track) => track.stop());
        setVolume(0);

        if (isCancelledRecordingRef.current) {
          isCancelledRecordingRef.current = false;
          audioChunksRef.current = [];
          return;
        }

        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        audioChunksRef.current = [];
        await handleAudioUpload(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Microphone access denied:", err);
      alert("لطفاً دسترسی به میکروفون را فعال کنید.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      isCancelledRecordingRef.current = true;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleAudioUpload = async (rawBlob: Blob) => {
    const abortController = new AbortController();
    const userMsgId = Date.now().toString();

    const audioBlob =
      rawBlob instanceof Blob
        ? rawBlob
        : new Blob([rawBlob as any], { type: "audio/webm" });

    // Instantly add a pending processing message to the chat
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        content: "در حال گوش دادن...",
        createdAt: Date.now(),
        isProcessing: true,
        abortController,
        audioBlob,
      },
    ]);

    try {
      if (!navigator.onLine) {
        const newItem: OfflineQueueItem = {
          id: Date.now().toString(),
          blob: audioBlob,
          createdAt: Date.now(),
        };
        const queue: any[] = (await get("offline_queue")) || [];
        queue.push(newItem);
        await set("offline_queue", queue);
        setOfflineItems(queue);

        // Remove the pending bubble since it's going to the offline queue
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
        return;
      }

      // 1. Transcribe Audio
      const formData = new FormData();
      formData.append("file", audioBlob, "audio.webm");

      const transcribeRes = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
        signal: abortController.signal,
      });

      if (!transcribeRes.ok) throw new Error("خطا در تبدیل صدا به متن");
      const { text } = await transcribeRes.json();

      if (!text) throw new Error("صدایی تشخیص داده نشد");

      // Update bubble to show transcribed text while LLM processes
      setMessages((prev) =>
        prev.map((m) => (m.id === userMsgId ? { ...m, content: text } : m))
      );

      // 2. Process Intent & LLM with accountId
      const processRes = await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, accountId: activeChatId }),
        signal: abortController.signal,
      });

      if (!processRes.ok) {
        const errorData = await processRes.json().catch(() => ({}));
        throw new Error(
          `خطا در پردازش: ${errorData.details || errorData.error || processRes.status}`
        );
      }
      const result = await processRes.json();

      if (result.toolResults && result.toolResults.length > 0) {
        // Unify: Morph the user message into the transaction/report card
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id === userMsgId) {
              return {
                ...m,
                role: "assistant",
                content: text,
                audioBlob: audioBlob,
                toolResults: result.toolResults,
                isProcessing: false,
              };
            }
            return m;
          })
        );
      } else {
        // Plain text response, add normally and un-process user bubble
        let content = result.llm?.message || "با موفقیت پردازش شد.";
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === userMsgId ? { ...m, isProcessing: false } : m
          );
          return [
            ...updated,
            {
              id: (Date.now() + 1).toString(),
              role: "assistant",
              content: content,
              createdAt: Date.now(),
            },
          ];
        });
      }

      // Refresh chats for live balance update
      fetchChats();
    } catch (err: any) {
      if (err.name === "AbortError") {
        console.log("Processing cancelled by user.");
        // Delete user message bubble if aborted
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
        return;
      }

      if (!navigator.onLine) {
        const newItem: OfflineQueueItem = {
          id: Date.now().toString(),
          blob: audioBlob,
          createdAt: Date.now(),
        };
        const queue: any[] = (await get("offline_queue")) || [];
        queue.push(newItem);
        await set("offline_queue", queue);
        setOfflineItems(queue);

        // Remove the pending bubble since it's queued
        setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
        return;
      }

      console.error(err);
      // Turn pending bubble into an error
      setMessages((prev) =>
        prev.map((m) =>
          m.id === userMsgId
            ? { ...m, isProcessing: false, content: `خطا: ${err.message || "مشکلی پیش آمد."}` }
            : m
        )
      );
    }
  };

  const handleDeleteTransaction = (txId: string) => {
    setMessages((prev) =>
      prev.filter((m) => {
        if (!m.toolResults) return true;
        const txRes = m.toolResults.find(
          (tr) => tr.tool === "add_transaction" && tr.result?.data?.id === txId
        );
        return !txRes;
      })
    );
    fetchChats();
  };

  const handleDeleteOfflineItem = async (id: string) => {
    const queue: OfflineQueueItem[] = (await get("offline_queue")) || [];
    const updated = queue.filter((item) => item.id !== id);
    await set("offline_queue", updated);
    setOfflineItems(updated);
  };

  // Date & Category Filter Logic
  const getJalaliDay = (d: Date) => {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { day: "numeric" }).formatToParts(d);
    const dayPart = parts.find((p) => p.type === "day");
    return dayPart ? parseInt(dayPart.value, 10) : 1;
  };

  const filteredMessages = useMemo(() => {
    const now = new Date();
    return messages.filter((msg) => {
      if (msg.id.startsWith("welcome_")) return true;

      // 1. Date Filter
      if (dateFilter !== "all") {
        const txDay = msg.toolResults?.[0]?.result?.data?.date;
        const txDateObj = txDay ? new Date(txDay) : new Date(msg.createdAt);
        txDateObj.setHours(0, 0, 0, 0);
        const msgTime = txDateObj.getTime();

        if (dateFilter === "today") {
          const startOfToday = new Date(now);
          startOfToday.setHours(0, 0, 0, 0);
          if (msgTime < startOfToday.getTime()) return false;
        } else if (dateFilter === "week") {
          const startOfWeek = new Date(now);
          startOfWeek.setHours(0, 0, 0, 0);
          startOfWeek.setDate(now.getDate() - 6);
          if (msgTime < startOfWeek.getTime()) return false;
        } else if (dateFilter === "month") {
          const startOfMonth = new Date(now);
          startOfMonth.setHours(0, 0, 0, 0);
          startOfMonth.setDate(now.getDate() - (getJalaliDay(now) - 1));
          if (msgTime < startOfMonth.getTime()) return false;
        }
      }

      // 2. Category Filter
      if (categoryFilter) {
        const txCat = msg.toolResults?.[0]?.result?.data?.category;
        if (txCat !== categoryFilter) return false;
      }
      return true;
    });
  }, [messages, dateFilter, categoryFilter]);

  const filteredOfflineItems = useMemo(() => {
    if (dateFilter === "all") return offlineItems;
    const now = new Date();

    return offlineItems.filter((item) => {
      const itemDateObj = new Date(item.createdAt);
      itemDateObj.setHours(0, 0, 0, 0);
      const itemTime = itemDateObj.getTime();

      if (dateFilter === "today") {
        const startOfToday = new Date(now);
        startOfToday.setHours(0, 0, 0, 0);
        return itemTime >= startOfToday.getTime();
      } else if (dateFilter === "week") {
        const startOfWeek = new Date(now);
        startOfWeek.setHours(0, 0, 0, 0);
        startOfWeek.setDate(now.getDate() - 6);
        return itemTime >= startOfWeek.getTime();
      } else if (dateFilter === "month") {
        const startOfMonth = new Date(now);
        startOfMonth.setHours(0, 0, 0, 0);
        startOfMonth.setDate(now.getDate() - (getJalaliDay(now) - 1));
        return itemTime >= startOfMonth.getTime();
      }
      return true;
    });
  }, [offlineItems, dateFilter]);

  return (
    <>
      {/* Top App Header with Drawer Trigger */}
      <header className="w-full flex items-center justify-between py-2.5 px-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 z-10 shrink-0">
        <button
          onClick={() => setIsDrawerOpen(true)}
          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-300 transition-colors"
          title="مشاهده گفتگوها"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center">
          <span className="text-xs font-medium text-slate-400">گفتگوی فعال:</span>
          <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
            {activeChat?.name || "حساب‌من"}
          </h1>
        </div>

        <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-300 font-medium text-xs">
          حم
        </div>
      </header>

      {/* Slide-over Drawer for Chat List */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40"
            />

            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 bottom-0 w-72 bg-white dark:bg-slate-900 shadow-2xl z-50 flex flex-col border-l border-slate-100 dark:border-slate-800"
            >
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="font-bold text-base text-slate-900 dark:text-white">
                  گفتگوهای شما
                </h2>
                <button
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Chat list & Add new */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
                {isCreatingChat ? (
                  <form onSubmit={handleCreateChat} className="p-2 border border-blue-200 dark:border-blue-900 rounded-xl space-y-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      عنوان گفتگوی جدید:
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={newChatTitle}
                      onChange={(e) => setNewChatTitle(e.target.value)}
                      placeholder="مثلاً سفر کیش، روزمره..."
                      className="w-full text-xs bg-slate-100 dark:bg-slate-800 border-none rounded-lg p-2 focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-white"
                    />
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsCreatingChat(false)}
                        className="px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                      >
                        انصراف
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
                      >
                        ایجاد
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    onClick={() => setIsCreatingChat(true)}
                    className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-xl border-2 border-dashed border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 text-xs font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ایجاد گفتگوی جدید</span>
                  </button>
                )}

                <div className="space-y-1 pt-2">
                  {chats.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setActiveChatId(c.id);
                        setIsDrawerOpen(false);
                      }}
                      className={`w-full flex items-center justify-between p-3 rounded-xl text-right transition-colors ${
                        c.id === activeChatId
                          ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-bold border border-blue-100 dark:border-blue-900/50"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <div className="truncate flex-1 ml-2">
                        <span className="text-sm block">{c.name}</span>
                      </div>
                      <span
                        className={`text-xs ${
                          c.balance >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-500"
                        }`}
                      >
                        {c.balance < 0 ? "-" : ""}
                        {formatCurrency(c.balance)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Filter Bar */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 text-[11px] shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <Filter className="w-3 h-3 text-slate-400 shrink-0 ml-1" />

          {[
            { id: "all", label: "همه" },
            { id: "today", label: "امروز" },
            { id: "week", label: "این هفته" },
            { id: "month", label: "این ماه" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setDateFilter(item.id as any)}
              className={`px-2 py-0.5 rounded-full transition-colors font-medium shrink-0 ${
                dateFilter === item.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-200/50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pl-1 shrink-0">
          <select
            value={categoryFilter || ""}
            onChange={(e) => setCategoryFilter(e.target.value || null)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-md px-1.5 py-0.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            <option value="">همه دسته‌ها</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Messages area (Scrollable back in time) */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-4 bg-slate-100/60 dark:bg-slate-950/80"
      >
        <AnimatePresence initial={false}>
          {filteredMessages.map((msg, index) => {
            const hasTools = msg.toolResults && msg.toolResults.length > 0;
            const msgDate = formatJalaaliDate(new Date(msg.createdAt).toISOString().split('T')[0]);

            const prevMsg = filteredMessages[index - 1];
            const prevMsgDate = prevMsg ? formatJalaaliDate(new Date(prevMsg.createdAt).toISOString().split('T')[0]) : null;
            const showDateHeader = msgDate !== prevMsgDate;

            return (
              <div key={msg.id} className="w-full flex flex-col">
                {showDateHeader && (
                  <div className="flex justify-center my-4 sticky top-2 z-10">
                    <span className="bg-slate-200/80 dark:bg-slate-800/80 backdrop-blur-md text-slate-700 dark:text-slate-300 text-[10px] font-medium px-2.5 py-1 rounded-full shadow-sm">
                      {msgDate}
                    </span>
                  </div>
                )}
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`flex w-full ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`rounded-2xl ${
                    hasTools
                      ? "w-full min-w-[80%] max-w-full p-0 bg-transparent shadow-none"
                      : "max-w-[85%] px-3.5 py-2.5 shadow-sm"
                  } text-sm leading-relaxed ${
                    !hasTools && msg.role === "user"
                      ? "bg-blue-600 text-white rounded-br-none"
                      : !hasTools
                      ? "bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-200 rounded-bl-none border border-slate-100 dark:border-slate-800"
                      : ""
                  }`}
                >
                  {msg.isProcessing ? (
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin shrink-0" />
                        <span>{msg.content}</span>
                      </div>
                      <button
                        onClick={() => {
                          if (msg.abortController) msg.abortController.abort();
                          setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                        }}
                        className="text-slate-400 hover:text-red-500 transition-colors p-1"
                        title="لغو پردازش"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    !hasTools && <p>{msg.content}</p>
                  )}

                  {/* Render Rich Cards for Tool Results */}
                  {msg.toolResults?.map((res, i) => (
                    <div key={i} className="w-full">
                      {res.tool === "add_transaction" && res.result?.data && (
                        <TransactionCard
                          data={res.result.data}
                          createdAt={msg.createdAt}
                          transcript={msg.content}
                          audioBlob={msg.audioBlob}
                          onDelete={handleDeleteTransaction}
                          onUpdate={fetchChats}
                        />
                      )}
                      {res.tool === "get_financial_report" && res.result?.data && (
                        <ReportCard data={res.result.data} />
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
              </div>
            );
          })}

          {/* Render Offline Queue Items */}
          {filteredOfflineItems.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="w-full"
            >
              <OfflineQueueCard item={item} onDelete={handleDeleteOfflineItem} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Bottom Bar: Live Balance beside Record Button (Compact) */}
      <div className="border-t border-slate-100 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur pb-3 pt-1 px-3 shrink-0">
        <div className="grid grid-cols-3 items-center w-full">
          {/* Live Balance of Current Chat (Column 1 - Right side in RTL) */}
          <div className="flex flex-col text-right pr-1">
            <span className="text-[10px] text-slate-400 font-medium">
              تراز این گفتگو:
            </span>
            <span
              className={`text-xs font-bold ${
                (activeChat?.balance || 0) >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-500"
              }`}
            >
              {(activeChat?.balance || 0) < 0 ? "-" : ""}
              {formatCurrency(activeChat?.balance || 0)}
            </span>
          </div>

          {/* Record Button (Column 2 - Middle) */}
          <div className="flex justify-center">
            <RecordButton
              isRecording={isRecording}
              volume={volume}
              onStart={startRecording}
              onStop={stopRecording}
              onCancelRecord={cancelRecording}
            />
          </div>

          {/* Spacer Column 3 */}
          <div className="w-full" />
        </div>
      </div>
    </>
  );
}
