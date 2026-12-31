"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  ExternalLink,
  Languages,
  ListChecks,
  MessageSquareText,
  PenLine,
  Send,
  Sparkles,
  Wrench,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import {
  BONUS_ASSIGNMENT_TYPE_META,
  computeFillIrabAutoScore,
  computeQuizAutoScore,
  isAutoGradableAssignment,
  type BonusAssignmentContent,
  type BonusAssignmentType,
  type BonusFillIrabContent,
  type BonusPracticeContent,
  type BonusQuizContent,
  type BonusReadingQaContent,
  type BonusSubmissionAnswers,
  type BonusTranslationContent,
  type StudentBonusAssignmentItem,
  type StudentBonusSubmission,
} from "@/lib/bonus-assignments-types";
import {
  dispatchGamificationReward,
  getLocalDateKey,
  type GamificationRewardDelta,
} from "@/lib/gamification-types";

interface BonusAssignmentsWidgetProps {
  isAuthed: boolean;
  isTeacher: boolean;
  isAr: boolean;
  inline?: boolean;
}

const TYPE_ICONS: Record<BonusAssignmentType, typeof Sparkles> = {
  quiz: ClipboardCheck,
  translation: Languages,
  fill_irab: PenLine,
  reading_qa: BookOpen,
  practice: ListChecks,
};

function formatTimeRemaining(expiresAt: string | null): string {
  if (!expiresAt) return "Süresiz";
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Süre doldu";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 24) {
    const mins = Math.max(1, Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60)));
    return hours > 0 ? `${hours} sa ${mins} dk kaldı` : `${mins} dk kaldı`;
  }
  const days = Math.ceil(hours / 24);
  return `${days} gün kaldı`;
}

export default function BonusAssignmentsWidget({
  isAuthed,
  isTeacher,
  isAr,
  inline = false,
}: BonusAssignmentsWidgetProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<StudentBonusAssignmentItem[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [activeTab, setActiveTab] = useState<"active" | "done">("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Aktif ödev çözüm state'i
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [textAnswer, setTextAnswer] = useState("");
  const [itemAnswers, setItemAnswers] = useState<Record<string, string>>({});
  const [checkedIndices, setCheckedIndices] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadAssignments = useCallback(async () => {
    if (!isAuthed) return;
    setLoading(true);
    try {
      const res = await fetch("/api/bonus-assignments", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: StudentBonusAssignmentItem[];
        schemaMissing?: boolean;
      };
      setItems(Array.isArray(data.items) ? data.items : []);
      setSchemaMissing(Boolean(data.schemaMissing));
    } catch {
      // sessiz geç
    } finally {
      setLoading(false);
    }
  }, [isAuthed]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const activeItems = useMemo(
    () => items.filter((item) => !item.submission),
    [items],
  );
  const submittedItems = useMemo(
    () => items.filter((item) => Boolean(item.submission)),
    [items],
  );
  const feedbackItemsCount = useMemo(
    () =>
      submittedItems.filter(
        (item) =>
          item.submission?.status === "approved" &&
          Boolean(
            item.submission.teacherFeedback ||
              item.submission.teacherCorrection,
          ),
      ).length,
    [submittedItems],
  );

  const selectedItem = useMemo(
    () => items.find((i) => i.assignment.id === selectedId) ?? null,
    [items, selectedId],
  );

  const openAssignment = (item: StudentBonusAssignmentItem) => {
    setSelectedId(item.assignment.id);
    setSubmitMsg(null);
    const prev = item.submission?.answers;
    setSelectedOptions(prev?.selectedOptions ?? {});
    setTextAnswer(prev?.text ?? "");
    setItemAnswers(prev?.itemAnswers ?? {});
    setCheckedIndices(prev?.checkedIndices ?? []);
  };

  const handleOpenModal = () => {
    setOpen(true);
    setSelectedId(null);
    setSubmitMsg(null);
    if (isAuthed) {
      void loadAssignments();
    }
  };

  const handleSubmit = async () => {
    if (!selectedItem) return;
    setSubmitMsg(null);
    const { assignment } = selectedItem;

    const answers: BonusSubmissionAnswers = {};
    if (assignment.assignmentType === "quiz") {
      const qs = (assignment.content as BonusQuizContent).questions ?? [];
      if (Object.keys(selectedOptions).length < qs.length) {
        setSubmitMsg({
          type: "err",
          text: "Lütfen göndermeden önce tüm soruları yanıtla.",
        });
        return;
      }
      answers.selectedOptions = selectedOptions;
    } else if (
      assignment.assignmentType === "translation" ||
      assignment.assignmentType === "reading_qa"
    ) {
      if (!textAnswer.trim()) {
        setSubmitMsg({ type: "err", text: "Lütfen cevabını yaz." });
        return;
      }
      answers.text = textAnswer.trim();
    } else if (assignment.assignmentType === "fill_irab") {
      const hasAny = Object.values(itemAnswers).some((v) => v.trim().length > 0);
      if (!hasAny) {
        setSubmitMsg({
          type: "err",
          text: "Lütfen en az bir maddeyi doldur.",
        });
        return;
      }
      answers.itemAnswers = itemAnswers;
    } else {
      answers.checkedIndices = checkedIndices;
      if (textAnswer.trim()) answers.text = textAnswer.trim();
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/bonus-assignments/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentId: assignment.id,
          answers,
          localDate: getLocalDateKey(),
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        submission?: StudentBonusSubmission;
        assignmentContent?: BonusAssignmentContent;
        autoResult?: {
          autoGraded: boolean;
          correct?: number;
          total?: number;
          xpAwarded?: number;
        };
        gamification?: GamificationRewardDelta;
        error?: string;
      };

      if (!res.ok || !payload.submission) {
        setSubmitMsg({
          type: "err",
          text: payload.error ?? "Ödev gönderilemedi.",
        });
        return;
      }

      const savedSub = payload.submission;
      setItems((prev) =>
        prev.map((it) =>
          it.assignment.id === assignment.id
            ? {
                ...it,
                assignment: payload.assignmentContent
                  ? { ...it.assignment, content: payload.assignmentContent }
                  : it.assignment,
                submission: savedSub,
              }
            : it,
        ),
      );

      if (payload.gamification) {
        dispatchGamificationReward(payload.gamification);
      }

      if (payload.autoResult?.autoGraded) {
        const correct = payload.autoResult.correct ?? 0;
        const total = payload.autoResult.total ?? 0;
        const xp = payload.autoResult.xpAwarded ?? savedSub.xpAwarded ?? 0;
        setSubmitMsg({
          type: "ok",
          text:
            total > 0 && correct === total
              ? `Tebrikler! ${correct}/${total} doğru cevap ile +${xp} bonus XP anında hesabına eklendi.`
              : xp > 0
                ? `Kontrol tamamlandı: ${correct}/${total} doğru · +${xp} bonus XP hesabına eklendi. Yanlışlarını aşağıda inceleyebilirsin.`
                : `Kontrol tamamlandı: ${correct}/${total} doğru. Doğru cevapları aşağıda inceleyebilirsin.`,
        });
      } else {
        setSubmitMsg({
          type: "ok",
          text: "Ödevin hocana iletildi! Hocan inceleyip onayladığında geri bildirimini, düzeltmelerini ve bonus XP'ni burada göreceksin.",
        });
      }
    } catch {
      setSubmitMsg({
        type: "err",
        text: "Bağlantı hatası. Tekrar dene.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = activeItems.length;
  const hasGlowAlert = pendingCount > 0 || feedbackItemsCount > 0;

  const orbButton = (
    <button
      type="button"
      onClick={handleOpenModal}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={isAr ? "المهام الإضافية اليومية" : "Günlük Bonus Ödevler"}
      title={isAr ? "المهام الإضافية اليومية" : "Günlük Bonus Ödevler"}
      className="bonus-orb-btn group relative z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FFF1C2] bg-gradient-to-br from-[#FFF4C8] via-[#F2BE48] to-[#D48D1E] text-[#0F2A4A] transition-transform duration-200 hover:scale-105 active:scale-95 sm:h-12 sm:w-12"
    >
      {/* Dışa doğru yumuşak ışık halesi */}
      <span
        aria-hidden="true"
        className="bonus-orb-halo pointer-events-none absolute -inset-1.5 rounded-full"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.85),transparent_55%)]"
      />
      <Sparkles
        className="relative z-10 h-5 w-5 text-[#0F2A4A] transition-transform duration-300 group-hover:rotate-12 sm:h-5 sm:w-5"
        strokeWidth={2.4}
        aria-hidden="true"
      />

      {/* Bekleyen ödev sayısı veya yeni geri bildirim ışığı */}
      {pendingCount > 0 ? (
        <span className="absolute -right-1 -top-1 z-20 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#FAF6EE] bg-[#D94848] px-1 text-[10px] font-black leading-none text-white shadow-sm">
          {pendingCount}
        </span>
      ) : hasGlowAlert ? (
        <span className="absolute -right-0.5 -top-0.5 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#FAF6EE] bg-emerald-500 shadow-sm" />
      ) : null}
    </button>
  );

  return (
    <>
      {/* GÜNLÜK HEDEF ALTINDAKİ KÜÇÜK, YUVARLAK, PARLAYAN BONUS BUTONU */}
      {inline ? (
        orbButton
      ) : (
        <div className="mt-1 flex items-center justify-end pr-0.5">
          {orbButton}
        </div>
      )}

      {/* AYNI SAYFA İÇİNDE BÜYÜYEREK AÇILAN PENCERE (TAM EKRANI KAPLAMAZ) */}
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/45 px-4 py-10 backdrop-blur-[2.5px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bonus-assignments-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="bonus-panel-expand flex max-h-[76dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] text-ink shadow-[0_24px_60px_rgba(15,42,74,0.45),0_0_32px_rgba(244,204,118,0.28)]"
          >
            {/* Pencere Üst Bandı */}
            <div className="flex items-center justify-between gap-2 border-b border-[#E7DCC7] bg-gradient-to-r from-[#0F2A4A] via-[#1B4980] to-[#0F2A4A] px-4 py-3.5 text-white">
              <div className="flex min-w-0 items-center gap-2.5">
                {selectedItem ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setSubmitMsg(null);
                    }}
                    aria-label="Listeye dön"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FFF0B8] to-[#E5A93C] text-[#0F2A4A] shadow-sm">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0">
                  <h2
                    id="bonus-assignments-dialog-title"
                    className="truncate text-sm font-black tracking-tight sm:text-base"
                  >
                    {selectedItem
                      ? selectedItem.assignment.title
                      : isAr
                        ? "المهام الإضافية اليومية"
                        : "Günlük Bonus Ödevler"}
                  </h2>
                  <p className="text-[10px] font-semibold text-[#F4CC76]">
                    {selectedItem
                      ? `${BONUS_ASSIGNMENT_TYPE_META[selectedItem.assignment.assignmentType].shortLabel} · Azami +${selectedItem.assignment.maxXp} XP`
                      : "Hocanın verdiği günlük bonus görevler"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {isTeacher && !selectedItem && (
                  <Link
                    href="/panel/odevler"
                    onClick={() => setOpen(false)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#F4CC76] px-2.5 py-1.5 text-[11px] font-black text-[#0F2A4A] hover:brightness-105"
                  >
                    <Wrench className="h-3 w-3" aria-hidden="true" />
                    Yönet
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Kapat"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* İçerik Gövdesi (Kaydırılabilir) */}
            <div className="flex-1 overflow-y-auto p-4">
              {!isAuthed ? (
                <div className="rounded-2xl border border-[#E7DCC7] bg-white p-6 text-center">
                  <Sparkles
                    className="mx-auto h-9 w-9 text-[#E5A93C]"
                    aria-hidden="true"
                  />
                  <p className="mt-2.5 text-sm font-black text-ink">
                    Günlük bonus ödevleri görmek için giriş yap
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-surface-muted">
                    Hocanın gönderdiği test, tercüme ve pratik görevleri çözüp
                    bonus XP kazanabilirsin.
                  </p>
                  <Link
                    href="/giris"
                    onClick={() => setOpen(false)}
                    className="mt-4 inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white hover:bg-primary-dark"
                  >
                    Giriş Yap
                  </Link>
                </div>
              ) : schemaMissing ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
                  <p className="font-bold">
                    Bonus ödev sistemi henüz kurulmamış.
                  </p>
                  {isTeacher && (
                    <p className="mt-1">
                      Supabase SQL Editor&apos;da{" "}
                      <code>
                        supabase/migrations/20261212_bonus_assignments.sql
                      </code>{" "}
                      dosyasını çalıştırdıktan sonra{" "}
                      <Link
                        href="/panel/odevler"
                        onClick={() => setOpen(false)}
                        className="font-bold underline"
                      >
                        Ödev Stüdyosu
                      </Link>{" "}
                      üzerinden ilk bonus ödevi verebilirsiniz.
                    </p>
                  )}
                </div>
              ) : selectedItem ? (
                /* ============================================================
                   SEÇİLİ ÖDEV ÇÖZÜM / GERİ BİLDİRİM EKRANI
                   ============================================================ */
                <div className="space-y-4">
                  {selectedItem.assignment.description && (
                    <p className="rounded-xl border border-[#E7DCC7] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-surface-muted">
                      {selectedItem.assignment.description}
                    </p>
                  )}

                  {/* Durum Bandı: Onaylandıysa (Otomatik kontrol özeti veya Öğretmen onayı; gizli not gösterilmez) */}
                  {selectedItem.submission?.status === "approved" && (() => {
                    const isAuto = Boolean(selectedItem.submission.autoGraded);
                    const autoSummary =
                      selectedItem.assignment.assignmentType === "quiz"
                        ? computeQuizAutoScore(
                            (selectedItem.assignment.content as BonusQuizContent)
                              .questions ?? [],
                            selectedItem.submission.answers.selectedOptions,
                          )
                        : selectedItem.assignment.assignmentType === "fill_irab"
                          ? computeFillIrabAutoScore(
                              selectedItem.assignment
                                .content as BonusFillIrabContent,
                              selectedItem.submission.answers.itemAnswers,
                            )
                          : null;

                    return (
                      <div className="space-y-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50/90 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-800">
                            {isAuto ? (
                              <Zap className="h-4 w-4 text-amber-600" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            )}
                            {isAuto
                              ? "Otomatik Kontrol Tamamlandı"
                              : "Hocan Tarafından Onaylandı"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {autoSummary && autoSummary.total > 0 && (
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-primary shadow-2xs">
                                {autoSummary.correct} / {autoSummary.total} Doğru
                              </span>
                            )}
                            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-black text-white">
                              +{selectedItem.submission.xpAwarded} XP
                            </span>
                          </div>
                        </div>

                        {selectedItem.submission.teacherFeedback && (
                          <div className="rounded-xl border border-emerald-200 bg-white p-3">
                            <p className="mb-1 flex items-center gap-1 text-[11px] font-extrabold text-primary">
                              <MessageSquareText className="h-3.5 w-3.5" />
                              Öğretmen Geri Bildirimi
                            </p>
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                              {selectedItem.submission.teacherFeedback}
                            </p>
                          </div>
                        )}

                        {selectedItem.submission.teacherCorrection && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                            <p className="mb-1 flex items-center gap-1 text-[11px] font-extrabold text-amber-900">
                              <PenLine className="h-3.5 w-3.5" />
                              Hocanın Düzeltmesi
                            </p>
                            <p className="whitespace-pre-wrap text-xs font-semibold leading-relaxed text-ink">
                              {selectedItem.submission.teacherCorrection}
                            </p>
                          </div>
                        )}

                        {selectedItem.assignment.assignmentType === "translation" &&
                          (selectedItem.assignment.content as BonusTranslationContent)
                            .modelTranslation && (
                            <div className="rounded-xl border border-primary/20 bg-primary-light/40 p-3">
                              <p className="mb-1 text-[11px] font-extrabold text-primary">
                                Örnek Tercüme
                              </p>
                              <p className="text-xs font-semibold text-ink">
                                {
                                  (
                                    selectedItem.assignment
                                      .content as BonusTranslationContent
                                  ).modelTranslation
                                }
                              </p>
                            </div>
                          )}
                      </div>
                    );
                  })()}

                  {selectedItem.submission?.status === "submitted" && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900">
                      <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Gönderildi — hocan kontrol edip onaylayınca geri bildirimin
                      ve bonus XP&apos;n burada görünecek.
                    </div>
                  )}

                  {/* 1. QUIZ İÇERİĞİ */}
                  {selectedItem.assignment.assignmentType === "quiz" && (
                    <div className="space-y-3">
                      {(
                        (selectedItem.assignment.content as BonusQuizContent)
                          .questions ?? []
                      ).map((q, qIdx) => {
                        const isLocked =
                          selectedItem.submission?.status === "approved";
                        const picked = selectedOptions[q.id];
                        const isQuestionRight =
                          isLocked &&
                          typeof picked === "number" &&
                          picked === q.correctIndex;
                        const isQuestionWrong = isLocked && !isQuestionRight;
                        return (
                          <div
                            key={q.id}
                            className={`space-y-2 rounded-2xl border bg-white p-3.5 ${
                              isQuestionRight
                                ? "border-emerald-300"
                                : isQuestionWrong
                                  ? "border-red-300"
                                  : "border-[#E7DCC7]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-black leading-relaxed text-ink sm:text-sm">
                                {qIdx + 1}. {q.question}
                              </p>
                              {isLocked && (
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                                    isQuestionRight
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-red-100 text-red-700"
                                  }`}
                                >
                                  {isQuestionRight ? (
                                    <>
                                      <CheckCircle2 className="h-3 w-3" /> Doğru
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="h-3 w-3" /> Yanlış
                                    </>
                                  )}
                                </span>
                              )}
                            </div>
                            <div className="space-y-1.5">
                              {q.options.map((opt, oIdx) => {
                                const isPicked = picked === oIdx;
                                const showCorrect =
                                  isLocked && oIdx === q.correctIndex;
                                const showWrong =
                                  isLocked && isPicked && oIdx !== q.correctIndex;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={isLocked}
                                    onClick={() =>
                                      setSelectedOptions((prev) => ({
                                        ...prev,
                                        [q.id]: oIdx,
                                      }))
                                    }
                                    className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                                      showCorrect
                                        ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                                        : showWrong
                                          ? "border-red-400 bg-red-50 text-red-800"
                                          : isPicked
                                            ? "border-primary bg-primary text-white"
                                            : "border-cream-border bg-surface text-ink hover:border-primary/40"
                                    }`}
                                  >
                                    <span
                                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                                        showCorrect
                                          ? "bg-emerald-600 text-white"
                                          : showWrong
                                            ? "bg-red-500 text-white"
                                            : isPicked && !isLocked
                                              ? "bg-white/20 text-white"
                                              : "bg-white text-ink"
                                      }`}
                                    >
                                      {String.fromCharCode(65 + oIdx)}
                                    </span>
                                    <span className="flex-1">{opt}</span>
                                    {showCorrect && (
                                      <span className="shrink-0 text-[10px] font-black text-emerald-700">
                                        ✓ Doğru
                                      </span>
                                    )}
                                    {showWrong && (
                                      <span className="shrink-0 text-[10px] font-black text-red-600">
                                        ✗ Seçimin
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            {isLocked && q.explanation && (
                              <p className="rounded-lg bg-primary-light/50 px-2.5 py-1.5 text-[11px] font-medium text-primary">
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. TERCÜME İÇERİĞİ */}
                  {selectedItem.assignment.assignmentType === "translation" &&
                    (() => {
                      const content = selectedItem.assignment
                        .content as BonusTranslationContent;
                      const isArSource = content.direction === "ar-to-tr";
                      const isLocked =
                        selectedItem.submission?.status === "approved";
                      return (
                        <div className="space-y-3">
                          <div className="rounded-2xl border border-[#E7DCC7] bg-white p-4">
                            <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                              {isArSource
                                ? "Arapça → Türkçe Tercüme Et"
                                : "Türkçe → Arapça Tercüme Et"}
                            </p>
                            <p
                              dir={isArSource ? "rtl" : "ltr"}
                              className={`whitespace-pre-wrap leading-loose text-ink ${
                                isArSource
                                  ? "font-arabic text-right text-xl font-bold"
                                  : "text-sm font-bold"
                              }`}
                            >
                              {content.sourceText}
                            </p>
                            {content.hint && (
                              <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                                İpucu: {content.hint}
                              </p>
                            )}
                          </div>

                          <textarea
                            dir={isArSource ? "ltr" : "rtl"}
                            rows={4}
                            disabled={isLocked}
                            value={textAnswer}
                            onChange={(e) => setTextAnswer(e.target.value)}
                            placeholder={
                              isArSource
                                ? "Türkçe tercümeni buraya yaz..."
                                : "اكتب ترجمتك العربية هنا..."
                            }
                            className={`w-full rounded-2xl border border-[#E7DCC7] bg-white p-3.5 text-sm text-ink outline-none focus:border-primary disabled:opacity-75 ${
                              !isArSource ? "font-arabic text-right text-base" : ""
                            }`}
                          />
                        </div>
                      );
                    })()}

                  {/* 3. BOŞLUK DOLDURMA / İ'RAB */}
                  {selectedItem.assignment.assignmentType === "fill_irab" &&
                    (() => {
                      const content = selectedItem.assignment
                        .content as BonusFillIrabContent;
                      const isLocked =
                        selectedItem.submission?.status === "approved";
                      const evalResult = isLocked
                        ? computeFillIrabAutoScore(content, itemAnswers)
                        : null;
                      const hasPassage = Boolean(content.passageAr?.trim());
                      return (
                        <div className="space-y-3">
                          {(hasPassage || content.instruction) && (
                            <div className="rounded-2xl border border-[#E7DCC7] bg-white p-4">
                              {content.instruction && (
                                <p
                                  className={`text-[11px] font-bold text-primary ${
                                    hasPassage ? "mb-2" : ""
                                  }`}
                                >
                                  {content.instruction}
                                </p>
                              )}
                              {hasPassage && (
                                <p
                                  dir="rtl"
                                  className="font-arabic whitespace-pre-wrap text-right text-xl font-bold leading-loose text-ink"
                                >
                                  {content.passageAr}
                                </p>
                              )}
                            </div>
                          )}

                          <div className="space-y-2.5">
                            {(content.items ?? []).map((item, idx) => {
                              const res = evalResult?.itemResults[item.id];
                              const hasKey = Boolean(res?.expected);
                              const isRight = Boolean(isLocked && hasKey && res?.isCorrect);
                              const isWrong = Boolean(isLocked && hasKey && !res?.isCorrect);
                              const expectedIsAr = Boolean(
                                res?.expected && /[\u0600-\u06FF]/.test(res.expected),
                              );
                              const promptIsAr =
                                /[\u0600-\u06FF]/.test(item.prompt) &&
                                !/[çğıöşüÇĞİÖŞÜ]/.test(item.prompt);

                              return (
                                <div
                                  key={item.id}
                                  className={`rounded-2xl border bg-white p-3 ${
                                    isRight
                                      ? "border-emerald-300"
                                      : isWrong
                                        ? "border-red-300"
                                        : "border-[#E7DCC7]"
                                  }`}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <label
                                      dir={promptIsAr ? "rtl" : "ltr"}
                                      className={`block min-w-0 flex-1 break-words font-bold text-ink ${
                                        promptIsAr
                                          ? "font-arabic text-right text-base leading-relaxed"
                                          : "text-xs"
                                      }`}
                                    >
                                      {idx + 1}. {item.prompt}
                                    </label>
                                    {isRight && (
                                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                                        <CheckCircle2 className="h-3 w-3" /> Doğru
                                      </span>
                                    )}
                                    {isWrong && (
                                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700">
                                        <XCircle className="h-3 w-3" /> Yanlış
                                      </span>
                                    )}
                                  </div>
                                  <input
                                    type="text"
                                    disabled={isLocked}
                                    value={itemAnswers[item.id] ?? ""}
                                    onChange={(e) =>
                                      setItemAnswers((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Cevabın..."
                                    className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none focus:border-primary disabled:opacity-90 ${
                                      isRight
                                        ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                                        : isWrong
                                          ? "border-red-300 bg-red-50 text-red-800"
                                          : "border-cream-border bg-surface text-ink"
                                    }`}
                                  />
                                  {isWrong && res?.expected && (
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900">
                                      <span>Doğru cevap:</span>
                                      <span
                                        dir={expectedIsAr ? "rtl" : "ltr"}
                                        className={
                                          expectedIsAr
                                            ? "font-arabic text-base font-bold text-emerald-950"
                                            : "font-black text-emerald-950"
                                        }
                                      >
                                        {res.expected}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                  {/* 4. KISA OKUMA & SORU-CEVAP */}
                  {selectedItem.assignment.assignmentType === "reading_qa" &&
                    (() => {
                      const content = selectedItem.assignment
                        .content as BonusReadingQaContent;
                      const isLocked =
                        selectedItem.submission?.status === "approved";
                      return (
                        <div className="space-y-3">
                          <div className="rounded-2xl border border-[#E7DCC7] bg-white p-4">
                            <p
                              dir={content.passageIsArabic ? "rtl" : "ltr"}
                              className={`whitespace-pre-wrap leading-loose text-ink ${
                                content.passageIsArabic
                                  ? "font-arabic text-right text-lg font-bold"
                                  : "text-sm font-medium"
                              }`}
                            >
                              {content.passage}
                            </p>
                            {content.bookUrl && (
                              <Link
                                href={content.bookUrl}
                                onClick={() => setOpen(false)}
                                className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {content.bookLabel || "İlgili Kütüphane Sayfası"}
                              </Link>
                            )}
                          </div>

                          <div className="rounded-2xl border border-[#E7DCC7] bg-white p-3.5">
                            <p className="mb-2 text-xs font-black text-primary">
                              {content.question}
                            </p>
                            <textarea
                              rows={4}
                              disabled={isLocked}
                              value={textAnswer}
                              onChange={(e) => setTextAnswer(e.target.value)}
                              placeholder="Özetini veya cevabını buraya yaz..."
                              className="w-full rounded-xl border border-cream-border bg-surface p-3 text-xs font-medium text-ink outline-none focus:border-primary disabled:opacity-75"
                            />
                          </div>
                        </div>
                      );
                    })()}

                  {/* 5. PRATİK GÖREV LİSTESİ */}
                  {selectedItem.assignment.assignmentType === "practice" &&
                    (() => {
                      const content = selectedItem.assignment
                        .content as BonusPracticeContent;
                      const isLocked =
                        selectedItem.submission?.status === "approved";
                      return (
                        <div className="space-y-3">
                          <div className="space-y-2 rounded-2xl border border-[#E7DCC7] bg-white p-3.5">
                            {(content.checklist ?? []).map((item, idx) => {
                              const checked = checkedIndices.includes(idx);
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() =>
                                    setCheckedIndices((prev) =>
                                      checked
                                        ? prev.filter((i) => i !== idx)
                                        : [...prev, idx],
                                    )
                                  }
                                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                                    checked
                                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                      : "border-cream-border bg-surface text-ink"
                                  }`}
                                >
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                      checked
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-slate-300 bg-white"
                                    }`}
                                  >
                                    {checked && (
                                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                    )}
                                  </span>
                                  <span>{item}</span>
                                </button>
                              );
                            })}
                            {content.resourceUrl && (
                              <a
                                href={content.resourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {content.resourceLabel || "Görev Kaynağına Git"}
                              </a>
                            )}
                          </div>

                          <textarea
                            rows={2}
                            disabled={isLocked}
                            value={textAnswer}
                            onChange={(e) => setTextAnswer(e.target.value)}
                            placeholder="Hocana eklemek istediğin kısa bir not (isteğe bağlı)..."
                            className="w-full rounded-2xl border border-[#E7DCC7] bg-white p-3 text-xs text-ink outline-none focus:border-primary disabled:opacity-75"
                          />
                        </div>
                      );
                    })()}

                  {submitMsg && (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                        submitMsg.type === "ok"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-red-200 bg-red-50 text-red-700"
                      }`}
                    >
                      {submitMsg.text}
                    </div>
                  )}

                  {selectedItem.submission?.status !== "approved" && (() => {
                    const isInstant = isAutoGradableAssignment(
                      selectedItem.assignment.assignmentType,
                      selectedItem.assignment.content,
                    );
                    return (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubmit}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-4 py-3 text-sm font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5 disabled:opacity-50"
                      >
                        {isInstant ? (
                          <Zap className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Send className="h-4 w-4" aria-hidden="true" />
                        )}
                        {submitting
                          ? isInstant
                            ? "Kontrol ediliyor..."
                            : "Gönderiliyor..."
                          : isInstant
                            ? "Cevapları Kontrol Et ve XP Kazan"
                            : selectedItem.submission
                              ? "Cevabımı Güncelle"
                              : "Ödevi Hocaya Gönder"}
                      </button>
                    );
                  })()}
                </div>
              ) : (
                /* ============================================================
                   GÖREV LİSTESİ EKRANI
                   ============================================================ */
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EFE7D6] p-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab("active")}
                      className={`rounded-xl py-2 text-xs font-black transition-colors ${
                        activeTab === "active"
                          ? "bg-white text-primary shadow-xs"
                          : "text-surface-muted hover:text-ink"
                      }`}
                    >
                      Aktif Görevler ({activeItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("done")}
                      className={`rounded-xl py-2 text-xs font-black transition-colors ${
                        activeTab === "done"
                          ? "bg-white text-primary shadow-xs"
                          : "text-surface-muted hover:text-ink"
                      }`}
                    >
                      Gönderilenler ({submittedItems.length})
                    </button>
                  </div>

                  {loading && items.length === 0 ? (
                    <div className="py-10 text-center text-xs font-semibold text-surface-muted">
                      Bonus ödevler yükleniyor...
                    </div>
                  ) : activeTab === "active" ? (
                    activeItems.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#D8CBB3] bg-white px-4 py-8 text-center">
                        <Sparkles
                          className="mx-auto h-8 w-8 text-[#E5A93C]"
                          aria-hidden="true"
                        />
                        <p className="mt-2 text-sm font-black text-ink">
                          Şu an bekleyen bonus ödev yok
                        </p>
                        <p className="mt-1 text-xs text-surface-muted">
                          Hocan yeni bir bonus görev eklediğinde buradaki ışık
                          parlayarak sana haber verecek.
                        </p>
                      </div>
                    ) : (
                      activeItems.map((item) => {
                        const meta =
                          BONUS_ASSIGNMENT_TYPE_META[
                            item.assignment.assignmentType
                          ];
                        const Icon = TYPE_ICONS[item.assignment.assignmentType];
                        const isInstant = isAutoGradableAssignment(
                          item.assignment.assignmentType,
                          item.assignment.content,
                        );
                        return (
                          <button
                            key={item.assignment.id}
                            type="button"
                            onClick={() => openAssignment(item)}
                            className="flex w-full items-center gap-3 rounded-2xl border border-[#E7DCC7] bg-white p-3.5 text-left shadow-xs transition-all hover:border-primary hover:shadow-sm"
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-extrabold text-primary">
                                  {meta.shortLabel}
                                </span>
                                {isInstant ? (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                    <Zap className="h-2.5 w-2.5" /> Anında XP
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                    Hoca Geri Bildirimli
                                  </span>
                                )}
                                <span className="text-[10px] font-bold text-amber-700">
                                  +{item.assignment.maxXp} XP
                                </span>
                              </div>
                              <p className="mt-1 truncate text-sm font-black text-ink">
                                {item.assignment.title}
                              </p>
                              <p className="text-[11px] font-medium text-surface-muted">
                                {formatTimeRemaining(item.assignment.expiresAt)}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )
                  ) : submittedItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#D8CBB3] bg-white px-4 py-8 text-center text-xs font-medium text-surface-muted">
                      Henüz gönderilmiş bir bonus ödevin yok.
                    </div>
                  ) : (
                    submittedItems.map((item) => {
                      const sub = item.submission!;
                      const isApproved = sub.status === "approved";
                      const hasNotes = Boolean(
                        sub.teacherFeedback || sub.teacherCorrection,
                      );
                      return (
                        <button
                          key={item.assignment.id}
                          type="button"
                          onClick={() => openAssignment(item)}
                          className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition-all hover:border-primary ${
                            isApproved
                              ? "border-emerald-200 bg-emerald-50/50"
                              : "border-amber-200 bg-white"
                          }`}
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              isApproved
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isApproved ? (
                              <CheckCircle2 className="h-5 w-5" />
                            ) : (
                              <Clock3 className="h-5 w-5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isApproved ? (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">
                                  {sub.autoGraded
                                    ? `⚡ Otomatik · +${sub.xpAwarded} XP`
                                    : `Onaylandı · +${sub.xpAwarded} XP`}
                                </span>
                              ) : (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                  Hoca Kontrolü Bekliyor
                                </span>
                              )}
                              {isApproved && hasNotes && (
                                <span className="rounded-full bg-primary-light px-2 py-0.5 text-[10px] font-bold text-primary">
                                  Geri Bildirim / Düzeltme Var
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate text-sm font-black text-ink">
                              {item.assignment.title}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
