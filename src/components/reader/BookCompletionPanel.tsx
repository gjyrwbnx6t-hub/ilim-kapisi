"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Languages,
  Layers3,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import type { BookDocument } from "@/lib/book-types";
import { stripArabicTashkeel } from "@/lib/book-arabic";

type CompletionMode = "hub" | "quiz" | "flashcards";

interface BookCompletionPanelProps {
  book: BookDocument;
  madrasaSlug: string;
  showTashkeel: boolean;
  isDarkTheme: boolean;
  bestQuizScore: number | null;
  onQuizCompleted: (percent: number) => void;
  onSpeakArabic: (text: string) => void;
  onReturnToBook: () => void;
}

export default function BookCompletionPanel({
  book,
  madrasaSlug,
  showTashkeel,
  isDarkTheme,
  bestQuizScore,
  onQuizCompleted,
  onSpeakArabic,
  onReturnToBook,
}: BookCompletionPanelProps) {
  const [mode, setMode] = useState<CompletionMode>("hub");

  // Kavrama Testi state
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [showQuestionTranslation, setShowQuestionTranslation] = useState(false);

  // Bağımsız Hızlı Tekrar Kartı state (Rearapça'dan tamamen bağımsız)
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [knownCardIds, setKnownCardIds] = useState<string[]>([]);
  const [reviewCardIds, setReviewCardIds] = useState<string[]>([]);
  const [cardsFinished, setCardsFinished] = useState(false);

  const cardBg = isDarkTheme
    ? "border-[#284972] bg-[#112540] text-[#F5EFE4]"
    : "border-[#DFCEAE] bg-[#FFFDF9] text-[#0F2A4A]";
  const subtleBg = isDarkTheme
    ? "border-[#244166] bg-[#0D1E35] text-[#CBD6E4]"
    : "border-[#E6DAC4] bg-[#FAF6EE] text-[#4C5C6E]";

  const formatAr = (text: string) =>
    showTashkeel ? text : stripArabicTashkeel(text);

  const resetQuiz = () => {
    setQuizIndex(0);
    setSelectedOption(null);
    setCorrectCount(0);
    setQuizFinished(false);
    setShowQuestionTranslation(false);
  };

  const resetFlashcards = () => {
    setCardIndex(0);
    setCardFlipped(false);
    setKnownCardIds([]);
    setReviewCardIds([]);
    setCardsFinished(false);
  };

  // ------------------------------------------------------------------
  // 1. KİTAP SONU SEÇİM MERKEZİ
  // ------------------------------------------------------------------
  if (mode === "hub") {
    return (
      <section
        className={`mx-auto my-6 max-w-2xl rounded-3xl border-2 p-6 text-center shadow-lg sm:p-8 ${cardBg}`}
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#E5A93C] bg-gradient-to-b from-[#2E6DB0] to-[#163B68] text-[#F4CC76] shadow-md">
          <Award className="h-8 w-8" aria-hidden="true" />
        </div>

        <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-[#C88E26]">
          Kitap Tamamlandı
        </p>
        <h2 className="mt-1 text-2xl font-black tracking-tight">
          {book.titleTr}
        </h2>
        <p dir="rtl" className="font-arabic mt-1 text-lg opacity-80">
          {formatAr(book.titleAr)}
        </p>

        <p className="mx-auto mt-3 max-w-md text-sm opacity-75">
          Tebrikler! Okuma XP’si ve serin güncellendi. Şimdi bu kitabı pekiştirmek
          için aşağıdaki iki bağımsız çalışmadan birini seçebilirsin:
        </p>

        <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
          {/* 1. Seçenek: Kavrama Testi */}
          <button
            type="button"
            disabled={book.quiz.length === 0}
            onClick={() => {
              resetQuiz();
              setMode("quiz");
            }}
            className={`group flex flex-col items-center rounded-2xl border-2 p-5 text-center transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
              isDarkTheme
                ? "border-[#3B82C4]/60 bg-[#153156] hover:border-[#E5A93C]"
                : "border-[#C7D9EC] bg-[#EAF2FA]/75 hover:border-[#1D4E89]"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1D4E89] text-[#F4CC76] shadow-sm transition-transform group-hover:scale-105">
              <HelpCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="mt-3 text-base font-black">Kavrama Testi</span>
            <span className="mt-1 text-xs opacity-75">
              {book.quiz.length > 0
                ? `${book.quiz.length} soru · Metni anlama değerlendirmesi`
                : "Bu kitap için henüz test eklenmedi"}
            </span>
            {bestQuizScore !== null && (
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#E5A93C]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#C88E26]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                En iyi skor: %{bestQuizScore}
              </span>
            )}
          </button>

          {/* 2. Seçenek: Bağımsız Hızlı Tekrar Kartı */}
          <button
            type="button"
            disabled={book.flashcards.length === 0}
            onClick={() => {
              resetFlashcards();
              setMode("flashcards");
            }}
            className={`group flex flex-col items-center rounded-2xl border-2 p-5 text-center transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
              isDarkTheme
                ? "border-[#E5A93C]/50 bg-[#1B314E] hover:border-[#F4CC76]"
                : "border-[#E3C88E] bg-[#FAF2E1]/85 hover:border-[#C88E26]"
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5A93C] text-[#0F2A4A] shadow-sm transition-transform group-hover:scale-105">
              <Layers3 className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="mt-3 text-base font-black">
              Hızlı Tekrar Kartı
            </span>
            <span className="mt-1 text-xs opacity-75">
              {book.flashcards.length > 0
                ? `${book.flashcards.length} kart · Rearapça’dan bağımsız hızlı tekrar`
                : "Bu kitap için henüz hızlı kart eklenmedi"}
            </span>
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReturnToBook}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${subtleBg}`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Metne Dön
          </button>
          <Link
            href={`/kutuphane/${madrasaSlug}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4E89] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163B68]"
          >
            Kütüphaneye Dön
          </Link>
        </div>
      </section>
    );
  }

  // ------------------------------------------------------------------
  // 2. KAVRAMA TESTİ
  // ------------------------------------------------------------------
  if (mode === "quiz") {
    const question = book.quiz[quizIndex];
    const scorePercent =
      book.quiz.length > 0
        ? Math.round((correctCount / book.quiz.length) * 100)
        : 0;

    if (quizFinished || !question) {
      return (
        <section
          className={`mx-auto my-6 max-w-xl rounded-3xl border-2 p-6 text-center shadow-lg sm:p-8 ${cardBg}`}
        >
          <CheckCircle2
            className="mx-auto h-12 w-12 text-[#E5A93C]"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-xl font-black">Kavrama Testi Tamamlandı</h3>
          <p className="mt-2 text-3xl font-black text-[#1D4E89]">
            {correctCount} / {book.quiz.length}{" "}
            <span className="text-base font-bold opacity-70">
              (%{scorePercent})
            </span>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={resetQuiz}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4E89] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#163B68]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Testi Tekrarla
            </button>
            <button
              type="button"
              onClick={() => setMode("hub")}
              className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${subtleBg}`}
            >
              Seçeneklere Dön
            </button>
          </div>
        </section>
      );
    }

    const answered = selectedOption !== null;

    const handleChoose = (optIdx: number) => {
      if (answered) return;
      setSelectedOption(optIdx);
      const isRight = optIdx === question.correctIndex;
      const nextCorrect = correctCount + (isRight ? 1 : 0);
      if (isRight) setCorrectCount(nextCorrect);
      if (quizIndex === book.quiz.length - 1) {
        const pct = Math.round((nextCorrect / book.quiz.length) * 100);
        onQuizCompleted(pct);
      }
    };

    const handleNextQuestion = () => {
      setShowQuestionTranslation(false);
      if (quizIndex < book.quiz.length - 1) {
        setQuizIndex((prev) => prev + 1);
        setSelectedOption(null);
      } else {
        setQuizFinished(true);
      }
    };

    return (
      <section
        className={`mx-auto my-6 max-w-2xl rounded-3xl border-2 p-5 shadow-lg sm:p-7 ${cardBg}`}
      >
        <div className="flex items-center justify-between gap-2 text-xs font-extrabold opacity-75">
          <span>
            Kavrama Testi · Soru {quizIndex + 1} / {book.quiz.length}
          </span>
          <button
            type="button"
            onClick={() => setMode("hub")}
            className="underline hover:opacity-100"
          >
            Çık
          </button>
        </div>

        {question.questionAr ? (
          <div className="relative mt-4">
            <button
              type="button"
              onClick={() => setShowQuestionTranslation((prev) => !prev)}
              aria-expanded={showQuestionTranslation}
              title="Türkçe tercümesini görmek için tıklayın"
              className={`group w-full rounded-2xl px-3 py-2.5 text-right transition-colors ${
                showQuestionTranslation
                  ? isDarkTheme
                    ? "bg-[#193357]"
                    : "bg-[#FAF2E1]"
                  : isDarkTheme
                    ? "hover:bg-white/[0.04]"
                    : "hover:bg-black/[0.03]"
              }`}
            >
              <h3
                dir="rtl"
                className="font-arabic text-right text-xl font-bold leading-relaxed sm:text-2xl"
              >
                {formatAr(question.questionAr)}
              </h3>
              {question.questionTr && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold opacity-55 transition-opacity group-hover:opacity-90">
                  <Languages className="h-3 w-3" aria-hidden="true" />
                  {showQuestionTranslation
                    ? "Tercümeyi gizle"
                    : "Tercüme için soruya dokun"}
                </span>
              )}
            </button>

            {showQuestionTranslation && question.questionTr && (
              <div
                role="note"
                data-reader-interactive="true"
                className={`relative mt-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold leading-snug shadow-md ${
                  isDarkTheme
                    ? "border-[#3B82C4]/60 bg-[#0B1C32] text-[#E6EEF8]"
                    : "border-[#D9C49B] bg-[#FFF8EA] text-[#0F2A4A]"
                }`}
              >
                {/* Yukarı bakan baloncuk ok ucu */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-[6px] end-8 h-2.5 w-2.5 rotate-45 border-l border-t ${
                    isDarkTheme
                      ? "border-[#3B82C4]/60 bg-[#0B1C32]"
                      : "border-[#D9C49B] bg-[#FFF8EA]"
                  }`}
                />
                <div className="flex items-start justify-between gap-2">
                  <p>{question.questionTr}</p>
                  <button
                    type="button"
                    onClick={() => setShowQuestionTranslation(false)}
                    aria-label="Tercüme baloncuğunu kapat"
                    className="shrink-0 rounded-md p-0.5 opacity-55 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <h3 className="mt-4 text-base font-black leading-snug sm:text-lg">
            {question.questionTr}
          </h3>
        )}

        <div className="mt-4 space-y-2.5">
          {question.options.map((option, idx) => {
            const isSelected = selectedOption === idx;
            const isCorrect = idx === question.correctIndex;
            let stateStyle = isDarkTheme
              ? "border-[#284972] bg-[#0D1E35] hover:border-[#3B82C4]"
              : "border-[#E2D9C8] bg-[#FAF6EE] hover:border-[#1D4E89]";

            if (answered) {
              if (isCorrect) {
                stateStyle =
                  "border-emerald-500 bg-emerald-500/15 text-emerald-700 font-extrabold";
              } else if (isSelected && !isCorrect) {
                stateStyle =
                  "border-red-400 bg-red-500/15 text-red-600 font-bold";
              } else {
                stateStyle += " opacity-60";
              }
            }

            return (
              <button
                key={idx}
                type="button"
                dir="rtl"
                disabled={answered}
                onClick={() => handleChoose(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-right transition-all ${stateStyle}`}
              >
                <span className="font-arabic text-base font-bold leading-relaxed sm:text-lg">
                  {formatAr(option)}
                </span>
                {answered && isCorrect && (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                )}
                {answered && isSelected && !isCorrect && (
                  <XCircle
                    className="h-4 w-4 shrink-0 text-red-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {answered && (
          <div className="mt-4 space-y-3">
            {question.explanationTr && (
              <p className={`rounded-xl border p-3 text-xs leading-relaxed ${subtleBg}`}>
                {question.explanationTr}
              </p>
            )}
            <button
              type="button"
              onClick={handleNextQuestion}
              className="w-full rounded-2xl bg-[#1D4E89] px-4 py-3 text-sm font-black text-white transition-colors hover:bg-[#163B68]"
            >
              {quizIndex < book.quiz.length - 1
                ? "Sonraki Soru"
                : "Sonucu Gör"}
            </button>
          </div>
        )}
      </section>
    );
  }

  // ------------------------------------------------------------------
  // 3. BAĞIMSIZ HIZLI TEKRAR KARTI (REARAPÇA'DAN TAMAMEN BAĞIMSIZ)
  // ------------------------------------------------------------------
  const currentCard = book.flashcards[cardIndex];

  if (cardsFinished || !currentCard) {
    return (
      <section
        className={`mx-auto my-6 max-w-xl rounded-3xl border-2 p-6 text-center shadow-lg sm:p-8 ${cardBg}`}
      >
        <Layers3
          className="mx-auto h-12 w-12 text-[#E5A93C]"
          aria-hidden="true"
        />
        <h3 className="mt-3 text-xl font-black">Hızlı Tekrar Tamamlandı</h3>
        <p className="mt-2 text-sm opacity-80">
          <strong>{knownCardIds.length}</strong> kelimeyi bildin ·{" "}
          <strong>{reviewCardIds.length}</strong> kelime tekrar işaretlendi.
        </p>
        <p className="mt-1 text-xs opacity-60">
          Bu çalışma Rearapça tekrar döngünden bağımsızdır.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={resetFlashcards}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E5A93C] px-4 py-2.5 text-xs font-black text-[#0F2A4A] hover:brightness-105"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Baştan Tekrarla
          </button>
          <button
            type="button"
            onClick={() => setMode("hub")}
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${subtleBg}`}
          >
            Seçeneklere Dön
          </button>
        </div>
      </section>
    );
  }

  const advanceCard = (known: boolean) => {
    if (known) {
      setKnownCardIds((prev) => [...prev, currentCard.id]);
    } else {
      setReviewCardIds((prev) => [...prev, currentCard.id]);
    }
    setCardFlipped(false);
    if (cardIndex < book.flashcards.length - 1) {
      setCardIndex((prev) => prev + 1);
    } else {
      setCardsFinished(true);
    }
  };

  return (
    <section
      className={`mx-auto my-6 max-w-xl rounded-3xl border-2 p-5 shadow-lg sm:p-7 ${cardBg}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-extrabold opacity-75">
        <span>
          Hızlı Tekrar Kartı · {cardIndex + 1} / {book.flashcards.length}
        </span>
        <button
          type="button"
          onClick={() => setMode("hub")}
          className="underline hover:opacity-100"
        >
          Çık
        </button>
      </div>

      <div
        onClick={() => setCardFlipped((prev) => !prev)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setCardFlipped((prev) => !prev);
          }
        }}
        className={`mt-4 flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 p-6 text-center transition-all ${subtleBg}`}
      >
        <div className="flex items-center gap-2">
          <p dir="rtl" className="font-arabic text-4xl font-bold">
            {formatAr(currentCard.arabic)}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSpeakArabic(currentCard.arabic);
            }}
            aria-label="Kelimeyi seslendir"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1D4E89]/15 text-[#1D4E89] hover:bg-[#1D4E89]/25"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!cardFlipped ? (
          <p className="mt-6 text-xs font-bold opacity-65">
            Türkçe anlamını görmek için karta dokun
          </p>
        ) : (
          <div className="mt-5 space-y-2 border-t border-current/15 pt-4">
            <p className="text-lg font-black">{currentCard.turkish}</p>
            {(currentCard.root || currentCard.pos) && (
              <p className="text-xs opacity-75">
                {[currentCard.pos, currentCard.root && `Kök: ${currentCard.root}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            {currentCard.exampleAr && (
              <p dir="rtl" className="font-arabic pt-1 text-sm opacity-80">
                {formatAr(currentCard.exampleAr)}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => advanceCard(false)}
          className={`rounded-2xl border-2 px-4 py-3 text-xs font-extrabold transition-colors ${subtleBg}`}
        >
          Tekrar Bakayım
        </button>
        <button
          type="button"
          onClick={() => advanceCard(true)}
          className="rounded-2xl bg-[#1D4E89] px-4 py-3 text-xs font-extrabold text-white transition-colors hover:bg-[#163B68]"
        >
          Biliyorum ✓
        </button>
      </div>
    </section>
  );
}
