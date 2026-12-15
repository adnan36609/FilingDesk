"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  SidebarPane,
  type ChatThreadItem,
  type FilingDocumentItem,
} from "@/components/sidebar-pane";
import { ChatPane, type WorkstationMessage } from "@/components/chat-pane";
import { SourceDrawer } from "@/components/source-drawer";
import { CommandPalette } from "@/components/command-palette";
import type {
  CitationSnapshot,
  RetrievalTraceSnapshot,
  StreamEvent,
} from "@/types/rag";
import { deriveThreadTitle, isDefaultThreadTitle } from "@/lib/thread-title";

function dedupeMessages(items: WorkstationMessage[]): WorkstationMessage[] {
  const seen = new Set<string>();
  const result: WorkstationMessage[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

function FilingDeskWorkstationPageInner() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState("Demo Analyst");
  const [userRole, setUserRole] = useState("Senior Equity Analyst");
  const [isDemoActive, setIsDemoActive] = useState(true);

  const [chats, setChats] = useState<ChatThreadItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WorkstationMessage[]>([]);
  const [documents, setDocuments] = useState<FilingDocumentItem[]>([]);

  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);

  const [activeCitation, setActiveCitation] = useState<CitationSnapshot | null>(null);
  const [activeTrace, setActiveTrace] = useState<RetrievalTraceSnapshot | null>(null);

  // Resizable pane widths + Command Palette + Dark/Light Theme
  const [sidebarWidth, setSidebarWidth] = useState(288);
  const [drawerWidth, setDrawerWidth] = useState(384);
  const [commandOpen, setCommandOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const savedTheme = window.localStorage.getItem("filingdesk-theme");
    if (savedTheme === "dark") return true;
    if (savedTheme === "light") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });
  const messageFetchSeqRef = useRef(0);
  const messagesCacheRef = useRef(new Map<string, WorkstationMessage[]>());
  const activeAbortRef = useRef<AbortController | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  const paramTicker = searchParams.get("ticker");
  const paramPrompt = searchParams.get("prompt");
  const autoPromptSentRef = useRef(false);
  const paramTickerAppliedRef = useRef(false);
  const sendPromptRef = useRef<(prompt: string) => Promise<void>>(async () => undefined);

  // Auto-select ticker from ?ticker= quick-launch param
  useEffect(() => {
    if (!paramTicker || paramTickerAppliedRef.current) return;
    paramTickerAppliedRef.current = true;
    setSelectedTicker(paramTicker.toUpperCase());
  }, [paramTicker]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      window.localStorage.setItem("filingdesk-theme", next ? "dark" : "light");
      return next;
    });
  }, []);

  const startResizeSidebar = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = sidebarWidth;
      const onMove = (ev: MouseEvent) => {
        const next = Math.min(420, Math.max(230, startW + (ev.clientX - startX)));
        setSidebarWidth(next);
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [sidebarWidth]
  );

  const startResizeDrawer = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = drawerWidth;
      const onMove = (ev: MouseEvent) => {
        const next = Math.min(560, Math.max(320, startW - (ev.clientX - startX)));
        setDrawerWidth(next);
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [drawerWidth]
  );

  const syncTraceFromMessages = useCallback((list: WorkstationMessage[]) => {
    const lastAssistant = [...list]
      .reverse()
      .find((m) => m.role === "assistant" && m.retrievalTrace);
    if (lastAssistant?.retrievalTrace) {
      setActiveTrace(lastAssistant.retrievalTrace);
    } else {
      setActiveTrace(null);
    }
  }, []);

  const loadMessagesForChat = useCallback(
    async (chatId: string, showSkeleton = false) => {
      const seq = ++messageFetchSeqRef.current;
      const cached = messagesCacheRef.current.get(chatId);
      if (cached) {
        setMessages(cached);
        syncTraceFromMessages(cached);
      } else if (showSkeleton) {
        setIsLoadingMessages(true);
      }
      try {
        const res = await fetch(
          `/api/chats?chatId=${encodeURIComponent(chatId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (seq !== messageFetchSeqRef.current) return;

        const nextMessages = dedupeMessages(data.messages ?? []);
        messagesCacheRef.current.set(chatId, nextMessages);
        setMessages(nextMessages);
        syncTraceFromMessages(nextMessages);
      } catch {
        // Ignore transient network errors on background sync
      } finally {
        if (seq === messageFetchSeqRef.current) {
          setIsLoadingMessages(false);
        }
      }
    },
    [syncTraceFromMessages]
  );

  const refreshWorkspaceData = useCallback(async () => {
    const seq = ++messageFetchSeqRef.current;
    setIsLoadingWorkspace(true);
    try {
      const [chatsRes, docsRes] = await Promise.all([
        fetch("/api/chats", { cache: "no-store" }),
        fetch("/api/documents", { cache: "no-store" }),
      ]);

      if (seq !== messageFetchSeqRef.current) return;

      let loadedChats: ChatThreadItem[] = [];
      if (chatsRes.ok) {
        const chatData = await chatsRes.json();
        if (chatData.user) {
          setUserId(chatData.user.id);
          setUserName(chatData.user.name);
          setUserRole(chatData.user.role);
          setIsDemoActive(Boolean(chatData.user.isDemo));
        }
        loadedChats = chatData.chats ?? [];
        setChats(loadedChats);
      }

      if (docsRes.ok) {
        const docData = await docsRes.json();
        setDocuments(docData.documents ?? []);
      }

      if (loadedChats.length > 0) {
        const firstId = loadedChats[0].id;
        setActiveChatId(firstId);
        await loadMessagesForChat(firstId, true);
      } else {
        setActiveChatId(null);
        setMessages([]);
        setActiveTrace(null);
      }
    } catch {
      // Ignore transient refresh errors
    } finally {
      if (seq === messageFetchSeqRef.current) {
        setIsLoadingWorkspace(false);
      }
    }
  }, [loadMessagesForChat]);

  useEffect(() => {
    window.scrollTo(0, 0);

    let cancelled = false;
    const seq = ++messageFetchSeqRef.current;

    async function initWorkspace() {
      setIsLoadingWorkspace(true);
      try {
        const [chatsRes, docsRes] = await Promise.all([
          fetch("/api/chats", { cache: "no-store" }),
          fetch("/api/documents", { cache: "no-store" }),
        ]);

        if (cancelled || seq !== messageFetchSeqRef.current) return;

        let loadedChats: ChatThreadItem[] = [];
        if (chatsRes.ok) {
          const chatData = await chatsRes.json();
          if (cancelled || seq !== messageFetchSeqRef.current) return;
          if (chatData.user) {
            setUserId(chatData.user.id);
            setUserName(chatData.user.name);
            setUserRole(chatData.user.role);
            setIsDemoActive(Boolean(chatData.user.isDemo));
          }
          loadedChats = chatData.chats ?? [];
          setChats(loadedChats);
        }

        if (docsRes.ok) {
          const docData = await docsRes.json();
          if (cancelled || seq !== messageFetchSeqRef.current) return;
          setDocuments(docData.documents ?? []);
        }

        setIsLoadingWorkspace(false);

        if (loadedChats.length > 0) {
          const firstId = loadedChats[0].id;
          setActiveChatId(firstId);
          setIsLoadingMessages(true);
          const msgRes = await fetch(
            `/api/chats?chatId=${encodeURIComponent(firstId)}`,
            { cache: "no-store" }
          );
          if (cancelled || seq !== messageFetchSeqRef.current || !msgRes.ok) return;
          const msgData = await msgRes.json();
          if (cancelled || seq !== messageFetchSeqRef.current) return;

          const nextMessages = dedupeMessages(msgData.messages ?? []);
          messagesCacheRef.current.set(firstId, nextMessages);
          setMessages(nextMessages);
          syncTraceFromMessages(nextMessages);
        } else {
          setActiveChatId(null);
          setMessages([]);
          setActiveTrace(null);
        }
      } catch {
        // Ignore transient initial load errors
      } finally {
        if (!cancelled && seq === messageFetchSeqRef.current) {
          setIsLoadingWorkspace(false);
          setIsLoadingMessages(false);
        }
      }
    }

    void initWorkspace();

    return () => {
      cancelled = true;
      activeAbortRef.current?.abort();
    };
  }, [syncTraceFromMessages]);

  const availableTickers = useMemo(() => {
    const set = new Set(documents.map((d) => d.ticker.toUpperCase()));
    return [...set].sort();
  }, [documents]);

  const availableYears = useMemo(() => {
    const set = new Set(documents.map((d) => d.fiscalYear));
    return [...set].sort((a, b) => b - a);
  }, [documents]);

  const handleActivateDemo = async () => {
    await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "demo" }),
    });
    setIsDemoActive(true);
    setActiveCitation(null);
    await refreshWorkspaceData();
  };

  const handleCreateChat = async () => {
    if (isStreaming) return;
    const res = await fetch("/api/chats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filterTicker: selectedTicker,
        filterFiscalYear: selectedYear,
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const created: ChatThreadItem = data.chat;
    messageFetchSeqRef.current += 1;
    setChats((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
    setActiveChatId(created.id);
    setMessages([]);
    setActiveCitation(null);
    setActiveTrace(null);
  };

  const handleSelectChat = async (chatId: string) => {
    if (isStreaming || chatId === activeChatId) return;
    setActiveChatId(chatId);
    setActiveCitation(null);
    await loadMessagesForChat(chatId, true);
  };

  const handleDeleteChat = async (chatId: string) => {
    if (isStreaming) return;
    const res = await fetch(`/api/chats?chatId=${encodeURIComponent(chatId)}`, {
      method: "DELETE",
    });
    if (!res.ok) return;

    const remaining = chats.filter((c) => c.id !== chatId);
    messagesCacheRef.current.delete(chatId);
    setChats(remaining);

    if (activeChatId === chatId) {
      const next = remaining[0] ?? null;
      setActiveChatId(next ? next.id : null);
      setMessages([]);
      setActiveCitation(null);
      setActiveTrace(null);
      if (next) {
        await loadMessagesForChat(next.id, true);
      }
    }
  };

  const handleExportChat = () => {
    if (messages.length === 0) return;
    const activeThread = chats.find((c) => c.id === activeChatId);
    const title = activeThread?.title || "FilingDesk Analysis";
    const lines = [`# ${title}`, ""];
    for (const m of messages) {
      lines.push(m.role === "user" ? `## Analyst Query` : `## FilingDesk Response`);
      lines.push(m.content);
      if (m.citations && m.citations.length > 0) {
        lines.push("");
        lines.push("**Sources:**");
        for (const c of m.citations) {
          lines.push(
            `- [${c.citationNumber}] ${c.ticker} FY${c.fiscalYear} (${c.itemSection}, Chunk #${c.chunkIndex})`
          );
        }
      }
      lines.push("");
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "filingdesk-thread"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectCitation = (citation: CitationSnapshot) => {
    setActiveCitation(citation);
    const parentMsg = [...messages]
      .reverse()
      .find((m) =>
        m.citations?.some(
          (c) =>
            c.chunkId === citation.chunkId &&
            c.citationNumber === citation.citationNumber
        )
      );
    if (parentMsg?.retrievalTrace) {
      setActiveTrace(parentMsg.retrievalTrace);
    }
  };

  const handleSendPrompt = useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed || isStreaming) return;

      // First prompt in a placeholder-titled thread: derive a meaningful
      // title optimistically and persist it via PATCH /api/chats (awaited,
      // so the sidebar reflects the server-returned thread immediately).
      if (activeChatId) {
        const activeThread = chats.find((c) => c.id === activeChatId);
        if (activeThread && isDefaultThreadTitle(activeThread.title)) {
          const title = deriveThreadTitle(trimmed);
          setChats((prev) =>
            prev.map((c) => (c.id === activeChatId ? { ...c, title } : c))
          );
          try {
            const patchRes = await fetch("/api/chats", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chatId: activeChatId, title }),
            });
            if (patchRes.ok) {
              const patchData = await patchRes.json();
              if (patchData.chat) {
                setChats((prev) =>
                  prev.map((c) =>
                    c.id === patchData.chat.id ? patchData.chat : c
                  )
                );
              }
            }
          } catch {
            // Optimistic title stays; /api/chat also derives server-side.
          }
        }
      }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    messageFetchSeqRef.current += 1;

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tempUserId = `temp-user-${runId}`;
    const tempAssistantId = `temp-assistant-${runId}`;

    setMessages((prev) =>
      dedupeMessages([
        ...prev,
        { id: tempUserId, role: "user", content: trimmed },
        {
          id: tempAssistantId,
          role: "assistant",
          content: "",
          insufficientEvidence: false,
          citations: [],
          retrievalTrace: null,
        },
      ])
    );

    setIsStreaming(true);
    setStatusLabel("Retrieving hybrid chunks...");
    setActiveCitation(null);

    let latestCitations: CitationSnapshot[] = [];
    let latestTrace: RetrievalTraceSnapshot | null = null;
    let accumulatedText = "";
    let isRefusal = false;
    let resolvedChatId = activeChatId;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          chatId: activeChatId,
          userId,
          query: trimmed,
          ticker: selectedTicker,
          fiscalYear: selectedYear,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Chat request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;

          if (event.type === "status" && event.message) {
            setStatusLabel(event.message);
          } else if (event.type === "citations") {
            latestCitations = event.citations ?? [];
            latestTrace = event.trace ?? null;
            if (typeof event.insufficientEvidence === "boolean") {
              isRefusal = event.insufficientEvidence;
            }
            if (latestTrace) setActiveTrace(latestTrace);

            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                    ...m,
                    citations: latestCitations,
                    retrievalTrace: latestTrace,
                    insufficientEvidence: isRefusal,
                  }
                  : m
              )
            );
          } else if (event.type === "token" && event.delta) {
            accumulatedText += event.delta;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: accumulatedText } : m
              )
            );
          } else if (event.type === "done") {
            if (event.chatId) resolvedChatId = event.chatId;
            if (typeof event.finalText === "string") {
              accumulatedText = event.finalText;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, content: accumulatedText } : m
                )
              );
            }
            if (event.citations) latestCitations = event.citations;
            if (event.trace) latestTrace = event.trace;
            if (typeof event.insufficientEvidence === "boolean") {
              isRefusal = event.insufficientEvidence;
            }
          } else if (event.type === "error") {
            throw new Error(event.message || "Streaming error");
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId
            ? {
              ...m,
              content: accumulatedText,
              insufficientEvidence: isRefusal,
              citations: latestCitations,
              retrievalTrace: latestTrace,
            }
            : m
        )
      );

      if (latestCitations.length > 0 && !isRefusal) {
        setActiveCitation(latestCitations[0]);
      }

      if (resolvedChatId) {
        setActiveChatId(resolvedChatId);
        await loadMessagesForChat(resolvedChatId, false);
      }

      const chatsRes = await fetch("/api/chats", { cache: "no-store" });
      if (chatsRes.ok) {
        const chatData = await chatsRes.json();
        const fetchedChats: ChatThreadItem[] = chatData.chats ?? [];
        setChats(
          fetchedChats.map((c) =>
            c.id === resolvedChatId && isDefaultThreadTitle(c.title)
              ? { ...c, title: deriveThreadTitle(trimmed) }
              : c
          )
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
      // Never render raw internal diagnostics (driver errors, SQL, UUIDs,
      // provider payloads) — show a clean, user-safe failure message.
      // Server-side details are logged in the API route.
      void err;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId
            ? {
              ...m,
              content:
                "Something went wrong while answering. Please try again.",
              insufficientEvidence: true,
              citations: [],
            }
            : m
        )
      );
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setIsStreaming(false);
      setStatusLabel(null);
    }
    },
    [activeChatId, userId, selectedTicker, selectedYear, isStreaming, loadMessagesForChat, chats]
  );

  // Keep a stable ref to handleSendPrompt so the auto-launch effect below can
  // depend only on launch params, not on the send function identity.
  useEffect(() => {
    sendPromptRef.current = handleSendPrompt;
  }, [handleSendPrompt]);

  // Auto-send prompt from ?prompt= quick-launch param once workspace is ready
  useEffect(() => {
    if (!paramPrompt || autoPromptSentRef.current) return;
    if (isLoadingWorkspace || !userId) return;
    autoPromptSentRef.current = true;
    queueMicrotask(() => {
      void sendPromptRef.current(paramPrompt);
    });
  }, [paramPrompt, isLoadingWorkspace, userId]);

  return (
    <main className="flex h-dvh w-full max-w-full overflow-hidden bg-background text-foreground">
      <SidebarPane
        userName={userName}
        userRole={userRole}
        isDemoActive={isDemoActive}
        onActivateDemo={handleActivateDemo}
        chats={chats}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onCreateChat={handleCreateChat}
        onDeleteChat={handleDeleteChat}
        documents={documents}
        selectedTicker={selectedTicker}
        onSelectTickerBadge={(ticker) =>
          setSelectedTicker((prev) => (prev === ticker ? null : ticker))
        }
        isLoadingWorkspace={isLoadingWorkspace}
        widthPx={sidebarWidth}
      />

      {/* Left Resize Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onMouseDown={startResizeSidebar}
        className="group relative hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-primary/40 md:block"
      >
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border group-hover:bg-primary" />
      </div>

      <ChatPane
        messages={messages}
        isLoadingMessages={isLoadingMessages}
        isStreaming={isStreaming}
        statusLabel={statusLabel}
        availableTickers={availableTickers}
        availableYears={availableYears}
        selectedTicker={selectedTicker}
        selectedYear={selectedYear}
        onChangeTicker={setSelectedTicker}
        onChangeYear={setSelectedYear}
        onSendPrompt={handleSendPrompt}
        activeCitation={activeCitation}
        onSelectCitation={handleSelectCitation}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onExportChat={handleExportChat}
        canExport={messages.length > 0}
      />

      {/* Right Resize Handle (when SourceDrawer is open) */}
      {activeCitation && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize source drawer"
          onMouseDown={startResizeDrawer}
          className="group relative hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-primary/40 lg:block"
        >
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border group-hover:bg-primary" />
        </div>
      )}

      <SourceDrawer
        citation={activeCitation}
        trace={activeTrace}
        onClose={() => setActiveCitation(null)}
        widthPx={drawerWidth}
      />

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        availableTickers={availableTickers}
        availableYears={availableYears}
        selectedTicker={selectedTicker}
        selectedYear={selectedYear}
        onSelectTicker={setSelectedTicker}
        onSelectYear={setSelectedYear}
        onCreateChat={handleCreateChat}
        onExportChat={handleExportChat}
        canExport={messages.length > 0}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        navigateTo={(href) => router.push(href)}
      />
    </main>
  );
}

export default function FilingDeskWorkstationPage() {
  return (
    <Suspense fallback={null}>
      <FilingDeskWorkstationPageInner />
    </Suspense>
  );
}