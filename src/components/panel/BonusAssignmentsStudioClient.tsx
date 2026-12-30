"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  Languages,
  ListChecks,
  PenLine,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from "lucide-react";
import {
  approveBonusSubmissionAction,
  createBonusAssignmentAction,
  deleteBonusAssignmentAction,
  toggleBonusAssignmentActiveAction,
} from "@/app/panel/odevler/actions";
import {
  BONUS_ASSIGNMENT_TYPE_META,
  buildBonusQuizAiPrompt,
  calculateBonusXpFromScore,
  computeFillIrabAutoScore,
  computeQuizAutoScore,
  formatStudentAnswerForCorrection,
  getFillIrabExpectedAnswer,
  isAutoGradableAssignment,
  parseSmartBonusAssignment,
  type BonusAssignmentContent,
  type BonusAssignmentRecord,
  type BonusAssignmentType,
  type BonusFillIrabContent,
  type BonusPracticeContent,
  type BonusQuizContent,
  type BonusReadingQaContent,
  type BonusTargetMode,
  type BonusTranslationContent,
  type SmartParsedBonusAssignment,
  type TeacherBonusSubmission,
} from "@/lib/bonus-assignments-types";

interface BonusAssignmentsStudioClientProps {
  assignments: BonusAssignmentRecord[];
  submissions: TeacherBonusSubmission[];
  students: Array<{ id: string; fullName: string }>;
  schemaMissing: boolean;
}

type StudioTab = "create" | "review" | "list";
type ExpiryPreset = "today" | "3days" | "7days" | "none";

const SAMPLE_SNIPPETS: Record<BonusAssignmentType, string> = {
  quiz: `1. "الصبر مفتاح الفهم" cümlesinde "مفتاح" kelimesinin anlamı nedir?
A) Kapı
B) *Anahtar
C) Defter
D) Yol
Açıklama: Miftâh (مِفْتَاح) ism-i âlet olup anahtar demektir.

2. "شَوْقٌ" kelimesinin kökü aşağıdakilerden hangisidir?
A) ش-ق-ق
B) *ش-و-ق
C) س-و-ق
D) ش-ر-ق
Cevap: B`,
  translation: `Başlık: Günün Arapça Tercümesi
الْعِلْمُ نُورٌ يُضِيءُ الطَّرِيقَ، وَالصَّبْرُ مِفْتَاحُ الْفَهْمِ، فَمَنْ صَبَرَ ظَفِرَ.
İpucu: ظَفِرَ = başarıya ulaştı, muradına erdi`,
  fill_irab: `Boşlukları uygun Arapça kelimelerle doldurunuz:
وَصَلَ [طَالِبٌ] شَابٌّ إِلَى [مَدِينَةِ] بَغْدَادَ.`,
  reading_qa: `Bağdat Nizâmiye Medresesi
جَلَسَ سَالِمٌ فِي حَلْقَةِ أُسْتَاذٍ حَكِيمٍ. فَتَحَ الْأُسْتَاذُ كِتَابَهُ وَقَالَ بِصَوْتٍ وَاضِحٍ: الْعِلْمُ نُورٌ يُضِيءُ الطَّرِيقَ، وَالصَّبْرُ مِفْتَاحُ الْفَهْمِ.
Soru: Hikmet sahibi üstadın bu sözünden çıkarılacak iki temel ders nedir?`,
  practice: `Bugünkü Arapça Çalışma Görevleri:
- Kasasü'n-Nebiyyîn'den 1 bölüm sesli oku
- Rearapça'da bugünkü tekrarlarını bitir
- Bilmediğin en az 5 kelimeyi "Bana Özel" listene ekle`,
};

const TYPE_ICONS: Record<BonusAssignmentType, typeof Sparkles> = {
  quiz: ClipboardCheck,
  translation: Languages,
  fill_irab: PenLine,
  reading_qa: BookOpen,
  practice: ListChecks,
};

function computeExpiresAt(preset: ExpiryPreset): string | null {
  if (preset === "none") return null;
  const d = new Date();
  if (preset === "today") {
    d.setHours(23, 59, 59, 999);
    return d.toISOString();
  }
  if (preset === "3days") {
    d.setDate(d.getDate() + 3);
    return d.toISOString();
  }
  d.setDate(d.getDate() + 7);
  return d.toISOString();
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SubmissionReviewCard({
  submission,
  onApproved,
}: {
  submission: TeacherBonusSubmission;
  onApproved: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const initialScore =
    submission.teacherScore ??
    submission.autoScore ??
    (submission.status === "approved" ? 100 : 85);
  const [score, setScore] = useState<number>(initialScore);
  const [feedback, setFeedback] = useState<string>(
    submission.teacherFeedback ?? "",
  );
  const [correction, setCorrection] = useState<string>(
    submission.teacherCorrection ?? "",
  );
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const previewXp = calculateBonusXpFromScore(submission.assignmentMaxXp, score);
  const typeMeta = BONUS_ASSIGNMENT_TYPE_META[submission.assignmentType];

  const quizSummary =
    submission.assignmentType === "quiz"
      ? computeQuizAutoScore(
          (submission.assignmentContent as BonusQuizContent).questions ?? [],
          submission.answers.selectedOptions,
        )
      : null;

  const fillSummary =
    submission.assignmentType === "fill_irab"
      ? computeFillIrabAutoScore(
          submission.assignmentContent as BonusFillIrabContent,
          submission.answers.itemAnswers,
        )
      : null;

  const handleCopyStudentToCorrection = () => {
    const formatted = formatStudentAnswerForCorrection(
      submission.assignmentType,
      submission.assignmentContent,
      submission.answers,
    );
    setCorrection(formatted);
  };

  const handleApprove = () => {
    setStatusMsg(null);
    startTransition(async () => {
      const res = await approveBonusSubmissionAction({
        submissionId: submission.id,
        score,
        feedback,
        correction,
        maxXpFallback: submission.assignmentMaxXp,
      });
      if (!res.ok) {
        setStatusMsg({
          type: "err",
          text: res.error ?? "Onaylanamadı.",
        });
        return;
      }
      setStatusMsg({
        type: "ok",
        text: `Onaylandı! Öğrenciye +${res.xpAwarded ?? previewXp} XP verildi (100 üzerinden not öğrenciye gizli tutulur).`,
      });
      onApproved();
    });
  };

  return (
    <article
      className={`rounded-2xl border p-5 shadow-xs ${
        submission.status === "submitted"
          ? "border-amber-300 bg-white"
          : "border-emerald-200 bg-emerald-50/30"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-extrabold text-primary">
              {typeMeta.shortLabel}
            </span>
            {submission.status === "submitted" ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                Onay Bekliyor
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                {submission.autoGraded
                  ? `⚡ Otomatik Değerlendirildi · +${submission.xpAwarded} XP`
                  : `Onaylandı · +${submission.xpAwarded} XP`}
                {submission.teacherScore !== null
                  ? ` (Gizli Not: ${submission.teacherScore}/100)`
                  : submission.autoGraded && submission.autoScore !== null
                    ? ` (${submission.autoScore}/100)`
                    : ""}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-base font-black text-ink">
            {submission.studentName} —{" "}
            <span className="text-primary">{submission.assignmentTitle}</span>
          </h3>
          <p className="text-xs text-surface-muted">
            Gönderim: {formatShortDate(submission.updatedAt)} · Azami Ödül:{" "}
            {submission.assignmentMaxXp} XP
          </p>
        </div>

        {quizSummary && quizSummary.total > 0 && (
          <div className="rounded-xl border border-primary/20 bg-primary-light/50 px-3 py-1.5 text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-surface-muted">
              Otomatik Test Özeti
            </p>
            <p className="text-sm font-black text-primary">
              {quizSummary.correct} / {quizSummary.total} doğru ({quizSummary.score}
              /100)
            </p>
          </div>
        )}
        {fillSummary && fillSummary.gradedCount > 0 && (
          <div className="rounded-xl border border-primary/20 bg-primary-light/50 px-3 py-1.5 text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-surface-muted">
              Otomatik Boşluk Özeti
            </p>
            <p className="text-sm font-black text-primary">
              {fillSummary.correct} / {fillSummary.gradedCount} doğru (
              {fillSummary.score}/100)
            </p>
          </div>
        )}
      </div>

      {/* Öğrencinin Yanıtı */}
      <div className="mt-4 rounded-xl border border-cream-border bg-surface p-3.5 text-sm">
        <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
          Öğrencinin Cevabı
        </p>

        {submission.assignmentType === "quiz" && (
          <div className="space-y-2">
            {(
              (submission.assignmentContent as BonusQuizContent).questions ?? []
            ).map((q, i) => {
              const picked = submission.answers.selectedOptions?.[q.id];
              const isRight = picked === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className="rounded-lg border border-cream-border bg-white px-3 py-2 text-xs"
                >
                  <p className="font-bold text-ink">
                    {i + 1}. {q.question}
                  </p>
                  <p
                    className={`mt-1 font-semibold ${
                      isRight ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    Seçim:{" "}
                    {typeof picked === "number"
                      ? (q.options[picked] ?? "—")
                      : "Boş"}{" "}
                    {isRight
                      ? "✓"
                      : `✗ (Doğrusu: ${q.options[q.correctIndex] ?? "—"})`}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {(submission.assignmentType === "translation" ||
          submission.assignmentType === "reading_qa") && (
          <p className="whitespace-pre-wrap font-medium leading-relaxed text-ink">
            {submission.answers.text?.trim() || "(Metin girilmemiş)"}
          </p>
        )}

        {submission.assignmentType === "fill_irab" && (
          <div className="space-y-1.5">
            {(
              (submission.assignmentContent as BonusFillIrabContent).items ?? []
            ).map((item, i) => {
              const res = fillSummary?.itemResults[item.id];
              const hasKey = Boolean(res?.expected);
              return (
                <div key={item.id} className="text-xs">
                  <span className="font-bold text-surface-muted">
                    {i + 1}. {item.prompt}:
                  </span>{" "}
                  <span
                    className={`font-bold ${
                      !hasKey
                        ? "text-ink"
                        : res?.isCorrect
                          ? "text-emerald-700"
                          : "text-red-700"
                    }`}
                  >
                    {submission.answers.itemAnswers?.[item.id]?.trim() || "(boş)"}
                    {hasKey &&
                      (res?.isCorrect
                        ? " ✓"
                        : ` ✗ (Doğrusu: ${res?.expected ?? "—"})`)}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {submission.assignmentType === "practice" && (
          <div className="space-y-1.5 text-xs">
            {(
              (submission.assignmentContent as BonusPracticeContent).checklist ??
              []
            ).map((item, i) => {
              const done = (submission.answers.checkedIndices ?? []).includes(i);
              return (
                <p
                  key={i}
                  className={
                    done ? "font-bold text-emerald-700" : "text-surface-muted"
                  }
                >
                  {done ? "✓" : "○"} {item}
                </p>
              );
            })}
            {submission.answers.text?.trim() && (
              <p className="mt-2 rounded-lg bg-white p-2 font-medium text-ink">
                Öğrenci notu: {submission.answers.text.trim()}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Öğretmen Değerlendirme Formu */}
      <div className="mt-4 space-y-3 border-t border-cream-border pt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-ink">
              <span>Öğretmen Notu (0–100)</span>
              <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                <EyeOff className="h-3 w-3" /> Öğrenciye gizli
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) =>
                  setScore(
                    Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  )
                }
                className="w-20 rounded-xl border border-cream-border bg-surface px-3 py-2 text-center text-base font-black text-primary outline-none focus:border-primary"
              />
              <div className="flex flex-wrap gap-1">
                {[100, 90, 80, 70, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setScore(preset)}
                    className={`rounded-lg px-2 py-1 text-xs font-bold ${
                      score === preset
                        ? "bg-primary text-white"
                        : "bg-surface text-ink hover:bg-cream"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-2.5">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                Kazanılacak Bonus XP
              </p>
              <p className="text-[11px] text-amber-800">
                {score}/100 × {submission.assignmentMaxXp} XP
              </p>
            </div>
            <span className="text-2xl font-black text-primary">
              +{previewXp} XP
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-ink">
              Düzeltilmiş Metin / Düzeltmeler (Öğrenci görür)
            </label>
            <button
              type="button"
              onClick={handleCopyStudentToCorrection}
              className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary-light px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary hover:text-white"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              Öğrenci cevabını kopyala &amp; üzerinde düzelt
            </button>
          </div>
          <textarea
            rows={3}
            value={correction}
            onChange={(e) => setCorrection(e.target.value)}
            placeholder="Doğru tercümeyi, i'rab düzeltmesini veya öğrenci cevabındaki tashihleri buraya yazabilirsiniz..."
            className="w-full rounded-xl border border-cream-border bg-surface p-3 text-sm text-ink outline-none focus:border-primary"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-extrabold text-ink">
            Öğretmen Geri Bildirimi (Öğrenci görür)
          </label>
          <textarea
            rows={2}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Örn: Gayet güzel olmuş, yalnızca şu kelimenin fiil çekimine dikkat edelim..."
            className="w-full rounded-xl border border-cream-border bg-surface p-3 text-sm text-ink outline-none focus:border-primary"
          />
        </div>

        {statusMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              statusMsg.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={isPending}
            onClick={handleApprove}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-dark disabled:opacity-40"
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            {isPending
              ? "Kaydediliyor..."
              : submission.status === "approved"
                ? `Değerlendirmeyi Güncelle (+${previewXp} XP)`
                : `Onayla ve +${previewXp} XP Ver`}
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * Öğrencinin ana sayfadaki açılır pencerede göreceği birebir canlı önizleme.
 */
function StudentPreviewBody({
  draft,
  quizCorrectOverrides,
  onQuizCorrectChange,
  fillAnswerOverrides,
  onFillAnswerChange,
}: {
  draft: SmartParsedBonusAssignment;
  quizCorrectOverrides?: Record<number, number>;
  onQuizCorrectChange?: (qIdx: number, optIdx: number) => void;
  fillAnswerOverrides?: Record<number, string>;
  onFillAnswerChange?: (idx: number, val: string) => void;
}) {
  if (draft.assignmentType === "quiz") {
    const questions = (draft.content as BonusQuizContent).questions ?? [];
    return (
      <div className="space-y-2.5">
        {questions.map((q, qIdx) => {
          const activeCorrect =
            quizCorrectOverrides && qIdx in quizCorrectOverrides
              ? quizCorrectOverrides[qIdx]
              : q.correctIndex;
          return (
            <div
              key={q.id}
              className="min-w-0 space-y-2 rounded-2xl border border-[#E7DCC7] bg-white p-3"
            >
              <p className="break-words text-xs font-black leading-relaxed text-ink sm:text-sm">
                {qIdx + 1}. {q.question}
              </p>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {q.options.map((opt, oIdx) => {
                  const isCorrect = oIdx === activeCorrect;
                  const optIsAr = /[\u0600-\u06FF]/.test(opt) && !/[çğıöşüÇĞİÖŞÜ]/.test(opt);
                  return (
                    <button
                      key={oIdx}
                      type="button"
                      onClick={() => onQuizCorrectChange?.(qIdx, oIdx)}
                      title="Doğru şık olarak işaretlemek için tıkla"
                      className={`flex w-full min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                        isCorrect
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                          : "border-cream-border bg-surface text-ink hover:border-primary/40"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : "bg-white text-slate-600"
                        }`}
                      >
                        {String.fromCharCode(65 + oIdx)}
                      </span>
                      <span
                        dir={optIsAr ? "rtl" : "ltr"}
                        className={`min-w-0 flex-1 break-words whitespace-normal ${
                          optIsAr ? "font-arabic text-right text-base leading-snug" : ""
                        }`}
                      >
                        {opt}
                      </span>
                      {isCorrect && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                          strokeWidth={3}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              {q.explanation && (
                <p className="break-words rounded-lg bg-primary-light/50 px-2.5 py-1.5 text-[11px] font-medium text-primary">
                  Açıklama: {q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (draft.assignmentType === "translation") {
    const content = draft.content as BonusTranslationContent;
    const isArSource = content.direction === "ar-to-tr";
    return (
      <div className="space-y-2.5">
        <div className="rounded-2xl border border-[#E7DCC7] bg-white p-4">
          <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-primary">
            {isArSource
              ? "Arapça → Türkçe Tercüme"
              : "Türkçe → Arapça Tercüme"}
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
        <div className="rounded-2xl border border-dashed border-[#D8CBB3] bg-white/70 px-3.5 py-3 text-xs text-surface-muted">
          Öğrenci buraya tercümesini yazıp gönderecek…
        </div>
      </div>
    );
  }

  if (draft.assignmentType === "fill_irab") {
    const content = draft.content as BonusFillIrabContent;
    const hasPassage = Boolean(content.passageAr?.trim());
    return (
      <div className="space-y-2.5">
        {(hasPassage || content.instruction) && (
          <div className="rounded-2xl border border-[#E7DCC7] bg-white p-4">
            {content.instruction && (
              <p className={`text-[11px] font-bold text-primary ${hasPassage ? "mb-1.5" : ""}`}>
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
        <div className="space-y-1.5">
          {content.items.map((it, i) => {
            const currentAns =
              fillAnswerOverrides && i in fillAnswerOverrides
                ? fillAnswerOverrides[i]
                : (getFillIrabExpectedAnswer(it) ?? "");
            const promptIsAr =
              /[\u0600-\u06FF]/.test(it.prompt) && !/[çğıöşüÇĞİÖŞÜ]/.test(it.prompt);
            return (
              <div
                key={it.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7DCC7] bg-white px-3 py-2 text-xs"
              >
                <span
                  dir={promptIsAr ? "rtl" : "ltr"}
                  className={`min-w-0 flex-1 break-words font-bold text-ink ${
                    promptIsAr ? "font-arabic text-right text-base" : ""
                  }`}
                >
                  {i + 1}. {it.prompt}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[10px] font-bold text-surface-muted">
                    Doğru cevap:
                  </span>
                  <input
                    type="text"
                    value={currentAns}
                    onChange={(e) => onFillAnswerChange?.(i, e.target.value)}
                    placeholder="Boş → hoca onayı"
                    className="w-36 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-xs font-bold text-emerald-950 outline-none focus:border-primary"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (draft.assignmentType === "reading_qa") {
    const content = draft.content as BonusReadingQaContent;
    return (
      <div className="space-y-2.5">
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
        </div>
        <div className="rounded-2xl border border-[#E7DCC7] bg-white p-3.5">
          <p className="text-xs font-black text-primary">{content.question}</p>
          <p className="mt-2 rounded-xl border border-dashed border-[#D8CBB3] bg-surface px-3 py-2 text-[11px] text-surface-muted">
            Öğrenci buraya cevabını / özetini yazacak…
          </p>
        </div>
      </div>
    );
  }

  const content = draft.content as BonusPracticeContent;
  return (
    <div className="space-y-1.5 rounded-2xl border border-[#E7DCC7] bg-white p-3.5">
      {content.checklist.map((item, idx) => (
        <div
          key={idx}
          className="flex items-center gap-2.5 rounded-xl border border-cream-border bg-surface px-3 py-2 text-xs font-bold text-ink"
        >
          <span className="h-4 w-4 shrink-0 rounded border border-slate-300 bg-white" />
          <span>{item}</span>
        </div>
      ))}
      {content.resourceUrl && (
        <p className="pt-1 text-[11px] font-bold text-primary">
          Bağlantı: {content.resourceUrl}
        </p>
      )}
    </div>
  );
}

export default function BonusAssignmentsStudioClient({
  assignments,
  submissions,
  students,
  schemaMissing,
}: BonusAssignmentsStudioClientProps) {
  const router = useRouter();
  const pendingReviewCount = useMemo(
    () => submissions.filter((s) => s.status === "submitted").length,
    [submissions],
  );
  const [activeTab, setActiveTab] = useState<StudioTab>(
    pendingReviewCount > 0 ? "review" : "create",
  );
  const [isPending, startTransition] = useTransition();

  // ---- TEK AKILLI YAPIŞTIRMA KUTUSU + ÖNİZLEME STATE ----
  const [rawPaste, setRawPaste] = useState("");
  const [forcedType, setForcedType] = useState<BonusAssignmentType | null>(null);
  const [titleOverride, setTitleOverride] = useState<string | null>(null);
  const [descOverride, setDescOverride] = useState<string | null>(null);
  const [xpOverride, setXpOverride] = useState<number | null>(null);
  const [quizCorrectOverrides, setQuizCorrectOverrides] = useState<
    Record<number, number>
  >({});
  const [fillAnswerOverrides, setFillAnswerOverrides] = useState<
    Record<number, string>
  >({});
  const [targetMode, setTargetMode] = useState<BonusTargetMode>("all");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>("today");
  const [tweakOpen, setTweakOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [formMsg, setFormMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const smartResult = useMemo(
    () => parseSmartBonusAssignment(rawPaste, forcedType),
    [forcedType, rawPaste],
  );
  const parsedDraft = smartResult.parsed;

  const finalContent = useMemo<BonusAssignmentContent | null>(() => {
    if (!parsedDraft) return null;
    if (parsedDraft.assignmentType === "quiz") {
      const qc = parsedDraft.content as BonusQuizContent;
      const questions = (qc.questions ?? []).map((q, qIdx) =>
        qIdx in quizCorrectOverrides
          ? { ...q, correctIndex: quizCorrectOverrides[qIdx] }
          : q,
      );
      return { questions } satisfies BonusQuizContent;
    }
    if (parsedDraft.assignmentType === "fill_irab") {
      const fc = parsedDraft.content as BonusFillIrabContent;
      const items = (fc.items ?? []).map((item, idx) => {
        if (!(idx in fillAnswerOverrides)) return item;
        const trimmed = fillAnswerOverrides[idx].trim();
        return {
          ...item,
          expectedAnswer: trimmed || undefined,
        };
      });
      return { ...fc, items } satisfies BonusFillIrabContent;
    }
    return parsedDraft.content;
  }, [fillAnswerOverrides, parsedDraft, quizCorrectOverrides]);

  const draftIsAutoGraded = useMemo(
    () =>
      Boolean(
        parsedDraft &&
          finalContent &&
          isAutoGradableAssignment(parsedDraft.assignmentType, finalContent),
      ),
    [finalContent, parsedDraft],
  );

  const finalTitle =
    titleOverride !== null ? titleOverride : (parsedDraft?.title ?? "");
  const finalDescription =
    descOverride !== null ? descOverride : (parsedDraft?.description ?? "");
  const finalXp = xpOverride !== null ? xpOverride : (parsedDraft?.maxXp ?? 50);

  const handlePasteChange = (nextText: string) => {
    setRawPaste(nextText);
    setForcedType(null);
    setTitleOverride(null);
    setDescOverride(null);
    setXpOverride(null);
    setQuizCorrectOverrides({});
    setFillAnswerOverrides({});
    setFormMsg(null);
  };

  const handleSwitchDetectedType = (nextType: BonusAssignmentType) => {
    setForcedType(nextType);
    setTitleOverride(null);
    setDescOverride(null);
    setXpOverride(null);
    setQuizCorrectOverrides({});
    setFillAnswerOverrides({});
    setFormMsg(null);
  };

  const handleCopyPrompt = async () => {
    const prompt = buildBonusQuizAiPrompt("Arapça / İslami İlimler");
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handlePublish = () => {
    setFormMsg(null);
    if (!parsedDraft) {
      setFormMsg({
        type: "err",
        text: "Önce yukarıdaki kutuya bir ödev metni veya soru yapıştırın.",
      });
      return;
    }
    if (!finalTitle.trim()) {
      setFormMsg({ type: "err", text: "Ödev başlığı boş olamaz." });
      return;
    }

    startTransition(async () => {
      const res = await createBonusAssignmentAction({
        title: finalTitle.trim(),
        assignmentType: parsedDraft.assignmentType,
        description: finalDescription.trim() || undefined,
        content: finalContent ?? parsedDraft.content,
        targetMode,
        targetStudentIds: selectedStudentIds,
        maxXp: finalXp,
        expiresAt: computeExpiresAt(expiryPreset),
      });

      if (!res.ok) {
        setFormMsg({
          type: "err",
          text: res.error ?? "Ödev yayınlanamadı.",
        });
        return;
      }

      setFormMsg({
        type: "ok",
        text: `"${finalTitle.trim()}" yayınlandı! Öğrencilerin ana sayfasındaki parlayan görev butonunda hemen görünecektir.`,
      });
      setRawPaste("");
      setForcedType(null);
      setTitleOverride(null);
      setDescOverride(null);
      setXpOverride(null);
      setQuizCorrectOverrides({});
      setFillAnswerOverrides({});
      setTweakOpen(false);
      router.refresh();
    });
  };

  const submissionCountByAssignment = useMemo(() => {
    const map = new Map<string, { total: number; pending: number }>();
    for (const s of submissions) {
      const cur = map.get(s.assignmentId) ?? { total: 0, pending: 0 };
      cur.total += 1;
      if (s.status === "submitted") cur.pending += 1;
      map.set(s.assignmentId, cur);
    }
    return map;
  }, [submissions]);

  return (
    <div className="space-y-6">
      {schemaMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold">
              Supabase&apos;te <code>bonus_assignments</code> tabloları henüz
              oluşturulmamış.
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              Ödev yayınlayıp onaylayabilmek için projedeki{" "}
              <code>supabase/migrations/20261212_bonus_assignments.sql</code>{" "}
              dosyasını Supabase SQL Editor&apos;da bir kez çalıştırın.
            </p>
          </div>
        </div>
      )}

      {/* Özet Kartları */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-cream-border bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-bold text-surface-muted">
            Aktif Ödevler
          </p>
          <p className="mt-0.5 text-2xl font-black text-primary">
            {assignments.filter((a) => a.isActive).length}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-bold text-surface-muted">
            Onay Bekleyen
          </p>
          <p className="mt-0.5 text-2xl font-black text-amber-600">
            {pendingReviewCount}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-3.5 shadow-xs">
          <p className="text-[11px] font-bold text-surface-muted">
            Toplam Yanıt
          </p>
          <p className="mt-0.5 text-2xl font-black text-emerald-700">
            {submissions.length}
          </p>
        </div>
      </div>

      {/* Sekme Çubuğu */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("create")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
            activeTab === "create"
              ? "bg-primary text-white shadow-sm"
              : "border border-cream-border bg-white text-ink hover:border-primary"
          }`}
        >
          <Wand2 className="h-4 w-4" aria-hidden="true" />
          Hızlı Ödev Oluştur
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("review")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
            activeTab === "review"
              ? "bg-primary text-white shadow-sm"
              : "border border-cream-border bg-white text-ink hover:border-primary"
          }`}
        >
          <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          Değerlendirme &amp; Düzeltme
          {pendingReviewCount > 0 && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-ink">
              {pendingReviewCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("list")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
            activeTab === "list"
              ? "bg-primary text-white shadow-sm"
              : "border border-cream-border bg-white text-ink hover:border-primary"
          }`}
        >
          <ListChecks className="h-4 w-4" aria-hidden="true" />
          Yayınlananlar ({assignments.length})
        </button>
      </div>

      {/* ====================================================================
          1. TEK KUTU AKILLI ÖDEV OLUŞTURUCU + CANLI ÖNİZLEME
         ==================================================================== */}
      {activeTab === "create" && (
        <div className="space-y-5">
          {/* Akıllı Yapıştırma Kutusu */}
          <section className="rounded-3xl border border-cream-border bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-black text-primary">
                    Ödevi Tek Kutuya Yapıştır
                  </h2>
                  <p className="text-xs text-surface-muted">
                    Test, tercüme, i&apos;rab/boşluk, okuma sorusu, görev listesi
                    veya JSON — türünü, başlığını ve XP&apos;sini otomatik algılar.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary-light px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> AI Şablonu
                  </>
                )}
              </button>
            </div>

            {/* Hızlı Örnek Çipleri */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-surface-muted">
                Örnek dene:
              </span>
              {(
                Object.keys(BONUS_ASSIGNMENT_TYPE_META) as BonusAssignmentType[]
              ).map((t) => {
                const Icon = TYPE_ICONS[t];
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handlePasteChange(SAMPLE_SNIPPETS[t])}
                    className="inline-flex items-center gap-1 rounded-full border border-cream-border bg-surface px-2.5 py-1 text-[11px] font-bold text-ink transition-colors hover:border-primary hover:text-primary"
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    {BONUS_ASSIGNMENT_TYPE_META[t].shortLabel}
                  </button>
                );
              })}
              {rawPaste && (
                <button
                  type="button"
                  onClick={() => handlePasteChange("")}
                  className="ml-auto text-[11px] font-bold text-red-600 hover:underline"
                >
                  Temizle
                </button>
              )}
            </div>

            <textarea
              rows={7}
              value={rawPaste}
              onChange={(e) => handlePasteChange(e.target.value)}
              placeholder={`Ödevini buraya yapıştır veya yaz...\n\n• Test soruları (1. Soru? / A) ... / B) *Doğru)\n• Arapça tercüme metni\n• İ'rab / [boşluk] cümlesi\n• Okuma parçası + Soru: ...\n• Madde madde görev listesi (- Görev 1)`}
              className="mt-3 w-full rounded-2xl border-2 border-cream-border bg-surface p-4 text-sm leading-relaxed text-ink outline-none transition-colors focus:border-primary"
            />
          </section>

          {/* Tek Tıkla Tür Değiştirici (Algılanan tür istenenden farklıysa) */}
          {rawPaste.trim().length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-cream-border bg-white px-3.5 py-2.5 shadow-2xs">
              <span className="text-[11px] font-extrabold text-surface-muted">
                Algılanan tür:
              </span>
              {(
                Object.keys(BONUS_ASSIGNMENT_TYPE_META) as BonusAssignmentType[]
              ).map((t) => {
                const Icon = TYPE_ICONS[t];
                const isActive =
                  (forcedType ?? parsedDraft?.assignmentType) === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleSwitchDetectedType(t)}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isActive
                        ? "border-primary bg-primary text-white shadow-2xs"
                        : "border-cream-border bg-surface text-ink hover:border-primary hover:text-primary"
                    }`}
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    {BONUS_ASSIGNMENT_TYPE_META[t].shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          {smartResult.error && !parsedDraft && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-950">
              {smartResult.error}
            </div>
          )}

          {/* Canlı Önizleme ve Tek Tıkla Yayınlama Kartı */}
          {parsedDraft && (
            <section className="overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] shadow-md">
              {/* Otomatik Algılama Başlığı */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DCC7] bg-gradient-to-r from-[#0F2A4A] via-[#1B4980] to-[#0F2A4A] px-5 py-3.5 text-white">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-[#F4CC76]" aria-hidden="true" />
                  <span className="text-sm font-black">
                    Öğrenci Önizlemesi — Yayına Hazır
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-[#F4CC76]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {parsedDraft.detectedReason}
                </span>
              </div>

              <div className="space-y-4 p-5">
                {/* Otomatik Hazırlanan Başlık, Tür & XP Satırı (Doğrudan düzenlenebilir) */}
                <div className="grid gap-3 rounded-2xl border border-[#E7DCC7] bg-white p-3.5 sm:grid-cols-[1fr_auto]">
                  <div>
                    <label
                      htmlFor="smart-title-input"
                      className="block text-[10px] font-extrabold uppercase tracking-wider text-surface-muted"
                    >
                      Otomatik Başlık (İstersen değiştir)
                    </label>
                    <input
                      id="smart-title-input"
                      type="text"
                      value={finalTitle}
                      onChange={(e) => setTitleOverride(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-base font-black text-ink outline-none focus:text-primary"
                    />
                  </div>

                  <div className="flex items-center gap-2 border-t border-slate-100 pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
                    <div>
                      <label
                        htmlFor="smart-xp-input"
                        className="block text-[10px] font-extrabold uppercase tracking-wider text-surface-muted"
                      >
                        Azami XP
                      </label>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span className="text-sm font-black text-amber-700">+</span>
                        <input
                          id="smart-xp-input"
                          type="number"
                          min={0}
                          max={500}
                          step={5}
                          value={finalXp}
                          onChange={(e) =>
                            setXpOverride(
                              Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                            )
                          }
                          className="w-16 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-center text-sm font-black text-primary outline-none focus:border-primary"
                        />
                        <span className="text-xs font-black text-primary">XP</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Değerlendirme Modu Bilgisi */}
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                    draftIsAutoGraded
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-amber-200 bg-amber-50 text-amber-950"
                  }`}
                >
                  {draftIsAutoGraded ? (
                    <>
                      <Zap className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        Otomatik Kontrol: Öğrenci gönderir göndermez doğru/yanlışlarını
                        görür ve bonus XP&apos;sini anında alır.
                      </span>
                    </>
                  ) : (
                    <>
                      <FileCheck2 className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Öğretmen Değerlendirmeli: Öğrenci cevabını gönderdikten sonra
                        geri bildirim ve düzeltmenizle onaylayıp XP verirsiniz.
                      </span>
                    </>
                  )}
                </div>

                {/* Quiz'de cevap anahtarı eksikse tek tıkla işaretleme hatırlatması */}
                {parsedDraft.assignmentType === "quiz" &&
                  (parsedDraft.missingAnswerCount ?? 0) > 0 && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        {parsedDraft.missingAnswerCount} soruda doğru şık metinde
                        işaretli değildi (varsayılan A seçildi). Aşağıdaki önizlemede
                        doğru şıkkın üzerine dokunarak tek tıkla düzeltebilirsiniz.
                      </span>
                    </div>
                  )}

                {/* Birebir Öğrenci Önizleme İçeriği */}
                <div className="min-w-0">
                  {finalDescription && (
                    <p className="mb-2.5 rounded-xl border border-[#E7DCC7] bg-white px-3.5 py-2 text-xs font-medium text-surface-muted">
                      {finalDescription}
                    </p>
                  )}
                  <StudentPreviewBody
                    draft={parsedDraft}
                    quizCorrectOverrides={quizCorrectOverrides}
                    onQuizCorrectChange={(qIdx, optIdx) =>
                      setQuizCorrectOverrides((prev) => ({
                        ...prev,
                        [qIdx]: optIdx,
                      }))
                    }
                    fillAnswerOverrides={fillAnswerOverrides}
                    onFillAnswerChange={(idx, val) =>
                      setFillAnswerOverrides((prev) => ({ ...prev, [idx]: val }))
                    }
                  />
                </div>

                {/* İsteğe Bağlı Açılır Ayarlar: Süre, Hedef Öğrenci, Yönerge */}
                <div className="rounded-2xl border border-[#E7DCC7] bg-white">
                  <button
                    type="button"
                    onClick={() => setTweakOpen((prev) => !prev)}
                    aria-expanded={tweakOpen}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-ink"
                  >
                    <span>
                      Süre &amp; Hedef:{" "}
                      <span className="text-primary">
                        {expiryPreset === "today"
                          ? "Bugün"
                          : expiryPreset === "3days"
                            ? "3 Gün"
                            : expiryPreset === "7days"
                              ? "7 Gün"
                              : "Süresiz"}
                        {" · "}
                        {targetMode === "all"
                          ? "Tüm Öğrenciler"
                          : `${selectedStudentIds.length} Seçili Öğrenci`}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-surface-muted transition-transform ${
                        tweakOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {tweakOpen && (
                    <div className="space-y-3 border-t border-slate-100 p-4">
                      <div>
                        <label className="mb-1 block text-[11px] font-extrabold text-surface-muted">
                          Kısa Yönerge (İsteğe Bağlı)
                        </label>
                        <input
                          type="text"
                          value={finalDescription}
                          onChange={(e) => setDescOverride(e.target.value)}
                          placeholder="Öğrenciye kısa not..."
                          className="w-full rounded-xl border border-cream-border bg-surface px-3 py-2 text-xs text-ink outline-none focus:border-primary"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <span className="mb-1 block text-[11px] font-extrabold text-surface-muted">
                            Geçerlilik Süresi
                          </span>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                { id: "today", label: "Bugün" },
                                { id: "3days", label: "3 Gün" },
                                { id: "7days", label: "7 Gün" },
                                { id: "none", label: "Süresiz" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setExpiryPreset(opt.id)}
                                className={`rounded-lg border py-1.5 text-[11px] font-bold ${
                                  expiryPreset === opt.id
                                    ? "border-primary bg-primary text-white"
                                    : "border-cream-border bg-surface text-ink"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <span className="mb-1 block text-[11px] font-extrabold text-surface-muted">
                            Hedef Kitle
                          </span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setTargetMode("all")}
                              className={`flex-1 rounded-lg border py-1.5 text-[11px] font-bold ${
                                targetMode === "all"
                                  ? "border-primary bg-primary text-white"
                                  : "border-cream-border bg-surface text-ink"
                              }`}
                            >
                              Tüm Öğrenciler
                            </button>
                            <button
                              type="button"
                              onClick={() => setTargetMode("selected")}
                              className={`flex-1 rounded-lg border py-1.5 text-[11px] font-bold ${
                                targetMode === "selected"
                                  ? "border-primary bg-primary text-white"
                                  : "border-cream-border bg-surface text-ink"
                              }`}
                            >
                              Seçili ({selectedStudentIds.length})
                            </button>
                          </div>
                        </div>
                      </div>

                      {targetMode === "selected" && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {students.length === 0 ? (
                            <p className="text-xs text-surface-muted">
                              Henüz izinli öğrenci yok; Tüm Öğrenciler
                              seçeneğini kullanabilirsiniz.
                            </p>
                          ) : (
                            students.map((st) => {
                              const checked = selectedStudentIds.includes(st.id);
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedStudentIds((prev) =>
                                      checked
                                        ? prev.filter((id) => id !== st.id)
                                        : [...prev, st.id],
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold ${
                                    checked
                                      ? "border-primary bg-primary text-white"
                                      : "border-cream-border bg-surface text-ink"
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                  {st.fullName}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {formMsg && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs font-bold ${
                      formMsg.type === "ok"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-red-200 bg-red-50 text-red-700"
                    }`}
                  >
                    {formMsg.text}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isPending}
                  onClick={handlePublish}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-6 py-3 text-sm font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5 disabled:opacity-40"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {isPending
                    ? "Yayınlanıyor..."
                    : `Önizleme Tamam — Bonus Ödevi Yayınla (+${finalXp} XP)`}
                </button>
              </div>
            </section>
          )}

          {!parsedDraft && formMsg && (
            <div
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
                formMsg.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {formMsg.text}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          2. DEĞERLENDİRME & DÜZELTME SEKMESİ
         ==================================================================== */}
      {activeTab === "review" && (
        <div className="space-y-4">
          {submissions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <CheckCircle2
                className="mx-auto h-10 w-10 text-emerald-500"
                aria-hidden="true"
              />
              <p className="mt-3 text-base font-bold text-ink">
                Henüz öğrenci gönderimi yok.
              </p>
              <p className="mt-1 text-xs text-surface-muted">
                Öğrenciler ana sayfadaki parlayan bonus butonundan ödev
                gönderdiğinde burada anında görünecektir.
              </p>
            </div>
          ) : (
            submissions.map((sub) => (
              <SubmissionReviewCard
                key={sub.id}
                submission={sub}
                onApproved={() => router.refresh()}
              />
            ))
          )}
        </div>
      )}

      {/* ====================================================================
          3. YAYINLANAN ÖDEVLER LİSTESİ
         ==================================================================== */}
      {activeTab === "list" && (
        <div className="space-y-3">
          {assignments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-surface-muted">
              Henüz oluşturulmuş bir bonus ödev yok.
            </div>
          ) : (
            assignments.map((asg) => {
              const counts = submissionCountByAssignment.get(asg.id) ?? {
                total: 0,
                pending: 0,
              };
              const meta = BONUS_ASSIGNMENT_TYPE_META[asg.assignmentType];
              return (
                <div
                  key={asg.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream-border bg-white p-4 shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-primary-light px-2.5 py-0.5 text-[10px] font-extrabold text-primary">
                        {meta.shortLabel}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          asg.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {asg.isActive ? "Aktif" : "Kapalı"}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                        Azami +{asg.maxXp} XP
                      </span>
                      <span className="text-[11px] font-semibold text-surface-muted">
                        · {counts.total} yanıt
                        {counts.pending > 0 ? ` (${counts.pending} bekliyor)` : ""}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-black text-ink">
                      {asg.title}
                    </h3>
                    <p className="text-[11px] text-surface-muted">
                      {asg.targetMode === "all"
                        ? "Tüm öğrenciler"
                        : `${asg.targetStudentIds.length} seçili öğrenci`}{" "}
                      · {formatShortDate(asg.createdAt)}
                      {asg.expiresAt
                        ? ` · Bitiş: ${formatShortDate(asg.expiresAt)}`
                        : " · Süresiz"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await toggleBonusAssignmentActiveAction(
                            asg.id,
                            !asg.isActive,
                          );
                          router.refresh();
                        })
                      }
                      className="rounded-xl border border-cream-border bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-primary"
                    >
                      {asg.isActive ? "Kapat" : "Yeniden Aç"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await deleteBonusAssignmentAction(asg.id);
                          router.refresh();
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Sil
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
