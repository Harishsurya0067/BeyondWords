"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
  Clock,
  MessageSquareText,
  Download,
  LogOut,
  Search,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Save,
  Plus,
  ExternalLink,
  Loader2,
  Heart,
  Pencil,
  Trash2,
  Check,
  X,
  Music2,
  Upload,
  Image as ImageIcon,
} from "lucide-react";
import { MUSIC_STAGE_ORDER, type MusicStage } from "@/lib/audio/audioConfig";
import { DEFAULT_ACCESS_WINDOW, formatTime12h } from "@/lib/config";
import type {
  AccessWindowConfigDTO,
  AdminSessionDetailDTO,
  AdminStatsDTO,
  ClosingConfigDTO,
  PhotoDTO,
  QuestionTypeDTO,
} from "@/lib/types";

interface AdminQuestionRow {
  id: string;
  order: number;
  slug: string;
  text: string;
  type: QuestionTypeDTO;
  isActive: boolean;
}

interface AdminDashboardClientProps {
  admin: {
    id: string;
    email: string;
    name: string;
  };
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(d);
}

export function AdminDashboardClient({ admin }: AdminDashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"sessions" | "answers" | "settings" | "songs" | "photos">("sessions");

  const [stats, setStats] = useState<AdminStatsDTO | null>(null);
  const [sessions, setSessions] = useState<AdminSessionDetailDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "incomplete">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "YES_NO" | "OPEN_ENDED">("all");
  const [expandedSessionIds, setExpandedSessionIds] = useState<Set<string>>(new Set());

  // Settings & Questions state
  const [closing, setClosing] = useState<ClosingConfigDTO>({
    title: "",
    message: "",
    signature: "",
  });
  const [accessWindow, setAccessWindow] = useState<AccessWindowConfigDTO>(DEFAULT_ACCESS_WINDOW);
  const [timingSaving, setTimingSaving] = useState(false);
  const [timingNotice, setTimingNotice] = useState<string | null>(null);
  const [questions, setQuestions] = useState<AdminQuestionRow[]>([]);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionType, setNewQuestionType] = useState<QuestionTypeDTO>("OPEN_ENDED");
  const [addingQuestion, setAddingQuestion] = useState(false);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editQuestionText, setEditQuestionText] = useState("");
  const [editQuestionType, setEditQuestionType] = useState<QuestionTypeDTO>("YES_NO");
  const [savingEdit, setSavingEdit] = useState(false);
  const [questionNotice, setQuestionNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Background Songs state
  const [availableSongs, setAvailableSongs] = useState<
    Array<{ name: string; url: string; source: "custom" | "builtin" }>
  >([]);
  const [musicMap, setMusicMap] = useState<Record<string, string>>({});
  const [uploadingSong, setUploadingSong] = useState(false);
  const [savingMusicMap, setSavingMusicMap] = useState(false);
  const [songNotice, setSongNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  // Photos state
  const [photos, setPhotos] = useState<PhotoDTO[]>([]);
  const [photoCaption, setPhotoCaption] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (typeFilter !== "all") params.set("type", typeFilter);

      const res = await fetch(`/api/admin/sessions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to load sessions.");
        setLoading(false);
        return;
      }
      setStats(data.stats);
      setSessions(data.sessions);
    } catch {
      setError("Network error while loading sessions.");
    } finally {
      setLoading(false);
    }
  }, [router, searchQuery, statusFilter, typeFilter]);

  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/config", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setClosing(data.closing);
      if (data.accessWindow) {
        setAccessWindow(data.accessWindow);
      }
      setQuestions(data.questions);
    } catch {
      // handled silently until user opens settings
    }
  }, [router]);

  const fetchSongs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/audio", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setAvailableSongs(data.songs || []);
      setMusicMap(data.musicMap || {});
    } catch {
      // ignore
    }
  }, []);

  const fetchPhotos = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/photos", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setPhotos(data.photos || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  useEffect(() => {
    fetchConfig();
    fetchSongs();
    fetchPhotos();
  }, [fetchConfig, fetchSongs, fetchPhotos]);

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploadingPhoto(true);
    setPhotoNotice(null);
    let uploadedCount = 0;
    let lastError: string | null = null;
    try {
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        if (photoCaption.trim()) {
          form.append("caption", photoCaption.trim());
        }
        const res = await fetch("/api/admin/photos", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) {
          lastError = data?.error || `Failed to upload "${file.name}".`;
        } else {
          uploadedCount++;
        }
      }
      if (uploadedCount > 0) {
        setPhotoCaption("");
        await fetchPhotos();
        setPhotoNotice({
          text:
            uploadedCount === 1
              ? "Uploaded 1 photo. It will appear in the Final Surprise!"
              : `Uploaded ${uploadedCount} photos. They will appear as sliding images in the Final Surprise!`,
        });
      } else if (lastError) {
        setPhotoNotice({ text: lastError, isError: true });
      }
    } catch {
      setPhotoNotice({ text: "Network error while uploading photos.", isError: true });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async (photo: PhotoDTO) => {
    setPhotoNotice(null);
    const res = await fetch(`/api/admin/photos?id=${encodeURIComponent(photo.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPhotoNotice({ text: `Deleted "${photo.name}".` });
      await fetchPhotos();
    } else {
      setPhotoNotice({ text: "Failed to delete photo.", isError: true });
    }
  };

  const flattenedAnswers = useMemo(() => {
    return sessions
      .flatMap((s) =>
        s.answers.map((a) => ({
          ...a,
          sessionCompleted: s.isCompleted,
        }))
      )
      .sort(
        (a, b) =>
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
  }, [sessions]);

  const toggleExpand = (sessionId: string) => {
    setExpandedSessionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  };

  const handleSaveClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsNotice(null);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(closing),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsNotice(data?.error || "Failed to save closing message.");
      } else {
        setClosing(data.closing);
        setSettingsNotice("Closing message updated.");
      }
    } catch {
      setSettingsNotice("Network error while saving.");
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleSaveAccessWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    setTimingSaving(true);
    setTimingNotice(null);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessWindow }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTimingNotice(data?.error || "Failed to save access timing.");
      } else {
        if (data.accessWindow) setAccessWindow(data.accessWindow);
        setTimingNotice("Access timing saved and active immediately!");
      }
    } catch {
      setTimingNotice("Network error while saving timing.");
    } finally {
      setTimingSaving(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    setAddingQuestion(true);
    setSettingsNotice(null);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: newQuestionText.trim(),
          type: newQuestionType,
        }),
      });
      if (res.ok) {
        setNewQuestionText("");
        await fetchConfig();
        setSettingsNotice("Question added.");
      }
    } finally {
      setAddingQuestion(false);
    }
  };

  const handleToggleQuestionActive = async (q: AdminQuestionRow) => {
    setQuestionNotice(null);
    await fetch("/api/admin/questions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: q.id, isActive: !q.isActive }),
    });
    fetchConfig();
  };

  const startEditQuestion = (q: AdminQuestionRow) => {
    setQuestionNotice(null);
    setEditingQuestionId(q.id);
    setEditQuestionText(q.text);
    setEditQuestionType(q.type);
  };

  const handleSaveEditQuestion = async (id: string) => {
    if (!editQuestionText.trim()) return;
    setSavingEdit(true);
    setQuestionNotice(null);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          text: editQuestionText.trim(),
          type: editQuestionType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuestionNotice({ text: data?.error || "Failed to update question.", isError: true });
      } else {
        setEditingQuestionId(null);
        setQuestionNotice({ text: "Question updated." });
        await fetchConfig();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteQuestion = async (q: AdminQuestionRow) => {
    setQuestionNotice(null);
    const res = await fetch(`/api/admin/questions?id=${encodeURIComponent(q.id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setQuestionNotice({ text: data?.error || "Could not delete question.", isError: true });
    } else {
      setQuestionNotice({ text: "Question deleted." });
      await fetchConfig();
    }
  };

  const handleUploadSong = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingSong(true);
    setSongNotice(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/admin/audio", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setSongNotice({ text: data?.error || "Upload failed.", isError: true });
      } else {
        setSongNotice({ text: `Uploaded "${data.song.name}". Assign it to any stage below and save.` });
        await fetchSongs();
      }
    } catch {
      setSongNotice({ text: "Network error while uploading song.", isError: true });
    } finally {
      setUploadingSong(false);
    }
  };

  const handleDeleteCustomSong = async (name: string) => {
    setSongNotice(null);
    const res = await fetch(`/api/admin/audio?name=${encodeURIComponent(name)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSongNotice({ text: `Deleted "${name}".` });
      await fetchSongs();
    }
  };

  const handleApplyAllStages = (url: string) => {
    if (!url) return;
    const next: Record<string, string> = {};
    for (const s of MUSIC_STAGE_ORDER) {
      next[s.id] = url;
    }
    setMusicMap(next);
  };

  const handleSaveMusicMap = async () => {
    setSavingMusicMap(true);
    setSongNotice(null);
    try {
      const res = await fetch("/api/admin/audio", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ musicMap }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSongNotice({ text: data?.error || "Failed to save song mapping.", isError: true });
      } else {
        setMusicMap(data.musicMap);
        setSongNotice({ text: "Background songs saved! Visitors will hear your chosen songs." });
      }
    } catch {
      setSongNotice({ text: "Network error while saving song mapping.", isError: true });
    } finally {
      setSavingMusicMap(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef7fd] text-[#0b0e14]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#0b0e14]/10 bg-white/80 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#90D5FF] text-[#0b0e14] font-bold">
              <Heart className="w-4 h-4 fill-[#ff4f97] text-[#ff4f97]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold leading-tight">
                Apology Responses
              </h1>
              <p className="text-xs text-[#0b0e14]/55">
                Signed in as {admin.name} ({admin.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0b0e14]/12 bg-white px-3.5 py-2 text-xs font-medium text-[#0b0e14]/75 hover:bg-[#90D5FF]/15 transition"
            >
              <span>View Site</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <a
              href="/api/admin/export"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b0e14] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1c2638] transition"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0b0e14]/12 bg-white px-3 py-2 text-xs font-medium text-[#0b0e14]/75 hover:text-[#b81d60] hover:border-[#b81d60]/30 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-7 space-y-6">
        {/* KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-white p-5 border border-[#0b0e14]/8 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#0b0e14]/55">
              <span>Total Sessions</span>
              <Users className="w-4 h-4 text-[#0b74b8]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold">
              {stats?.totalSessions ?? "—"}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#0b0e14]/8 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#0b0e14]/55">
              <span>Completed</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-emerald-700">
              {stats?.completedSessions ?? "—"}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#0b0e14]/8 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#0b0e14]/55">
              <span>Incomplete</span>
              <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-amber-700">
              {stats?.incompleteSessions ?? "—"}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 border border-[#0b0e14]/8 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#0b0e14]/55">
              <span>Submitted Answers</span>
              <MessageSquareText className="w-4 h-4 text-[#ff4f97]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold">
              {stats?.totalAnswers ?? "—"}
            </p>
            {stats && (
              <p className="mt-1 text-[11px] text-[#0b0e14]/55">
                {stats.yesCount} YES · {stats.noCount} NO · {stats.openEndedCount} written
              </p>
            )}
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-xl bg-white p-1 border border-[#0b0e14]/10">
            {(
              [
                { id: "sessions", label: "Sessions" },
                { id: "answers", label: "All Answers" },
                { id: "settings", label: "Message & Questions" },
                { id: "songs", label: "Background Songs" },
                { id: "photos", label: "Photos" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={[
                  "rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer",
                  activeTab === tab.id
                    ? "bg-[#90D5FF] text-[#0b0e14]"
                    : "text-[#0b0e14]/60 hover:text-[#0b0e14]",
                ].join(" ")}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(activeTab === "sessions" || activeTab === "answers") && (
            <button
              type="button"
              onClick={fetchSessions}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#0b0e14]/12 px-3 py-1.5 text-xs font-medium text-[#0b0e14]/75 hover:bg-white/60 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {/* Search & Filters */}
        {(activeTab === "sessions" || activeTab === "answers") && (
          <search>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center rounded-2xl bg-white p-4 border border-[#0b0e14]/8 shadow-sm">
              <div className="relative flex-1">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#0b0e14]/40"
                  aria-hidden="true"
                />
                <label htmlFor="admin-search" className="sr-only">
                  Search sessions, questions, or written answers
                </label>
                <input
                  id="admin-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search session ID, question text, or written response..."
                  className="w-full rounded-xl bg-[#f4f9fd] pl-9 pr-3 py-2 text-sm border border-[#0b0e14]/10 focus:outline-none focus:ring-2 focus:ring-[#90D5FF]"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <label htmlFor="status-filter" className="sr-only">
                  Filter by status
                </label>
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | "completed" | "incomplete")
                  }
                  className="rounded-xl bg-[#f4f9fd] px-3 py-2 text-xs font-medium border border-[#0b0e14]/10"
                >
                  <option value="all">All Statuses</option>
                  <option value="completed">Completed</option>
                  <option value="incomplete">Incomplete</option>
                </select>

                <label htmlFor="type-filter" className="sr-only">
                  Filter by question type
                </label>
                <select
                  id="type-filter"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as "all" | "YES_NO" | "OPEN_ENDED")
                  }
                  className="rounded-xl bg-[#f4f9fd] px-3 py-2 text-xs font-medium border border-[#0b0e14]/10"
                >
                  <option value="all">All Types</option>
                  <option value="YES_NO">YES / NO</option>
                  <option value="OPEN_ENDED">Written</option>
                </select>
              </div>
            </div>
          </search>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#b81d60]/10 border border-[#b81d60]/25 px-5 py-4 text-sm text-[#b81d60]"
          >
            {error}
          </div>
        )}

        {/* TAB: SESSIONS */}
        {activeTab === "sessions" && (
          <section className="space-y-3">
            {loading && sessions.length === 0 ? (
              <div className="rounded-2xl bg-white p-12 text-center border border-[#0b0e14]/8">
                <Loader2 className="mx-auto w-5 h-5 animate-spin text-[#0b0e14]/50" />
                <p className="mt-2 text-sm text-[#0b0e14]/60">Loading sessions...</p>
              </div>
            ) : sessions.length === 0 ? (
              <div className="rounded-2xl bg-white p-12 text-center border border-[#0b0e14]/8">
                <p className="font-display text-base font-semibold text-[#0b0e14]">
                  No sessions found
                </p>
                <p className="mt-1 text-sm text-[#0b0e14]/55">
                  Real visitor sessions and answers will appear here once submitted.
                </p>
              </div>
            ) : (
              sessions.map((s) => {
                const isOpen = expandedSessionIds.has(s.id);
                return (
                  <div
                    key={s.id}
                    className="overflow-hidden rounded-2xl bg-white border border-[#0b0e14]/10 shadow-sm"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleExpand(s.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-4 px-5 py-4 text-left hover:bg-[#f8fcff] transition cursor-pointer"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={[
                              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                              s.isCompleted
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800",
                            ].join(" ")}
                          >
                            {s.isCompleted ? "Completed" : "Incomplete"}
                          </span>
                          <code className="text-xs font-mono text-[#0b0e14]/70">
                            {s.id}
                          </code>
                        </div>
                        <p className="text-xs text-[#0b0e14]/55">
                          Started {formatDateTime(s.createdAt)}
                          {s.completedAt ? ` · Completed ${formatDateTime(s.completedAt)}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <span className="text-xs font-semibold text-[#0b0e14]/75">
                          {s.answerCount} {s.answerCount === 1 ? "answer" : "answers"}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#0b0e14]/50" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#0b0e14]/50" aria-hidden="true" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[#0b0e14]/8 bg-[#f9fcff] px-5 py-4 space-y-4">
                        {s.answers.length === 0 ? (
                          <p className="text-sm text-[#0b0e14]/55">
                            No answers submitted yet in this session.
                          </p>
                        ) : (
                          s.answers.map((a, idx) => (
                            <div
                              key={a.id}
                              className="rounded-xl bg-white p-4 border border-[#0b0e14]/8 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0b0e14]/45">
                                  Q{idx + 1} · {a.questionType === "YES_NO" ? "YES / NO" : "Open-Ended"}
                                </span>
                                <span className="text-[11px] text-[#0b0e14]/50">
                                  {formatDateTime(a.submittedAt)}
                                </span>
                              </div>
                              <p className="text-sm font-medium text-[#0b0e14]">
                                {a.questionText}
                              </p>
                              {a.questionType === "YES_NO" ? (
                                <div className="space-y-2">
                                  <span
                                    className={[
                                      "inline-flex rounded-full px-3 py-1 text-xs font-bold",
                                      a.yesNoAnswer === "YES"
                                        ? "bg-[#ff4f97] text-white"
                                        : "bg-[#ffd6e7] text-[#a31554]",
                                    ].join(" ")}
                                  >
                                    {a.yesNoAnswer}
                                  </span>
                                  {a.textAnswer && (
                                    <div className="rounded-xl bg-[#f4f9fd] p-3.5 text-sm leading-relaxed text-[#0b0e14] whitespace-pre-wrap break-words border border-[#0b0e14]/6">
                                      {a.textAnswer}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="rounded-xl bg-[#f4f9fd] p-3.5 text-sm leading-relaxed text-[#0b0e14] whitespace-pre-wrap break-words border border-[#0b0e14]/6">
                                  {a.textAnswer}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB: ALL ANSWERS */}
        {activeTab === "answers" && (
          <section className="space-y-3">
            {flattenedAnswers.length === 0 ? (
              <div className="rounded-2xl bg-white p-12 text-center border border-[#0b0e14]/8">
                <p className="text-sm text-[#0b0e14]/55">No matching answers yet.</p>
              </div>
            ) : (
              flattenedAnswers.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white p-5 border border-[#0b0e14]/10 shadow-sm space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0b0e14]/55">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#90D5FF]/35 px-2.5 py-0.5 text-[11px] font-semibold text-[#0b0e14]">
                        {a.questionType === "YES_NO" ? "YES / NO" : "Written"}
                      </span>
                      <code className="font-mono text-[11px]">{a.sessionId.slice(0, 8)}...</code>
                    </div>
                    <span>{formatDateTime(a.submittedAt)}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#0b0e14]">{a.questionText}</p>
                  {a.questionType === "YES_NO" ? (
                    <div className="space-y-2">
                      <span
                        className={[
                          "inline-flex rounded-full px-3 py-1 text-xs font-bold",
                          a.yesNoAnswer === "YES"
                            ? "bg-[#ff4f97] text-white"
                            : "bg-[#ffd6e7] text-[#a31554]",
                        ].join(" ")}
                      >
                        {a.yesNoAnswer}
                      </span>
                      {a.textAnswer && (
                        <div className="rounded-xl bg-[#f4f9fd] p-3.5 text-sm leading-relaxed text-[#0b0e14] whitespace-pre-wrap break-words border border-[#0b0e14]/6">
                          {a.textAnswer}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#f4f9fd] p-3.5 text-sm leading-relaxed text-[#0b0e14] whitespace-pre-wrap break-words border border-[#0b0e14]/6">
                      {a.textAnswer}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB: SETTINGS & QUESTIONS */}
        {activeTab === "settings" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              {/* Visitor Access Opening & Closing Timing */}
              <form
                onSubmit={handleSaveAccessWindow}
                className="rounded-2xl bg-white p-6 border border-[#0b0e14]/10 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#ff4f97]" aria-hidden="true" />
                      <span>Visitor Permissions &amp; Timing</span>
                    </h2>
                    <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                      Control allowed devices (Laptop/Mobile) and permitted opening/closing hours. Admin stays accessible anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAccessWindow((w) => ({ ...w, enabled: !w.enabled }))
                    }
                    className={[
                      "shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold border transition cursor-pointer",
                      accessWindow.enabled
                        ? "bg-[#ff4f97] text-white border-[#ff4f97]"
                        : "bg-emerald-50 text-emerald-800 border-emerald-200",
                    ].join(" ")}
                  >
                    {accessWindow.enabled ? "Timed Window ON" : "Always Open (24/7)"}
                  </button>
                </div>

                {/* Device Permission: Laptop Only vs Laptop + Mobile */}
                <div className="rounded-xl bg-[#f4f9fd] p-3 border border-[#0b0e14]/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0b0e14]">Allowed Devices</p>
                    <p className="text-[11px] text-[#0b0e14]/55">
                      {accessWindow.desktopOnly
                        ? "Only desktop and laptop browsers can open the site."
                        : "Both laptops and mobile phones/tablets can open the site."}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg bg-white p-0.5 border border-[#0b0e14]/10">
                    <button
                      type="button"
                      onClick={() =>
                        setAccessWindow((w) => ({ ...w, desktopOnly: true }))
                      }
                      className={[
                        "rounded-md px-3 py-1 text-[11px] font-semibold transition cursor-pointer",
                        accessWindow.desktopOnly
                          ? "bg-[#0b0e14] text-white"
                          : "text-[#0b0e14]/65 hover:text-[#0b0e14]",
                      ].join(" ")}
                    >
                      Laptop Only
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAccessWindow((w) => ({ ...w, desktopOnly: false }))
                      }
                      className={[
                        "rounded-md px-3 py-1 text-[11px] font-semibold transition cursor-pointer",
                        !accessWindow.desktopOnly
                          ? "bg-[#ff4f97] text-white"
                          : "text-[#0b0e14]/65 hover:text-[#0b0e14]",
                      ].join(" ")}
                    >
                      Laptop &amp; Mobile
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="access-open-time" className="block text-xs font-semibold mb-1">
                      Opening Time
                    </label>
                    <input
                      id="access-open-time"
                      type="time"
                      required
                      disabled={!accessWindow.enabled}
                      value={accessWindow.openTime}
                      onChange={(e) =>
                        setAccessWindow({ ...accessWindow, openTime: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-sm border border-[#0b0e14]/12 disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label htmlFor="access-close-time" className="block text-xs font-semibold mb-1">
                      Closing Time
                    </label>
                    <input
                      id="access-close-time"
                      type="time"
                      required
                      disabled={!accessWindow.enabled}
                      value={accessWindow.closeTime}
                      onChange={(e) =>
                        setAccessWindow({ ...accessWindow, closeTime: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-sm border border-[#0b0e14]/12 disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#0b0e14]/65">
                  <span>
                    {accessWindow.enabled
                      ? `Permitted daily: ${formatTime12h(accessWindow.openTime)} – ${formatTime12h(accessWindow.closeTime)}`
                      : "Site is currently open 24/7 to desktop/laptop visitors."}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAccessWindow((w) => ({
                          ...w,
                          enabled: true,
                          openTime: "23:00",
                          closeTime: "00:00",
                        }))
                      }
                      className="rounded-lg bg-[#f4f9fd] hover:bg-[#e7f3fc] px-2.5 py-1 text-[11px] font-medium border border-[#0b0e14]/10 cursor-pointer"
                    >
                      11 PM – 12 AM
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAccessWindow((w) => ({ ...w, enabled: false }))
                      }
                      className="rounded-lg bg-[#f4f9fd] hover:bg-[#e7f3fc] px-2.5 py-1 text-[11px] font-medium border border-[#0b0e14]/10 cursor-pointer"
                    >
                      Open 24/7
                    </button>
                  </div>
                </div>

                {timingNotice && (
                  <p className="text-xs font-medium text-emerald-700">{timingNotice}</p>
                )}

                <button
                  type="submit"
                  disabled={timingSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0b0e14] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a2436] transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{timingSaving ? "Saving..." : "Save Access Timing"}</span>
                </button>
              </form>

              <form
                onSubmit={handleSaveClosing}
                className="rounded-2xl bg-white p-6 border border-[#0b0e14]/10 shadow-sm space-y-4"
              >
              <div>
                <h2 className="font-display text-lg font-bold">
                  Final Surprise Message
                </h2>
                <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                  Shown with the happy red panda after the final question is submitted.
                </p>
              </div>

              <div>
                <label htmlFor="closing-title" className="block text-xs font-semibold mb-1">
                  Title
                </label>
                <input
                  id="closing-title"
                  type="text"
                  required
                  value={closing.title}
                  onChange={(e) => setClosing({ ...closing, title: e.target.value })}
                  className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-sm border border-[#0b0e14]/12"
                />
              </div>

              <div>
                <label htmlFor="closing-msg" className="block text-xs font-semibold mb-1">
                  Message
                </label>
                <textarea
                  id="closing-msg"
                  rows={5}
                  required
                  value={closing.message}
                  onChange={(e) => setClosing({ ...closing, message: e.target.value })}
                  className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-sm leading-relaxed border border-[#0b0e14]/12 resize-y"
                />
              </div>

              <div>
                <label htmlFor="closing-sig" className="block text-xs font-semibold mb-1">
                  Signature
                </label>
                <input
                  id="closing-sig"
                  type="text"
                  required
                  value={closing.signature}
                  onChange={(e) => setClosing({ ...closing, signature: e.target.value })}
                  className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-sm border border-[#0b0e14]/12"
                />
              </div>

              {settingsNotice && (
                <p className="text-xs font-medium text-emerald-700">{settingsNotice}</p>
              )}

              <button
                type="submit"
                disabled={settingsSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0b0e14] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a2436] transition cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{settingsSaving ? "Saving..." : "Save Closing Message"}</span>
              </button>
            </form>
            </div>

            <div className="rounded-2xl bg-white p-6 border border-[#0b0e14]/10 shadow-sm space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold">Questions</h2>
                <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                  Toggle or add personal questions stored in PostgreSQL.
                </p>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {questions.map((q) => {
                  const isEditing = editingQuestionId === q.id;
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#f4f9fd] p-3 border border-[#0b0e14]/8 space-y-2"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <textarea
                            rows={2}
                            value={editQuestionText}
                            onChange={(e) => setEditQuestionText(e.target.value)}
                            className="w-full rounded-lg bg-white px-2.5 py-1.5 text-xs border border-[#0b0e14]/15 resize-y"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <select
                              value={editQuestionType}
                              onChange={(e) => setEditQuestionType(e.target.value as QuestionTypeDTO)}
                              className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium border border-[#0b0e14]/15"
                            >
                              <option value="YES_NO">YES / NO</option>
                              <option value="OPEN_ENDED">Open-Ended (Paragraph)</option>
                              <option value="VIEW_ONLY">Just View (No Reply)</option>
                            </select>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={savingEdit || !editQuestionText.trim()}
                                onClick={() => handleSaveEditQuestion(q.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#0b0e14] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1a2436] cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                                <span>{savingEdit ? "Saving..." : "Save"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingQuestionId(null)}
                                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-[#0b0e14]/70 border border-[#0b0e14]/12 hover:bg-slate-50 cursor-pointer"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                                <span>Cancel</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#0b0e14]/50">
                              #{q.order} · {q.type === "YES_NO" ? "YES/NO" : q.type === "VIEW_ONLY" ? "Just View" : "Written"}
                            </span>
                            <p className="text-xs leading-snug text-[#0b0e14] break-words">{q.text}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              aria-label={`Edit question ${q.order}`}
                              title="Edit question"
                              className="p-1.5 rounded-lg bg-white border border-[#0b0e14]/10 text-[#0b0e14]/70 hover:text-[#0b0e14] hover:bg-white/80 transition cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q)}
                              aria-label={`Delete question ${q.order}`}
                              title="Delete question"
                              className="p-1.5 rounded-lg bg-white border border-[#0b0e14]/10 text-[#0b0e14]/60 hover:text-[#b81d60] hover:border-[#b81d60]/30 transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleQuestionActive(q)}
                              className={[
                                "rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer transition",
                                q.isActive
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600",
                              ].join(" ")}
                            >
                              {q.isActive ? "Active" : "Hidden"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {questionNotice && (
                <p
                  className={[
                    "text-xs font-medium",
                    questionNotice.isError ? "text-[#b81d60]" : "text-emerald-700",
                  ].join(" ")}
                >
                  {questionNotice.text}
                </p>
              )}

              <form onSubmit={handleAddQuestion} className="space-y-3 pt-3 border-t border-[#0b0e14]/8">
                <label htmlFor="new-q-text" className="block text-xs font-semibold">
                  Add New Question
                </label>
                <textarea
                  id="new-q-text"
                  rows={2}
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                  placeholder="Write a personal question..."
                  className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-xs border border-[#0b0e14]/12 resize-y"
                />
                <div className="flex items-center justify-between gap-3">
                  <select
                    value={newQuestionType}
                    onChange={(e) => setNewQuestionType(e.target.value as QuestionTypeDTO)}
                    className="rounded-xl bg-[#f4f9fd] px-3 py-1.5 text-xs font-medium border border-[#0b0e14]/12"
                  >
                    <option value="OPEN_ENDED">Open-Ended (Paragraph)</option>
                    <option value="YES_NO">YES / NO</option>
                    <option value="VIEW_ONLY">Just View (No Reply)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addingQuestion || !newQuestionText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#90D5FF] px-3.5 py-1.5 text-xs font-semibold text-[#0b0e14] hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add Question</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* TAB: BACKGROUND SONGS */}
        {activeTab === "songs" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Upload & Song Library */}
            <div className="rounded-2xl bg-white p-6 border border-[#0b0e14]/10 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-[#ff4f97]" aria-hidden="true" />
                    <span>Your Song Library</span>
                  </h2>
                  <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                    Upload your own songs (MP3, WAV, M4A, OGG — up to 25 MB) and preview them.
                  </p>
                </div>

                <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b0e14] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a2436] transition cursor-pointer shrink-0">
                  {uploadingSong ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{uploadingSong ? "Uploading..." : "Upload Song"}</span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,.webm,audio/*"
                    disabled={uploadingSong}
                    onChange={handleUploadSong}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {availableSongs.map((song) => (
                  <div
                    key={song.url}
                    className="rounded-xl bg-[#f4f9fd] p-3 border border-[#0b0e14]/8 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={[
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                            song.source === "custom"
                              ? "bg-[#ff4f97]/15 text-[#b81d60]"
                              : "bg-[#90D5FF]/45 text-[#0b0e14]",
                          ].join(" ")}
                        >
                          {song.source === "custom" ? "Your Song" : "Built-in"}
                        </span>
                        <span className="text-xs font-medium truncate text-[#0b0e14]">
                          {song.name}
                        </span>
                      </div>
                      {song.source === "custom" && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomSong(song.name)}
                          title="Delete custom song"
                          className="p-1 rounded-lg text-[#0b0e14]/55 hover:text-[#b81d60] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <audio controls preload="none" src={song.url} className="w-full h-8" />
                  </div>
                ))}
              </div>
            </div>

            {/* Stage Song Mapping */}
            <div className="rounded-2xl bg-white p-6 border border-[#0b0e14]/10 shadow-sm space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Choose Background Song Per Stage
                </h2>
                <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                  Pick one song for everything, or choose a different song for each moment.
                </p>
              </div>

              <div className="rounded-xl bg-[#f4f9fd] p-3.5 border border-[#0b0e14]/8 space-y-2">
                <label htmlFor="apply-all-songs" className="block text-xs font-semibold">
                  Quick Option: Play One Song Across All Stages
                </label>
                <select
                  id="apply-all-songs"
                  defaultValue=""
                  onChange={(e) => handleApplyAllStages(e.target.value)}
                  className="w-full rounded-xl bg-white px-3 py-2 text-xs border border-[#0b0e14]/12"
                >
                  <option value="" disabled>
                    Select a song to apply to all 7 stages...
                  </option>
                  {availableSongs.map((s) => (
                    <option key={`all-${s.url}`} value={s.url}>
                      {s.source === "custom" ? `★ ${s.name}` : s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                {MUSIC_STAGE_ORDER.map((stage) => (
                  <div key={stage.id} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label htmlFor={`stage-${stage.id}`} className="text-xs font-semibold">
                        {stage.title}
                      </label>
                      <span className="text-[11px] text-[#0b0e14]/50">{stage.description}</span>
                    </div>
                    <select
                      id={`stage-${stage.id}`}
                      value={musicMap[stage.id as MusicStage] || ""}
                      onChange={(e) =>
                        setMusicMap((prev) => ({ ...prev, [stage.id]: e.target.value }))
                      }
                      className="w-full rounded-xl bg-[#f4f9fd] px-3 py-2 text-xs border border-[#0b0e14]/12"
                    >
                      {availableSongs.map((s) => (
                        <option key={`${stage.id}-${s.url}`} value={s.url}>
                          {s.source === "custom" ? `★ ${s.name}` : s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {songNotice && (
                <p
                  className={[
                    "text-xs font-medium",
                    songNotice.isError ? "text-[#b81d60]" : "text-emerald-700",
                  ].join(" ")}
                >
                  {songNotice.text}
                </p>
              )}

              <button
                type="button"
                disabled={savingMusicMap}
                onClick={handleSaveMusicMap}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0b0e14] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a2436] transition cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{savingMusicMap ? "Saving..." : "Save Song Selection"}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB: PHOTOS */}
        {activeTab === "photos" && (
          <div className="rounded-2xl bg-white border border-[#0b0e14]/8 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#ff4f97]" aria-hidden="true" />
                  <span>Your Photos</span>
                </h2>
                <p className="text-xs text-[#0b0e14]/55 mt-0.5">
                  Upload photos (JPG, PNG, WEBP, GIF — up to 10 MB) to show with your Final Surprise message.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f4f9fd] p-4 border border-[#0b0e14]/8">
              <input
                type="text"
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
                placeholder="Optional caption for this photo..."
                maxLength={300}
                className="flex-1 min-w-[220px] rounded-xl bg-white px-3.5 py-2 text-xs border border-[#0b0e14]/12 focus:outline-none focus:ring-2 focus:ring-[#90D5FF]"
              />
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b0e14] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a2436] transition cursor-pointer shrink-0">
                {uploadingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{uploadingPhoto ? "Uploading..." : "Upload Photos"}</span>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.gif,image/*"
                  disabled={uploadingPhoto}
                  onChange={handleUploadPhoto}
                  className="sr-only"
                />
              </label>
            </div>

            {photoNotice && (
              <p
                className={[
                  "text-xs font-medium",
                  photoNotice.isError ? "text-[#b81d60]" : "text-emerald-700",
                ].join(" ")}
              >
                {photoNotice.text}
              </p>
            )}

            {photos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#0b0e14]/15 py-12 text-center text-xs text-[#0b0e14]/50">
                No photos uploaded yet. Upload your first photo above!
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative rounded-xl overflow-hidden border border-[#0b0e14]/10 bg-[#f4f9fd]"
                  >
                    <div className="aspect-square w-full overflow-hidden bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.caption || photo.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-2.5 flex items-start justify-between gap-2">
                      <p className="text-[11px] text-[#0b0e14]/75 line-clamp-2 min-w-0">
                        {photo.caption || photo.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleDeletePhoto(photo)}
                        title="Delete photo"
                        aria-label={`Delete ${photo.name}`}
                        className="p-1 rounded-lg text-[#0b0e14]/50 hover:text-[#b81d60] hover:bg-white transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
