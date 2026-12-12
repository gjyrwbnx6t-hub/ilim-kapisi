export type BonusAssignmentType =
  | "quiz"
  | "translation"
  | "fill_irab"
  | "reading_qa"
  | "practice";

export type BonusTargetMode = "all" | "selected";
export type BonusSubmissionStatus = "submitted" | "approved";

export const BONUS_ASSIGNMENT_TYPE_META: Record<
  BonusAssignmentType,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  quiz: {
    label: "Çoktan Seçmeli Test",
    shortLabel: "Test",
    description: "Arapça veya Türkçe sorular, hızlı metin/JSON aktarım destekli",
  },
  translation: {
    label: "Tercüme Ödevi",
    shortLabel: "Tercüme",
    description: "Arapça → Türkçe veya Türkçe → Arapça metin tercümesi",
  },
  fill_irab: {
    label: "Boşluk Doldurma / İ'rab",
    shortLabel: "İ'rab & Boşluk",
    description: "Arapça ibarede boşluk doldurma, harekeleme veya i'rab tahlili",
  },
  reading_qa: {
    label: "Kısa Okuma & Soru-Cevap",
    shortLabel: "Okuma & Özet",
    description: "Kısa metin veya kütüphane bölümü + anlama/özet sorusu",
  },
  practice: {
    label: "Pratik Görev Listesi",
    shortLabel: "Pratik Görev",
    description: "Adım adım günlük görevler ve tamamlandı onayı",
  },
};

export interface BonusQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface BonusQuizContent {
  questions: BonusQuizQuestion[];
}

export interface BonusTranslationContent {
  direction: "ar-to-tr" | "tr-to-ar";
  sourceText: string;
  hint?: string;
  modelTranslation?: string;
}

export interface BonusFillIrabItem {
  id: string;
  prompt: string;
  expectedHint?: string;
  /** Otomatik kontrol ve anında XP için doğru cevap (birden fazla alternatif "/" veya "|" ile ayrılabilir). */
  expectedAnswer?: string;
}

export interface BonusFillIrabContent {
  passageAr: string;
  instruction?: string;
  items: BonusFillIrabItem[];
  /** Cevap anahtarı öğrenciye gizlendiğinde bile istemcinin otomatik kontrol modunu bilmesi için güvenli bayrak. */
  autoCheckEnabled?: boolean;
}

export interface BonusReadingQaContent {
  passage: string;
  passageIsArabic?: boolean;
  question: string;
  bookUrl?: string;
  bookLabel?: string;
}

export interface BonusPracticeContent {
  checklist: string[];
  resourceUrl?: string;
  resourceLabel?: string;
}

export type BonusAssignmentContent =
  | BonusQuizContent
  | BonusTranslationContent
  | BonusFillIrabContent
  | BonusReadingQaContent
  | BonusPracticeContent;

export interface BonusAssignmentRecord {
  id: string;
  teacherId: string;
  title: string;
  assignmentType: BonusAssignmentType;
  description: string | null;
  content: BonusAssignmentContent;
  targetMode: BonusTargetMode;
  targetStudentIds: string[];
  maxXp: number;
  startsAt: string;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface BonusSubmissionAnswers {
  /** quiz: { [questionId]: optionIndex } */
  selectedOptions?: Record<string, number>;
  /** translation / reading_qa / practice note */
  text?: string;
  /** fill_irab: { [itemId]: userText } */
  itemAnswers?: Record<string, string>;
  /** practice: checked item indices */
  checkedIndices?: number[];
}

/**
 * Öğrenciye dönen güvenli gönderim kaydı.
 * DİKKAT: `teacherScore` ve `autoScore` bilerek bu tipte yer ALMAZ (öğrenciye gösterilmez).
 */
export interface StudentBonusSubmission {
  id: string;
  assignmentId: string;
  answers: BonusSubmissionAnswers;
  status: BonusSubmissionStatus;
  /** Test ve cevap anahtarlı boşluk doldurmalarda sistem tarafından anında onaylandıysa true. */
  autoGraded?: boolean;
  teacherFeedback: string | null;
  teacherCorrection: string | null;
  xpAwarded: number;
  reviewedAt: string | null;
  updatedAt: string;
}

export interface StudentBonusAssignmentItem {
  assignment: BonusAssignmentRecord;
  submission: StudentBonusSubmission | null;
}

/**
 * Öğretmen panelinde görünen tam değerlendirme kaydı (0-100 not ve otomatik öneri dahil).
 */
export interface TeacherBonusSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  assignmentType: BonusAssignmentType;
  assignmentContent: BonusAssignmentContent;
  assignmentMaxXp: number;
  studentId: string;
  studentName: string;
  answers: BonusSubmissionAnswers;
  autoScore: number | null;
  status: BonusSubmissionStatus;
  autoGraded?: boolean;
  teacherScore: number | null;
  teacherFeedback: string | null;
  teacherCorrection: string | null;
  xpAwarded: number;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function calculateBonusXpFromScore(
  maxXp: number,
  score0to100: number,
): number {
  const safeMax = Math.max(0, Math.min(500, Math.floor(maxXp)));
  const safeScore = Math.max(0, Math.min(100, Math.round(score0to100)));
  if (safeMax <= 0 || safeScore <= 0) return 0;
  return Math.max(1, Math.round((safeMax * safeScore) / 100));
}

export function computeQuizAutoScore(
  questions: BonusQuizQuestion[],
  selectedOptions: Record<string, number> | undefined,
): { score: number; correct: number; total: number } {
  if (!questions || questions.length === 0) {
    return { score: 0, correct: 0, total: 0 };
  }
  let correct = 0;
  for (const q of questions) {
    const picked = selectedOptions?.[q.id];
    if (typeof picked === "number" && picked === q.correctIndex) {
      correct += 1;
    }
  }
  const score = Math.round((correct / questions.length) * 100);
  return { score, correct, total: questions.length };
}

const ARABIC_HARAKAT_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_HARAKAT_TEST = /[\u064B-\u065F\u0670]/;

export function getFillIrabExpectedAnswer(item: BonusFillIrabItem): string | null {
  const raw = (item.expectedAnswer ?? item.expectedHint ?? "").trim();
  return raw || null;
}

/**
 * Bir ödevin gönderildiği anda sistem tarafından otomatik kontrol edilip
 * öğrenciye anında XP ve doğru/yanlış göstereceğini belirler.
 * - `quiz`: her zaman otomatik (sorusu varsa)
 * - `fill_irab`: en az bir maddede doğru cevap anahtarı (veya autoCheckEnabled bayrağı) varsa otomatik
 * - `translation`, `reading_qa`, `practice`: her zaman öğretmen geri bildirimi & onayı gerektirir
 */
export function isAutoGradableAssignment(
  assignmentType: BonusAssignmentType,
  content: BonusAssignmentContent,
): boolean {
  if (assignmentType === "quiz") {
    const qs = (content as BonusQuizContent)?.questions;
    return Array.isArray(qs) && qs.length > 0;
  }
  if (assignmentType === "fill_irab") {
    const fc = content as BonusFillIrabContent;
    if (fc?.autoCheckEnabled) return true;
    return (
      Array.isArray(fc?.items) &&
      fc.items.some((item) => Boolean(getFillIrabExpectedAnswer(item)))
    );
  }
  return false;
}

function normalizeCommonAnswer(raw: string): string {
  return raw
    .replace(/\u0640/g, "") // tatweel (ـ) kaldır
    .replace(/[أإآٱ]/g, "ا")
    .replace(/^[\s.,،؛:;!?؟"'«»()[\]-]+|[\s.,،؛:;!?؟"'«»()[\]-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("tr-TR");
}

function normalizeBaseAnswer(raw: string): string {
  return normalizeCommonAnswer(raw.replace(ARABIC_HARAKAT_REGEX, ""));
}

function normalizeWithHarakatAnswer(raw: string): string {
  // Unicode'da şedde + hareke sıralaması iki türlü olabilir; her zaman şeddeyi önceye al.
  const ordered = raw.replace(
    /([\u064B-\u0650\u0652])(\u0651)/g,
    "$2$1",
  );
  return normalizeCommonAnswer(ordered);
}

export function matchFillIrabItemAnswer(
  studentRaw: string,
  expectedRaw: string,
  requireHarakat = false,
): boolean {
  const studentTrimmed = studentRaw.trim();
  if (!studentTrimmed) return false;

  const alternatives = expectedRaw
    .split(/\s*[\/|]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

  const studentHasHarakat = ARABIC_HARAKAT_TEST.test(studentTrimmed);

  for (const alt of alternatives) {
    const expectedHasHarakat = ARABIC_HARAKAT_TEST.test(alt);
    if (expectedHasHarakat && (requireHarakat || studentHasHarakat)) {
      if (
        normalizeWithHarakatAnswer(studentTrimmed) ===
        normalizeWithHarakatAnswer(alt)
      ) {
        return true;
      }
    } else if (normalizeBaseAnswer(studentTrimmed) === normalizeBaseAnswer(alt)) {
      return true;
    }
  }
  return false;
}

export interface FillIrabItemResult {
  isCorrect: boolean;
  expected: string | null;
}

export function computeFillIrabAutoScore(
  content: BonusFillIrabContent,
  itemAnswers: Record<string, string> | undefined,
): {
  score: number;
  correct: number;
  total: number;
  gradedCount: number;
  itemResults: Record<string, FillIrabItemResult>;
} {
  const items = Array.isArray(content?.items) ? content.items : [];
  const instructionText = content?.instruction ?? "";
  const itemResults: Record<string, FillIrabItemResult> = {};
  let gradedCount = 0;
  let correct = 0;

  for (const item of items) {
    const expected = getFillIrabExpectedAnswer(item);
    if (!expected) {
      itemResults[item.id] = { isCorrect: false, expected: null };
      continue;
    }
    gradedCount += 1;
    const requireHarakat = /(hareke|تشكيل)/i.test(
      `${instructionText} ${item.prompt}`,
    );
    const studentText = itemAnswers?.[item.id] ?? "";
    const isCorrect = matchFillIrabItemAnswer(
      studentText,
      expected,
      requireHarakat,
    );
    if (isCorrect) correct += 1;
    itemResults[item.id] = { isCorrect, expected };
  }

  const score =
    gradedCount > 0 ? Math.round((correct / gradedCount) * 100) : 0;

  return {
    score,
    correct,
    total: gradedCount > 0 ? gradedCount : items.length,
    gradedCount,
    itemResults,
  };
}

const OPTION_LETTER_INDEX: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
  "1": 0,
  "2": 1,
  "3": 2,
  "4": 3,
  "5": 4,
  أ: 0,
  ا: 0,
  ب: 1,
  ج: 2,
  د: 3,
  ه: 4,
};

/**
 * Öğretmenin Word, Google Form, WhatsApp veya yapay zekâdan yapıştırdığı
 * JSON veya düz metin soru bloklarını otomatik olarak site içi test sorularına dönüştürür.
 */
export function parseQuickQuizInput(raw: string): {
  questions: BonusQuizQuestion[];
  error: string | null;
} {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!trimmed) {
    return { questions: [], error: "Yapıştırılacak soru metni veya JSON girin." };
  }

  // 1. Önce JSON biçimini dene
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { questions?: unknown }).questions)
          ? (parsed as { questions: unknown[] }).questions
          : null;

      if (list) {
        const questions: BonusQuizQuestion[] = [];
        for (let i = 0; i < list.length; i += 1) {
          const item = list[i] as Record<string, unknown> | null;
          if (!item || typeof item !== "object") continue;
          const question = String(
            item.question ?? item.questionAr ?? item.questionTr ?? "",
          ).trim();
          const rawOptions = Array.isArray(item.options)
            ? item.options.map((o) => String(o ?? "").trim()).filter(Boolean)
            : [];
          if (!question || rawOptions.length < 2) continue;
          const rawCorrect = Number(item.correctIndex ?? item.correct ?? 0);
          const correctIndex =
            Number.isInteger(rawCorrect) &&
            rawCorrect >= 0 &&
            rawCorrect < rawOptions.length
              ? rawCorrect
              : 0;
          const explanation = String(
            item.explanation ?? item.explanationTr ?? "",
          ).trim();
          questions.push({
            id: `q-${Date.now()}-${i + 1}`,
            question,
            options: rawOptions,
            correctIndex,
            ...(explanation ? { explanation } : {}),
          });
        }
        if (questions.length > 0) {
          return { questions, error: null };
        }
      }
    } catch {
      // Düz metin ayrıştırıcıya devam et
    }
  }

  // 2. Düz metin (1. Soru / A) Şık / B) *Doğru şık / Cevap: B / Açıklama: ...) ayrıştırıcı
  const lines = trimmed
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  const questions: BonusQuizQuestion[] = [];
  let currentQuestionLines: string[] = [];
  let currentOptions: string[] = [];
  let currentCorrectIndex: number | null = null;
  let currentExplanation = "";

  const flush = () => {
    const qText = currentQuestionLines.join(" ").trim();
    if (qText && currentOptions.length >= 2) {
      questions.push({
        id: `q-${Date.now()}-${questions.length + 1}`,
        question: qText,
        options: currentOptions,
        correctIndex:
          currentCorrectIndex !== null &&
          currentCorrectIndex >= 0 &&
          currentCorrectIndex < currentOptions.length
            ? currentCorrectIndex
            : 0,
        ...(currentExplanation ? { explanation: currentExplanation } : {}),
      });
    }
    currentQuestionLines = [];
    currentOptions = [];
    currentCorrectIndex = null;
    currentExplanation = "";
  };

  const OPTION_RE = /^\s*(\*)?\s*([A-Ea-e1-5أابجده])\s*[\)\.\-:]\s*(.+)$/;
  const ANSWER_RE =
    /^\s*(?:cevap|doğru(?:\s+cevap|\s+şık)?|answer|الإجابة|الجواب)\s*[:\-]\s*([A-Ea-e1-5أابجده])/i;
  const EXPLANATION_RE =
    /^\s*(?:açıklama|not|şerh|explanation|التوضيح)\s*[:\-]\s*(.+)$/i;
  const NUMBERED_Q_RE = /^\s*(?:soru\s*)?(\d+)\s*[\)\.\-:]\s*(.+)$/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentOptions.length >= 2) {
        flush();
      }
      continue;
    }

    const ansMatch = line.match(ANSWER_RE);
    if (ansMatch) {
      const key = ansMatch[1].toUpperCase();
      if (key in OPTION_LETTER_INDEX) {
        currentCorrectIndex = OPTION_LETTER_INDEX[key];
      }
      continue;
    }

    const expMatch = line.match(EXPLANATION_RE);
    if (expMatch) {
      currentExplanation = expMatch[1].trim();
      continue;
    }

    const optMatch = line.match(OPTION_RE);
    if (optMatch && currentQuestionLines.length > 0) {
      const hasLeadingStar = Boolean(optMatch[1]);
      let optText = optMatch[3].trim();
      const hasInnerStar =
        optText.startsWith("*") ||
        optText.endsWith("*") ||
        optText.endsWith("(doğru)") ||
        optText.endsWith("✓");
      optText = optText
        .replace(/^\*+\s*/, "")
        .replace(/\s*\*+$/, "")
        .replace(/\s*\(doğru\)$/i, "")
        .replace(/\s*✓$/, "")
        .trim();

      if (hasLeadingStar || hasInnerStar) {
        currentCorrectIndex = currentOptions.length;
      }
      if (optText) currentOptions.push(optText);
      continue;
    }

    // Yeni soru başlıyor
    if (currentOptions.length >= 2) {
      flush();
    }

    const numMatch = line.match(NUMBERED_Q_RE);
    currentQuestionLines.push(numMatch ? numMatch[2].trim() : line);
  }
  flush();

  if (questions.length === 0) {
    return {
      questions: [],
      error:
        'Geçerli soru bulunamadı. Örnek biçim:\n1. Soru metni?\nA) Şık 1\nB) *Doğru şık\nC) Şık 3\nCevap: B',
    };
  }

  return { questions, error: null };
}

export function buildBonusQuizAiPrompt(topicHint = "Arapça / İslami İlimler"): string {
  return `"İlim Kapısı" günlük bonus ödev testi için "${topicHint}" konusunda 5 soruluk çoktan seçmeli test hazırla ve SADECE geçerli JSON döndür (başında veya sonunda açıklama/kod bloğu olmasın):

{
  "title": "${topicHint} — Günün Testi",
  "assignmentType": "quiz",
  "maxXp": 75,
  "questions": [
    {
      "question": "Soru metni (Arapça veya Türkçe)",
      "options": ["Şık 1", "Şık 2", "Şık 3", "Şık 4"],
      "correctIndex": 1,
      "explanation": "Kısa öğretici açıklama"
    }
  ]
}`;
}

export interface SmartParsedBonusAssignment {
  title: string;
  assignmentType: BonusAssignmentType;
  description: string;
  maxXp: number;
  content: BonusAssignmentContent;
  detectedReason: string;
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/g;

function countArabicRatio(text: string): number {
  const letters = text.replace(/[\s\d\p{P}]/gu, "");
  if (!letters.length) return 0;
  const ar = (letters.match(ARABIC_CHAR_RE) ?? []).length;
  return ar / letters.length;
}

function roundXpTo5(xp: number): number {
  const clamped = Math.max(15, Math.min(200, xp));
  return Math.round(clamped / 5) * 5;
}

function extractShortTitleFromText(text: string, fallback: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  const words = clean.split(" ").slice(0, 5).join(" ");
  return words.length < clean.length ? `${words}…` : words;
}

/**
 * Tek bir metin kutusuna yapıştırılan herhangi bir ödevi (düz metin, soru listesi,
 * Arapça tercüme parçası, i'rab/boşluk doldurma, okuma+soru, görev listesi veya JSON)
 * otomatik tanıyıp başlığını, XP'sini ve yapılandırılmış formunu üretir.
 */
export function parseSmartBonusAssignment(
  raw: string,
): { parsed: SmartParsedBonusAssignment | null; error: string | null } {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!trimmed) {
    return { parsed: null, error: null };
  }

  // 1. JSON biçiminde yapıştırılmışsa doğrudan oku
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown> | unknown[];
      if (Array.isArray(obj)) {
        const quizRes = parseQuickQuizInput(trimmed);
        if (quizRes.questions.length > 0) {
          return {
            parsed: {
              title: `Günün Çoktan Seçmeli Testi (${quizRes.questions.length} Soru)`,
              assignmentType: "quiz",
              description: "Soruları dikkatlice okuyup en doğru şıkkı seç.",
              maxXp: roundXpTo5(quizRes.questions.length * 15),
              content: { questions: quizRes.questions },
              detectedReason: `${quizRes.questions.length} soruluk JSON test algılandı`,
            },
            error: null,
          };
        }
      } else if (obj && typeof obj === "object") {
        const rawType = String(obj.assignmentType ?? obj.type ?? "").trim();
        const explicitTitle = String(obj.title ?? "").trim();
        const explicitDesc = String(obj.description ?? "").trim();
        const explicitXp = Number(obj.maxXp ?? obj.xp ?? 0);

        // Quiz JSON
        if (rawType === "quiz" || Array.isArray(obj.questions) || Array.isArray((obj.content as Record<string, unknown> | undefined)?.questions)) {
          const qSource = Array.isArray(obj.questions)
            ? JSON.stringify(obj.questions)
            : JSON.stringify((obj.content as Record<string, unknown>)?.questions ?? []);
          const quizRes = parseQuickQuizInput(qSource);
          if (quizRes.questions.length > 0) {
            return {
              parsed: {
                title:
                  explicitTitle ||
                  `Günün Çoktan Seçmeli Testi (${quizRes.questions.length} Soru)`,
                assignmentType: "quiz",
                description:
                  explicitDesc || "Soruları dikkatlice okuyup en doğru şıkkı seç.",
                maxXp:
                  explicitXp > 0
                    ? roundXpTo5(explicitXp)
                    : roundXpTo5(quizRes.questions.length * 15),
                content: { questions: quizRes.questions },
                detectedReason: `${quizRes.questions.length} soruluk JSON test algılandı`,
              },
              error: null,
            };
          }
        }

        const inner = (
          obj.content && typeof obj.content === "object" ? obj.content : obj
        ) as Record<string, unknown>;

        if (rawType === "translation" || typeof inner.sourceText === "string") {
          const sourceText = String(inner.sourceText ?? "").trim();
          if (sourceText) {
            const dir =
              inner.direction === "tr-to-ar"
                ? "tr-to-ar"
                : countArabicRatio(sourceText) >= 0.3
                  ? "ar-to-tr"
                  : "tr-to-ar";
            const words = sourceText.split(/\s+/).filter(Boolean).length;
            return {
              parsed: {
                title:
                  explicitTitle ||
                  (dir === "ar-to-tr"
                    ? "Arapça → Türkçe Tercüme"
                    : "Türkçe → Arapça Tercüme"),
                assignmentType: "translation",
                description: explicitDesc,
                maxXp:
                  explicitXp > 0
                    ? roundXpTo5(explicitXp)
                    : roundXpTo5(25 + Math.min(75, words * 1.5)),
                content: {
                  direction: dir,
                  sourceText,
                  ...(inner.hint ? { hint: String(inner.hint) } : {}),
                  ...(inner.modelTranslation
                    ? { modelTranslation: String(inner.modelTranslation) }
                    : {}),
                } satisfies BonusTranslationContent,
                detectedReason: "JSON tercüme ödevi algılandı",
              },
              error: null,
            };
          }
        }

        if (rawType === "fill_irab" || typeof inner.passageAr === "string") {
          const passageAr = String(inner.passageAr ?? "").trim();
          const rawItems = Array.isArray(inner.items) ? inner.items : [];
          const items: BonusFillIrabItem[] = rawItems
            .map((it, idx) => {
              if (typeof it === "string") {
                return { id: `irab-${Date.now()}-${idx + 1}`, prompt: it.trim() };
              }
              const obj = (it as Record<string, unknown>) ?? {};
              const p = String(obj.prompt ?? "").trim();
              const exp = String(
                obj.expectedAnswer ?? obj.answer ?? obj.expected ?? obj.expectedHint ?? "",
              ).trim();
              return {
                id: `irab-${Date.now()}-${idx + 1}`,
                prompt: p,
                ...(exp ? { expectedAnswer: exp } : {}),
              };
            })
            .filter((it) => it.prompt);
          if (passageAr && items.length > 0) {
            return {
              parsed: {
                title: explicitTitle || "İ'rab ve Boşluk Doldurma",
                assignmentType: "fill_irab",
                description: explicitDesc,
                maxXp:
                  explicitXp > 0
                    ? roundXpTo5(explicitXp)
                    : roundXpTo5(20 + items.length * 15),
                content: {
                  passageAr,
                  instruction: String(inner.instruction ?? "").trim() || undefined,
                  items,
                } satisfies BonusFillIrabContent,
                detectedReason: "JSON i'rab / boşluk doldurma ödevi algılandı",
              },
              error: null,
            };
          }
        }

        if (rawType === "practice" || Array.isArray(inner.checklist)) {
          const checklist = Array.isArray(inner.checklist)
            ? inner.checklist.map((x) => String(x ?? "").trim()).filter(Boolean)
            : [];
          if (checklist.length > 0) {
            return {
              parsed: {
                title: explicitTitle || "Günlük Pratik Görevler",
                assignmentType: "practice",
                description: explicitDesc,
                maxXp:
                  explicitXp > 0
                    ? roundXpTo5(explicitXp)
                    : roundXpTo5(checklist.length * 15 + 10),
                content: {
                  checklist,
                  ...(inner.resourceUrl
                    ? { resourceUrl: String(inner.resourceUrl) }
                    : {}),
                  ...(inner.resourceLabel
                    ? { resourceLabel: String(inner.resourceLabel) }
                    : {}),
                } satisfies BonusPracticeContent,
                detectedReason: "JSON pratik görev listesi algılandı",
              },
              error: null,
            };
          }
        }

        if (rawType === "reading_qa" || typeof inner.passage === "string") {
          const passage = String(inner.passage ?? "").trim();
          const question = String(inner.question ?? "").trim();
          if (passage && question) {
            return {
              parsed: {
                title: explicitTitle || "Kısa Okuma ve Anlama",
                assignmentType: "reading_qa",
                description: explicitDesc,
                maxXp: explicitXp > 0 ? roundXpTo5(explicitXp) : 50,
                content: {
                  passage,
                  passageIsArabic:
                    typeof inner.passageIsArabic === "boolean"
                      ? inner.passageIsArabic
                      : countArabicRatio(passage) >= 0.3,
                  question,
                  ...(inner.bookUrl ? { bookUrl: String(inner.bookUrl) } : {}),
                  ...(inner.bookLabel
                    ? { bookLabel: String(inner.bookLabel) }
                    : {}),
                } satisfies BonusReadingQaContent,
                detectedReason: "JSON okuma & soru-cevap ödevi algılandı",
              },
              error: null,
            };
          }
        }
      }
    } catch {
      // Düz metin algılayıcıya geç
    }
  }

  // 2. Düz metinden üst meta satırlarını (Başlık:, XP:, Yönerge:, İpucu:, Örnek Tercüme:, Link:) ayıkla
  const rawLines = trimmed
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  let metaTitle = "";
  let metaDesc = "";
  let metaXp = 0;
  let metaHint = "";
  let metaModelTr = "";
  let metaUrl = "";
  let metaFillAnswers: string[] = [];
  const bodyLines: string[] = [];

  for (const line of rawLines) {
    const t = line.trim();
    const titleM = t.match(/^(?:başlık|konu|title)\s*[:\-]\s*(.+)$/i);
    if (titleM && !metaTitle) {
      metaTitle = titleM[1].trim();
      continue;
    }
    const descM = t.match(/^(?:yönerge|açıklama\s*notu|not)\s*[:\-]\s*(.+)$/i);
    if (descM && !metaDesc) {
      metaDesc = descM[1].trim();
      continue;
    }
    const xpM = t.match(/^(?:xp|puan|ödül)\s*[:\-]\s*\+?(\d+)\s*(?:xp)?$/i);
    if (xpM && !metaXp) {
      metaXp = Number(xpM[1]);
      continue;
    }
    const hintM = t.match(/^(?:ipucu|kelimeler|hint)\s*[:\-]\s*(.+)$/i);
    if (hintM && !metaHint) {
      metaHint = hintM[1].trim();
      continue;
    }
    const modelM = t.match(/^(?:örnek\s*tercüme|model\s*tercüme|tercümesi)\s*[:\-]\s*(.+)$/i);
    if (modelM && !metaModelTr) {
      metaModelTr = modelM[1].trim();
      continue;
    }
    const urlM = t.match(/^(?:link|kaynak|bağlantı|url)\s*[:\-]\s*(\S+)$/i);
    if (urlM && !metaUrl) {
      metaUrl = urlM[1].trim();
      continue;
    }
    const fillAnsM = t.match(
      /^(?:cevaplar|doğru\s*cevaplar|anahtar|answers)\s*[:\-]\s*(.+)$/i,
    );
    if (fillAnsM && metaFillAnswers.length === 0) {
      metaFillAnswers = fillAnsM[1]
        .split(/[,،;]+/)
        .map((part) => part.replace(/^\d+[\)\.\-]\s*/, "").trim())
        .filter(Boolean);
      continue;
    }
    bodyLines.push(line);
  }

  const bodyText = bodyLines.join("\n").trim() || trimmed;
  const nonEmptyLines = bodyText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  // Eğer satırların içinde çıplak URL varsa al
  if (!metaUrl) {
    const inlineUrl = bodyText.match(/(?:https?:\/\/\S+|\/kutuphane\/\S+)/i);
    if (inlineUrl) metaUrl = inlineUrl[0];
  }

  // ---- ÖNCELİK 1: ÇOKTAN SEÇMELİ TEST ----
  const quizAttempt = parseQuickQuizInput(bodyText);
  if (quizAttempt.questions.length > 0) {
    // İlk satır başlıksa (soru şıkkı değilse) başlık olarak kullanmayı dene
    const qCount = quizAttempt.questions.length;
    return {
      parsed: {
        title:
          metaTitle ||
          `Günün Testi (${qCount} Soru)`,
        assignmentType: "quiz",
        description:
          metaDesc || "Soruları dikkatlice okuyup doğru şıkkı işaretle.",
        maxXp: metaXp > 0 ? roundXpTo5(metaXp) : roundXpTo5(qCount * 15),
        content: { questions: quizAttempt.questions },
        detectedReason: `${qCount} soruluk çoktan seçmeli test otomatik algılandı`,
      },
      error: null,
    };
  }

  const lowerAll = trimmed.toLocaleLowerCase("tr-TR");

  // ---- ÖNCELİK 2: İ'RAB / BOŞLUK DOLDURMA ----
  const hasBlankSyntax = /_{2,}|\.{4,}|\[[^\]]*\]/.test(bodyText);
  const hasIrabKeyword =
    /(i['’]?rab|irab|irap|harekele|hareke|boşluk|إعراب|أعرب|تشكيل|فراغ)/i.test(
      lowerAll,
    );

  if (hasBlankSyntax || hasIrabKeyword) {
    const arabicLines: string[] = [];
    const promptItems: BonusFillIrabItem[] = [];
    let instruction = "";

    const extractInlineAnswer = (
      rawLine: string,
    ): { prompt: string; expectedAnswer?: string } => {
      // (Cevap: ...), [Cevap: ...], | Cevap: ..., -> ..., → ..., = ...
      const parenM = rawLine.match(
        /^(.*?)\s*[\(\[]\s*(?:cevap|doğru|answer)\s*[:\-]\s*([^\)\]]+)[\)\]]\s*$/i,
      );
      if (parenM && parenM[1].trim() && parenM[2].trim()) {
        return { prompt: parenM[1].trim(), expectedAnswer: parenM[2].trim() };
      }
      const pipeM = rawLine.match(
        /^(.*?)\s*\|\s*(?:(?:cevap|doğru|answer)\s*[:\-]\s*)?(.+)$/i,
      );
      if (pipeM && pipeM[1].trim() && pipeM[2].trim()) {
        return { prompt: pipeM[1].trim(), expectedAnswer: pipeM[2].trim() };
      }
      const arrowM = rawLine.match(/^(.*?)\s*(?:->|→|=>|=)\s*(.+)$/);
      if (arrowM && arrowM[1].trim() && arrowM[2].trim()) {
        return { prompt: arrowM[1].trim(), expectedAnswer: arrowM[2].trim() };
      }
      return { prompt: rawLine.trim() };
    };

    for (const l of nonEmptyLines) {
      const strippedBullet = l.replace(/^(?:[-•*]|\d+[\)\.\-])\s*/, "").trim();
      const isBullet = /^(?:[-•*]|\d+[\)\.\-])\s+/.test(l);

      if (isBullet) {
        const extracted = extractInlineAnswer(strippedBullet);
        promptItems.push({
          id: `irab-${Date.now()}-${promptItems.length + 1}`,
          prompt: extracted.prompt,
          ...(extracted.expectedAnswer
            ? { expectedAnswer: extracted.expectedAnswer }
            : {}),
        });
      } else if (countArabicRatio(l) >= 0.35) {
        arabicLines.push(l);
      } else if (
        /(i['’]?rab|irab|irap|harekele|boşluk|yazınız|doldur|tahlil)/i.test(l) &&
        !instruction
      ) {
        instruction = l;
      } else if (!metaTitle && l.length <= 65 && nonEmptyLines.length > 1) {
        metaTitle = l;
      } else {
        arabicLines.push(l);
      }
    }

    let passageAr = arabicLines.join("\n").trim() || bodyText;
    const isOpenIrabEssay =
      /(i['’]?rab|irab|irap|tahlil|إعراب|أعرب)/i.test(
        `${instruction} ${metaTitle} ${lowerAll}`,
      ) && !/(boşluk|doldur|فراغ)/i.test(`${instruction} ${metaTitle} ${lowerAll}`);

    if (promptItems.length === 0) {
      // Metinde [kelime] veya [kelime=cevap] veya ___ varsa otomatik madde çıkar
      const bracketMatches = [...passageAr.matchAll(/\[([^\]]+)\]/g)];
      if (bracketMatches.length > 0) {
        let blankIdx = 0;
        passageAr = passageAr.replace(/\[([^\]]+)\]/g, (_full, innerRaw: string) => {
          blankIdx += 1;
          const idx = blankIdx;
          const inner = innerRaw.trim();
          const eqMatch = inner.match(/^([^=|]*?)\s*[=|]\s*(.+)$/);
          if (eqMatch) {
            const visiblePart = eqMatch[1].trim();
            const answerPart = eqMatch[2].trim();
            if (visiblePart) {
              promptItems.push({
                id: `irab-${Date.now()}-${idx}`,
                prompt: `"${visiblePart}" kelimesinin doğru şekli / cevabı`,
                expectedAnswer: answerPart,
              });
              return `[${visiblePart}]`;
            }
            promptItems.push({
              id: `irab-${Date.now()}-${idx}`,
              prompt: `${idx}. boşluğa gelecek kelime`,
              expectedAnswer: answerPart,
            });
            return `___(${idx})___`;
          }

          if (!isOpenIrabEssay) {
            // Boşluk doldurma: köşeli parantez içindeki kelime doğru cevaptır, metinde gizlenir!
            promptItems.push({
              id: `irab-${Date.now()}-${idx}`,
              prompt: `${idx}. boşluğa gelecek kelime`,
              expectedAnswer: inner,
            });
            return `___(${idx})___`;
          }

          // Açık uçlu i'rab: kelime görünür, varsa Cevaplar satırından eşlenir
          const mappedAns = metaFillAnswers[idx - 1];
          promptItems.push({
            id: `irab-${Date.now()}-${idx}`,
            prompt: `"${inner}" kelimesinin harekesi / i'rabı`,
            ...(mappedAns ? { expectedAnswer: mappedAns } : {}),
          });
          return `[${inner}]`;
        });
      } else {
        const blankMatches = [...passageAr.matchAll(/_{2,}|\.{4,}/g)];
        const count = Math.max(1, blankMatches.length);
        for (let i = 0; i < count; i += 1) {
          const mappedAns = metaFillAnswers[i];
          promptItems.push({
            id: `irab-${Date.now()}-${i + 1}`,
            prompt:
              blankMatches.length > 0
                ? `${i + 1}. boşluğa gelecek kelime`
                : "İ'rab / hareke cevabın",
            ...(mappedAns ? { expectedAnswer: mappedAns } : {}),
          });
        }
      }
    } else if (metaFillAnswers.length > 0) {
      promptItems.forEach((it, idx) => {
        if (!it.expectedAnswer && metaFillAnswers[idx]) {
          it.expectedAnswer = metaFillAnswers[idx];
        }
      });
    }

    const keyedCount = promptItems.filter((it) =>
      Boolean(getFillIrabExpectedAnswer(it)),
    ).length;

    return {
      parsed: {
        title:
          metaTitle ||
          (hasBlankSyntax && !isOpenIrabEssay
            ? "Boşluk Doldurma Alıştırması"
            : "İ'rab ve Hareke Çalışması"),
        assignmentType: "fill_irab",
        description: metaDesc,
        maxXp:
          metaXp > 0
            ? roundXpTo5(metaXp)
            : roundXpTo5(20 + promptItems.length * 15),
        content: {
          passageAr,
          instruction:
            instruction ||
            (hasBlankSyntax && !isOpenIrabEssay
              ? "Cümledeki boşlukları uygun kelimelerle doldurunuz."
              : "İbaredeki hedef kelimelerin hareke ve i'rabını yazınız."),
          items: promptItems,
        } satisfies BonusFillIrabContent,
        detectedReason:
          keyedCount > 0
            ? `Boşluk doldurma (${promptItems.length} madde · otomatik puanlamalı)`
            : `İ'rab / boşluk doldurma (${promptItems.length} madde · öğretmen onaylı)`,
      },
      error: null,
    };
  }

  // ---- ÖNCELİK 3: PRATİK GÖREV LİSTESİ ----
  const bulletLines = nonEmptyLines.filter((l) =>
    /^(?:[-•*☐✓]|\[[ xX]?\]|\d+[\)\.\-])\s+/.test(l),
  );
  const hasTranslationKeyword = /(tercüme|çevir|ترجم)/i.test(lowerAll);

  if (bulletLines.length >= 2 && !hasTranslationKeyword) {
    const firstLineIsHeader =
      !/^(?:[-•*☐✓]|\[[ xX]?\]|\d+[\)\.\-])\s+/.test(nonEmptyLines[0]) &&
      nonEmptyLines[0].length <= 80;
    const checklist = bulletLines
      .map((l) =>
        l
          .replace(/^(?:[-•*☐✓]|\[[ xX]?\]|\d+[\)\.\-])\s+/, "")
          .replace(/(?:https?:\/\/\S+|\/kutuphane\/\S+)/gi, "")
          .trim(),
      )
      .filter(Boolean);

    return {
      parsed: {
        title:
          metaTitle ||
          (firstLineIsHeader
            ? nonEmptyLines[0].replace(/:$/, "")
            : `Günlük Pratik Görevler (${checklist.length} Madde)`),
        assignmentType: "practice",
        description: metaDesc,
        maxXp:
          metaXp > 0
            ? roundXpTo5(metaXp)
            : roundXpTo5(15 + checklist.length * 15),
        content: {
          checklist,
          ...(metaUrl ? { resourceUrl: metaUrl } : {}),
        } satisfies BonusPracticeContent,
        detectedReason: `${checklist.length} maddelik pratik görev listesi otomatik algılandı`,
      },
      error: null,
    };
  }

  // ---- ÖNCELİK 4: KISA OKUMA & SORU-CEVAP ----
  const questionLineIdx = nonEmptyLines.findIndex(
    (l, idx) =>
      idx > 0 &&
      (/^(?:soru|özet\s*sorusu|soru\s*\d*)\s*[:\-]/i.test(l) ||
        /[?؟]\s*$/.test(l)),
  );

  if (questionLineIdx > 0 && !hasTranslationKeyword) {
    const questionRaw = nonEmptyLines[questionLineIdx]
      .replace(/^(?:soru|özet\s*sorusu|soru\s*\d*)\s*[:\-]\s*/i, "")
      .trim();
    const passageParts = nonEmptyLines
      .filter((_, idx) => idx !== questionLineIdx)
      .filter((l) => l !== metaUrl);

    // İlk satır kısa Türkçe başlık ise ayır
    if (
      !metaTitle &&
      passageParts.length > 1 &&
      passageParts[0].length <= 65 &&
      countArabicRatio(passageParts[0]) < 0.2
    ) {
      metaTitle = passageParts.shift()!.replace(/:$/, "");
    }

    const passage = passageParts.join("\n\n").trim();
    if (passage && questionRaw) {
      const words = passage.split(/\s+/).filter(Boolean).length;
      return {
        parsed: {
          title: metaTitle || "Kısa Okuma ve Anlama Görevi",
          assignmentType: "reading_qa",
          description: metaDesc,
          maxXp:
            metaXp > 0
              ? roundXpTo5(metaXp)
              : roundXpTo5(30 + Math.min(60, words * 0.6)),
          content: {
            passage,
            passageIsArabic: countArabicRatio(passage) >= 0.3,
            question: questionRaw,
            ...(metaUrl ? { bookUrl: metaUrl } : {}),
          } satisfies BonusReadingQaContent,
          detectedReason: "Okuma metni + anlama sorusu otomatik algılandı",
        },
        error: null,
      };
    }
  }

  // ---- ÖNCELİK 5: TERCÜME ÖDEVİ (Varsayılan Arapça/Türkçe metin) ----
  const cleanedLines = [...nonEmptyLines];
  if (
    cleanedLines.length > 1 &&
    /(tercüme|çevir|ترجم|aşağıdaki)/i.test(cleanedLines[0])
  ) {
    const first = cleanedLines.shift()!;
    if (!metaDesc) metaDesc = first;
  } else if (
    !metaTitle &&
    cleanedLines.length > 1 &&
    cleanedLines[0].length <= 60 &&
    countArabicRatio(cleanedLines[0]) < 0.2 &&
    countArabicRatio(cleanedLines.slice(1).join(" ")) >= 0.3
  ) {
    metaTitle = cleanedLines.shift()!.replace(/:$/, "");
  }

  const sourceText = cleanedLines.join("\n").trim() || bodyText;
  const arabicRatio = countArabicRatio(sourceText);
  const direction: "ar-to-tr" | "tr-to-ar" =
    /(arapça['’]?ya|to arabic|إلى العربية)/i.test(lowerAll)
      ? "tr-to-ar"
      : arabicRatio >= 0.25
        ? "ar-to-tr"
        : "tr-to-ar";

  const wordCount = sourceText.split(/\s+/).filter(Boolean).length;
  const autoTitle =
    metaTitle ||
    (direction === "ar-to-tr"
      ? `Tercüme: ${extractShortTitleFromText(sourceText, "Arapça → Türkçe")}`
      : `Arapçaya Tercüme: ${extractShortTitleFromText(sourceText, "Türkçe → Arapça")}`);

  return {
    parsed: {
      title: autoTitle,
      assignmentType: "translation",
      description:
        metaDesc ||
        (direction === "ar-to-tr"
          ? "Aşağıdaki Arapça metni akıcı Türkçeye tercüme et."
          : "Aşağıdaki Türkçe cümleyi Arapçaya tercüme et."),
      maxXp:
        metaXp > 0
          ? roundXpTo5(metaXp)
          : roundXpTo5(25 + Math.min(75, wordCount * 1.6)),
      content: {
        direction,
        sourceText,
        ...(metaHint ? { hint: metaHint } : {}),
        ...(metaModelTr ? { modelTranslation: metaModelTr } : {}),
      } satisfies BonusTranslationContent,
      detectedReason:
        direction === "ar-to-tr"
          ? "Arapça → Türkçe tercüme ödevi otomatik algılandı"
          : "Türkçe → Arapça tercüme ödevi otomatik algılandı",
    },
    error: null,
  };
}

/**
 * Öğrencinin verdiği yanıtı öğretmenin tek tıkla "Düzeltme" kutusuna kopyalayabileceği düz metne çevirir.
 */
export function formatStudentAnswerForCorrection(
  type: BonusAssignmentType,
  content: BonusAssignmentContent,
  answers: BonusSubmissionAnswers,
): string {
  if (type === "translation" || type === "reading_qa") {
    return (answers.text ?? "").trim();
  }
  if (type === "fill_irab") {
    const items = (content as BonusFillIrabContent).items ?? [];
    return items
      .map(
        (item, i) =>
          `${i + 1}. ${item.prompt} → ${(answers.itemAnswers?.[item.id] ?? "").trim() || "(boş)"}`,
      )
      .join("\n");
  }
  if (type === "practice") {
    const checklist = (content as BonusPracticeContent).checklist ?? [];
    const checked = new Set(answers.checkedIndices ?? []);
    const lines = checklist.map(
      (item, i) => `${checked.has(i) ? "✓" : "○"} ${item}`,
    );
    if (answers.text?.trim()) lines.push(`Not: ${answers.text.trim()}`);
    return lines.join("\n");
  }
  if (type === "quiz") {
    const questions = (content as BonusQuizContent).questions ?? [];
    return questions
      .map((q, i) => {
        const picked = answers.selectedOptions?.[q.id];
        const pickedText =
          typeof picked === "number" ? (q.options[picked] ?? "—") : "Boş";
        const correctText = q.options[q.correctIndex] ?? "—";
        const isRight = picked === q.correctIndex;
        return `${i + 1}. ${q.question}\n   Öğrenci: ${pickedText} ${isRight ? "✓" : `✗ (Doğrusu: ${correctText})`}`;
      })
      .join("\n");
  }
  return "";
}
