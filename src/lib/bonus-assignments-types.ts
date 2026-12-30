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

const DIVIDER_LINE_RE = /^[-_*=─—–•·\s]{3,}$/;

function isDividerLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  return DIVIDER_LINE_RE.test(t) && /[-_*=─—–]{3,}/.test(t);
}

/** Markdown başlık (#), alıntı (>) ve kalın (**...**) süslemelerini temizler. */
function cleanMarkdownText(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s*/, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** Tek satıra yazılmış birden fazla şıkkı (A) ... B) ... C) ... D) ...) ayrı satırlara böler. */
function expandInlineOptionLines(lines: string[]): string[] {
  const out: string[] = [];
  const optPrefix =
    /^(?:\*\*)?(?:\*+|✅|✓)?\s*(?:\([A-Ea-eأابجده]\)|[A-Ea-eأابجده][\)\.\-:])\s+\S/;
  const splitBeforeNextOpt =
    /\s+(?=(?:\*\*)?(?:\*+|✅|✓)?\s*(?:\([A-Ea-eأابجده]\)|[A-Ea-eأابجده][\)\.\-:])\s+\S)/g;

  for (const rawLine of lines) {
    // Satır başındaki "- " veya "• " madde işaretini önce soy ki "-" ile "A)" ayrılmasın
    const strippedBullet = rawLine.trim().replace(/^[-•]\s+/, "");
    if (optPrefix.test(strippedBullet)) {
      const parts = strippedBullet
        .split(splitBeforeNextOpt)
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2 && parts.every((p) => optPrefix.test(p))) {
        out.push(...parts);
        continue;
      }
    }
    out.push(rawLine);
  }
  return out;
}

/**
 * Öğretmenin Word, Google Form, WhatsApp veya yapay zekâdan (ChatGPT/Gemini)
 * yapıştırdığı JSON veya düz metin soru bloklarını otomatik olarak site içi
 * test sorularına dönüştürür.
 */
export function parseQuickQuizInput(raw: string): {
  questions: BonusQuizQuestion[];
  extractedTitle?: string;
  extractedDescription?: string;
  missingAnswerCount?: number;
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
          return { questions, missingAnswerCount: 0, error: null };
        }
      }
    } catch {
      // Düz metin ayrıştırıcıya devam et
    }
  }

  // 2. Düz metin ayrıştırıcı (Markdown, ChatGPT, Gemini, Word, WhatsApp uyumlu)
  const rawLines = trimmed
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");
  const lines = expandInlineOptionLines(rawLines);

  interface DraftQuestion {
    questionLines: string[];
    options: string[];
    correctIndex: number | null;
    boldOptionIndices: number[];
    explanation: string;
  }

  const finalized: DraftQuestion[] = [];
  const preambleLines: string[] = [];
  let current: DraftQuestion | null = null;
  let inAnswerKeySection = false;
  const bottomAnswerKey = new Map<
    number,
    { letter?: string; text?: string; explanation?: string }
  >();

  const flushCurrent = () => {
    if (current && current.questionLines.length > 0 && current.options.length >= 2) {
      finalized.push(current);
    }
    current = null;
  };

  // Yalnızca harf şıkları (A-E / a-e / أ ا ب ج د ه) — RAKAMLAR (1-5) ASLA şık olarak yakalanmaz!
  const LETTER_OPT_RE =
    /^(?:[-•]\s*)?(\*+|✅|✓)?\s*(?:\(([A-Ea-eأابجده])\)|([A-Ea-eأابجده])\s*[\)\.\-:])\s+(.+)$/;
  const ANSWER_KEY_HEADER_RE =
    /^(?:✅\s*)?(?:cevap\s*anahtar[ıi]|yan[ıi]t\s*anahtar[ıi]|doğru\s*cevaplar|cevaplar|answer\s*key|الإجابات(?:\s+الصحيحة)?)\s*[:\-]?\s*(.*)$/i;
  const SINGLE_ANSWER_RE =
    /^(?:✅\s*)?(?:cevap|doğru(?:\s+cevap|\s+ş[ıi]k)?|yan[ıi]t|answer|الإجابة(?:\s+الصحيحة)?|الجواب)\s*[:\-]\s*(.+)$/i;
  const EXPLANATION_RE =
    /^(?:💡\s*)?(?:aç[ıi]klama|çözüm|şerh|[iİ]pucu|not|explanation|التوضيح|الشرح)\s*[:\-]\s*(.+)$/i;
  const NUMBERED_Q_RE =
    /^(?:soru\s*#?\s*(\d+)\s*[\)\.\-:]?|(\d+)\s*[\)\.\-:])\s*(.+)$/i;
  const STANDALONE_Q_HEADER_RE = /^(?:soru\s*#?\s*\d+|\d+\s*\.\s*soru)\s*[:\-]?$/i;

  const resolveAnswerIndex = (
    rawAns: string,
    options: string[],
  ): number | null => {
    const clean = cleanMarkdownText(rawAns).replace(/^[✅✓*]+\s*/, "").trim();
    if (!clean) return null;

    // 1) "B", "B)", "B) هُمَا", "(B)", "ب)"
    const letterM = clean.match(
      /^(?:\(([A-Ea-e1-5أابجده])\)|([A-Ea-e1-5أابجده])(?:\s*[\)\.\-:]|\s|$))/,
    );
    if (letterM) {
      const key = (letterM[1] || letterM[2]).toUpperCase();
      if (key in OPTION_LETTER_INDEX) {
        const idx = OPTION_LETTER_INDEX[key];
        if (idx >= 0 && idx < options.length) return idx;
      }
    }

    // 2) Metin eşleşmesi ("Cevap: هُمَا" veya "Cevap: Anahtar")
    const normAns = normalizeBaseAnswer(clean);
    if (normAns) {
      const byExact = options.findIndex(
        (opt) => normalizeBaseAnswer(opt) === normAns,
      );
      if (byExact >= 0) return byExact;
    }

    return null;
  };

  const parseAnswerKeyFragment = (fragment: string) => {
    // "1-B, 2-C, 3-A, 4-C, 5-D" veya "1) B  2) C" veya "1. B (Açıklama: ...)"
    const singleLinePairs = [
      ...fragment.matchAll(
        /(?:^|[,،;\s])(?:soru\s*)?(\d+)\s*[\.\)\-:]\s*\(?([A-Ea-eأابجده])\)?(?=\s*[,،;\)\s]|$)/gi,
      ),
    ];
    if (singleLinePairs.length >= 2) {
      for (const m of singleLinePairs) {
        const qNum = Number(m[1]);
        if (qNum >= 1) {
          bottomAnswerKey.set(qNum, { letter: m[2].toUpperCase() });
        }
      }
      return;
    }

    const lineM = fragment.match(
      /^(?:[-•*]\s*)?(?:soru\s*)?(\d+)\s*[\.\)\-:]\s*(.+)$/i,
    );
    if (lineM) {
      const qNum = Number(lineM[1]);
      const rest = lineM[2].trim();
      const expSplit = rest.match(
        /^(.*?)\s*(?:[\(\[—–\-]\s*(?:açıklama\s*[:\-]\s*)?(.+?)[\)\]]?)$/i,
      );
      const ansPart = expSplit ? expSplit[1].trim() : rest;
      const expPart = expSplit ? expSplit[2].trim() : undefined;
      const letterM = ansPart.match(
        /^\(?([A-Ea-eأابجده])\)?(?:\s*[\)\.\-:]|\s|$)/i,
      );
      if (qNum >= 1) {
        bottomAnswerKey.set(qNum, {
          letter: letterM ? letterM[1].toUpperCase() : undefined,
          text: ansPart,
          explanation: expPart,
        });
      }
    }
  };

  for (const rawLine of lines) {
    const trimmedRaw = rawLine.trim();
    if (!trimmedRaw || isDividerLine(trimmedRaw)) {
      continue;
    }

    // Kalınlık (**...**) şık tespiti için satırın orijinal halini incele
    const hasWholeLineBold =
      /^(?:[-•]\s*)?\*\*[^*]+\*\*$/.test(trimmedRaw) ||
      /^(?:[-•]\s*)?(?:\*\*)?[A-Ea-eأابجده][\)\.\-:]\s*\*\*[^*]+\*\*$/.test(
        trimmedRaw,
      );
    const line = cleanMarkdownText(trimmedRaw);
    if (!line || isDividerLine(line)) continue;

    // Cevap anahtarı bloğu kontrolü
    if (inAnswerKeySection) {
      parseAnswerKeyFragment(line);
      continue;
    }

    const keyHeaderM = line.match(ANSWER_KEY_HEADER_RE);
    if (
      keyHeaderM &&
      (finalized.length > 0 || (current && current.options.length >= 2))
    ) {
      flushCurrent();
      inAnswerKeySection = true;
      if (keyHeaderM[1]?.trim()) {
        parseAnswerKeyFragment(keyHeaderM[1].trim());
      }
      continue;
    }

    // Tek soru Cevap satırı (Cevap: B / Doğru cevap: B) ... )
    const singleAnsM = line.match(SINGLE_ANSWER_RE);
    if (singleAnsM) {
      const target =
        current && current.options.length >= 2
          ? current
          : finalized.length > 0
            ? finalized[finalized.length - 1]
            : null;
      if (target) {
        const idx = resolveAnswerIndex(singleAnsM[1], target.options);
        if (idx !== null) target.correctIndex = idx;
      }
      continue;
    }

    // Açıklama satırı (Açıklama: ... / Çözüm: ...)
    const expM = line.match(EXPLANATION_RE);
    if (expM) {
      const target =
        current && current.options.length >= 2
          ? current
          : finalized.length > 0
            ? finalized[finalized.length - 1]
            : null;
      if (target) {
        target.explanation = target.explanation
          ? `${target.explanation} ${expM[1].trim()}`
          : expM[1].trim();
      }
      continue;
    }

    // ÖNCE numaralı yeni soru kontrolü (1., 2., Soru 2: ...) — şıkların içine ASLA karışmasın!
    const standaloneQHeader = STANDALONE_Q_HEADER_RE.test(line);
    if (standaloneQHeader) {
      if (current && current.options.length >= 2) flushCurrent();
      if (!current) {
        current = {
          questionLines: [],
          options: [],
          correctIndex: null,
          boldOptionIndices: [],
          explanation: "",
        };
      }
      continue;
    }

    const numQM = line.match(NUMBERED_Q_RE);
    if (numQM) {
      const qBody = numQM[3].trim();
      // İlk numaralı soruya geçerken öncesinde biriken üst başlık satırlarını soru 1'den ayır
      if (!current && finalized.length === 0 && preambleLines.length > 0) {
        // preambleLines başlık/yönerge olarak saklanır
      } else if (current && current.options.length >= 2) {
        flushCurrent();
      } else if (current && current.questionLines.length > 0 && current.options.length === 0) {
        // Henüz şıkkı olmayan yarım üst metinler başlıktı -> preamble'a aktar
        if (finalized.length === 0) {
          preambleLines.push(...current.questionLines);
        }
        current = null;
      }

      current = {
        questionLines: [qBody],
        options: [],
        correctIndex: null,
        boldOptionIndices: [],
        explanation: "",
      };
      continue;
    }

    // Harf şıkkı kontrolü (A), B), C), D), أ), ب)...)
    const optM = line.match(LETTER_OPT_RE);
    if (optM) {
      // Eğer henüz soru başlamadıysa ama preamble'da soru cümlesi varsa onu soru yap
      if (!current && preambleLines.length > 0) {
        const lastPre = preambleLines.pop()!;
        current = {
          questionLines: [lastPre],
          options: [],
          correctIndex: null,
          boldOptionIndices: [],
          explanation: "",
        };
      }

      if (current && current.questionLines.length > 0) {
        const optLetter = (optM[2] || optM[3]).toUpperCase();
        // Aynı soruda şıkların ardından tekrar "A)" gelirse yeni soru başlangıcı bekleniyor ama metin atlanmış demektir — normalde üstte yakalanır
        const hasLeadingMark = Boolean(optM[1]);
        let optText = optM[4].trim();
        const hasInlineMark =
          /^\*(?!\*)/.test(optText) ||
          /(?<!\*)\*$/.test(optText) ||
          /\(\s*(?:doğru(?:\s+cevap)?|correct)\s*\)\s*$/i.test(optText) ||
          /[✓✅]\s*$/.test(optText);

        optText = optText
          .replace(/^\*+\s*/, "")
          .replace(/\s*\*+$/, "")
          .replace(/\s*\(\s*(?:doğru(?:\s+cevap)?|correct)\s*\)\s*$/i, "")
          .replace(/\s*[✓✅]\s*$/, "")
          .trim();

        const optIdx = current.options.length;
        if (hasLeadingMark || hasInlineMark) {
          current.correctIndex = optIdx;
        }
        if (hasWholeLineBold) {
          current.boldOptionIndices.push(optIdx);
        }
        if (optText) {
          // Eğer tekrar 'A' geldiyse ve zaten >= 2 şık varsa şıkları koru, şişirme
          if (optLetter === "A" && current.options.length >= 2) {
            flushCurrent();
          } else {
            current.options.push(optText);
          }
        }
        continue;
      }
    }

    // Numarasız yeni soru veya mevcut sorunun devam satırı
    if (current && current.options.length >= 2) {
      // Zaten şıklar bitti -> yeni numarasız soru başlıyor!
      flushCurrent();
      current = {
        questionLines: [line],
        options: [],
        correctIndex: null,
        boldOptionIndices: [],
        explanation: "",
      };
    } else if (current) {
      current.questionLines.push(line);
    } else {
      preambleLines.push(line);
    }
  }
  flushCurrent();

  // Alt cevap anahtarını sorulara uygula
  for (const [qNum, entry] of bottomAnswerKey.entries()) {
    const target = finalized[qNum - 1];
    if (!target) continue;
    if (entry.letter && entry.letter in OPTION_LETTER_INDEX) {
      const idx = OPTION_LETTER_INDEX[entry.letter];
      if (idx >= 0 && idx < target.options.length) {
        target.correctIndex = idx;
      }
    } else if (entry.text) {
      const idx = resolveAnswerIndex(entry.text, target.options);
      if (idx !== null) target.correctIndex = idx;
    }
    if (entry.explanation && !target.explanation) {
      target.explanation = entry.explanation;
    }
  }

  let missingAnswerCount = 0;
  const questions: BonusQuizQuestion[] = finalized.map((draft, i) => {
    let resolvedCorrect = draft.correctIndex;
    // Açık yıldız/cevap yoksa ama yalnızca TEK şık kalın (**...**) yazılmışsa onu doğru kabul et
    if (resolvedCorrect === null && draft.boldOptionIndices.length === 1) {
      resolvedCorrect = draft.boldOptionIndices[0];
    }
    if (resolvedCorrect === null) {
      missingAnswerCount += 1;
      resolvedCorrect = 0;
    }
    return {
      id: `q-${Date.now()}-${i + 1}`,
      question: draft.questionLines.join(" ").trim(),
      options: draft.options,
      correctIndex:
        resolvedCorrect >= 0 && resolvedCorrect < draft.options.length
          ? resolvedCorrect
          : 0,
      ...(draft.explanation ? { explanation: draft.explanation } : {}),
    };
  });

  // Preamble'dan varsa başlık ve yönergeyi çıkar
  let extractedTitle: string | undefined;
  let extractedDescription: string | undefined;
  if (preambleLines.length > 0) {
    const first = preambleLines[0].replace(/:$/, "").trim();
    if (first.length <= 90 && !/[?؟]$/.test(first)) {
      extractedTitle = first;
      if (preambleLines.length > 1) {
        extractedDescription = preambleLines.slice(1).join(" ").trim();
      }
    }
  }

  if (questions.length === 0) {
    return {
      questions: [],
      error:
        'Geçerli soru bulunamadı. Örnek biçim:\n1. Soru metni?\nA) Şık 1\nB) *Doğru şık\nC) Şık 3\nCevap: B',
    };
  }

  return {
    questions,
    ...(extractedTitle ? { extractedTitle } : {}),
    ...(extractedDescription ? { extractedDescription } : {}),
    missingAnswerCount,
    error: null,
  };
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
  /** Test sorularında açıkça işaretlenmiş cevap anahtarı bulunamayan soru sayısı */
  missingAnswerCount?: number;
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

interface ParsedMetaContext {
  metaTitle: string;
  metaDesc: string;
  metaXp: number;
  metaHint: string;
  metaModelTr: string;
  metaUrl: string;
  metaFillAnswers: string[];
  bodyText: string;
  nonEmptyLines: string[];
  lowerAll: string;
}

function extractMetaContext(trimmed: string): ParsedMetaContext {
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
  const metaFillAnswers: string[] = [];
  const bodyLines: string[] = [];

  let inFillAnswerBlock = false;
  // Eğer metin çoktan seçmeli test içeriyorsa "Cevap Anahtarı" bloğunu quiz ayrıştırıcısına bırak
  const looksLikeQuiz =
    /(?:^|\n)\s*(?:[-•]\s*)?(?:\*\*)?(?:\([A-Ea-eأابجده]\)|[A-Ea-eأابجده][\)\.\-:])\s+\S/.test(
      trimmed,
    );

  for (const rawLine of rawLines) {
    if (isDividerLine(rawLine)) continue;
    const t = cleanMarkdownText(rawLine);
    if (!t) {
      bodyLines.push("");
      continue;
    }

    if (inFillAnswerBlock) {
      const itemAns = t.replace(/^(?:[-•*]|\d+[\)\.\-:])\s*/, "").trim();
      if (itemAns) {
        const splitMulti = itemAns
          .split(/[,،;]+/)
          .map((p) => p.replace(/^\d+[\)\.\-:]\s*/, "").trim())
          .filter(Boolean);
        metaFillAnswers.push(...splitMulti);
      }
      continue;
    }

    const matchLabeledMeta = (
      labels: string[],
    ): string | null => {
      const colonIdx = t.search(/[:\-]/);
      if (colonIdx <= 0) return null;
      const key = t.slice(0, colonIdx).trim().toLocaleLowerCase("tr-TR");
      if (!labels.includes(key)) return null;
      return t.slice(colonIdx + 1).trim();
    };

    const titleVal = matchLabeledMeta(["başlık", "konu", "title"]);
    if (titleVal && !metaTitle) {
      metaTitle = titleVal;
      continue;
    }
    const descVal = matchLabeledMeta(["yönerge", "açıklama notu"]);
    if (descVal && !metaDesc) {
      metaDesc = descVal;
      continue;
    }
    const xpVal = matchLabeledMeta(["xp", "puan", "ödül"]);
    if (xpVal && !metaXp) {
      const xpDigits = xpVal.match(/^\+?(\d+)\s*(?:xp)?$/i);
      if (xpDigits) {
        metaXp = Number(xpDigits[1]);
        continue;
      }
    }
    const hintVal = matchLabeledMeta(["ipucu", "kelimeler", "hint"]);
    if (hintVal && !metaHint) {
      metaHint = hintVal;
      continue;
    }
    const modelVal = matchLabeledMeta([
      "örnek tercüme",
      "model tercüme",
      "tercümesi",
    ]);
    if (modelVal && !metaModelTr) {
      metaModelTr = modelVal;
      continue;
    }
    const urlVal = matchLabeledMeta(["link", "kaynak", "bağlantı", "url"]);
    if (urlVal && !metaUrl && /^\S+$/.test(urlVal)) {
      metaUrl = urlVal;
      continue;
    }

    if (!looksLikeQuiz) {
      const lowLine = t.toLocaleLowerCase("tr-TR");
      const fillAnsM = lowLine.match(
        /^(?:cevaplar|doğru\s*cevaplar|cevap\s*anahtarı|anahtar|answers)\s*[:\-]?\s*(.*)$/,
      );
      if (fillAnsM && metaFillAnswers.length === 0) {
        const sepIdx = t.search(/[:\-]/);
        const inlineRest = sepIdx >= 0 ? t.slice(sepIdx + 1).trim() : "";
        if (inlineRest) {
          metaFillAnswers.push(
            ...inlineRest
              .split(/[,،;]+/)
              .map((part) => part.replace(/^\d+[\)\.\-:]\s*/, "").trim())
              .filter(Boolean),
          );
        } else {
          inFillAnswerBlock = true;
        }
        continue;
      }
    }

    bodyLines.push(rawLine);
  }

  const bodyText = bodyLines.join("\n").trim() || trimmed;
  const nonEmptyLines = bodyText
    .split("\n")
    .map((l) => cleanMarkdownText(l))
    .filter((l) => Boolean(l) && !isDividerLine(l));

  if (!metaUrl) {
    const inlineUrl = bodyText.match(/(?:https?:\/\/\S+|\/kutuphane\/\S+)/i);
    if (inlineUrl) metaUrl = inlineUrl[0];
  }

  return {
    metaTitle,
    metaDesc,
    metaXp,
    metaHint,
    metaModelTr,
    metaUrl,
    metaFillAnswers,
    bodyText,
    nonEmptyLines,
    lowerAll: trimmed.toLocaleLowerCase("tr-TR"),
  };
}

function buildFillIrabFromContext(
  ctx: ParsedMetaContext,
  reasonPrefix?: string,
): SmartParsedBonusAssignment {
  let { metaTitle } = ctx;
  const { metaDesc, metaXp, metaFillAnswers, bodyText, nonEmptyLines, lowerAll } =
    ctx;

  const arabicLines: string[] = [];
  const promptItems: BonusFillIrabItem[] = [];
  let instruction = "";

  const extractInlineAnswer = (
    rawLine: string,
  ): { prompt: string; expectedAnswer?: string } => {
    // 1) (Cevap: ...), [Cevap: ...]
    const parenM = rawLine.match(
      /^(.*?)\s*[\(\[]\s*(?:cevap|doğru(?:\s+cevap)?|answer)\s*[:\-]\s*([^\)\]]+)[\)\]]\s*$/i,
    );
    if (parenM && parenM[1].trim() && parenM[2].trim()) {
      return { prompt: parenM[1].trim(), expectedAnswer: parenM[2].trim() };
    }
    // 2) | Cevap: ... veya | ...
    const pipeM = rawLine.match(
      /^(.*?)\s*\|\s*(?:(?:cevap|doğru(?:\s+cevap)?|answer)\s*[:\-]\s*)?(.+)$/i,
    );
    if (pipeM && pipeM[1].trim() && pipeM[2].trim()) {
      return { prompt: pipeM[1].trim(), expectedAnswer: pipeM[2].trim() };
    }
    // 3) -> ..., → ..., => ..., = ...
    const arrowM = rawLine.match(/^(.*?)\s*(?:->|→|=>|=)\s*(.+)$/);
    if (arrowM && arrowM[1].trim() && arrowM[2].trim()) {
      return { prompt: arrowM[1].trim(), expectedAnswer: arrowM[2].trim() };
    }
    // 4) Satır içinde tek [cevap] köşeli parantezi varsa boşluğa çevir
    const inlineBracket = rawLine.match(/\[([^\]]+)\]/);
    if (inlineBracket && !/(i['’]?rab|irab|irap|tahlil)/i.test(rawLine)) {
      const inner = inlineBracket[1].trim();
      const eqM = inner.match(/^([^=|]*?)\s*[=|]\s*(.+)$/);
      if (eqM) {
        const vis = eqM[1].trim();
        const ans = eqM[2].trim();
        return {
          prompt: rawLine.replace(/\[[^\]]+\]/, vis ? `[${vis}]` : "_____"),
          expectedAnswer: ans,
        };
      }
      return {
        prompt: rawLine.replace(/\[[^\]]+\]/, "_____"),
        expectedAnswer: inner,
      };
    }
    return { prompt: rawLine.trim() };
  };

  for (const l of nonEmptyLines) {
    const isBullet = /^(?:[-•*]|\d+[\)\.\-:])\s+/.test(l);
    const strippedBullet = l.replace(/^(?:[-•*]|\d+[\)\.\-:])\s+/, "").trim();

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
    } else if (!metaTitle && l.length <= 70 && nonEmptyLines.length > 1) {
      metaTitle = l.replace(/:$/, "");
    } else {
      arabicLines.push(l);
    }
  }

  // Eğer maddeler zaten kendi cümlelerini taşıyorsa (numaralı boşluk soruları), üstte tekrar metin kutusu gösterme!
  let passageAr =
    arabicLines.length > 0
      ? arabicLines.join("\n").trim()
      : promptItems.length > 0
        ? ""
        : bodyText;

  const hasBlankSyntax = /_{2,}|\.{4,}|\[[^\]]+\]/.test(bodyText);
  const isOpenIrabEssay =
    /(i['’]?rab|irab|irap|tahlil|إعراب|أعرب)/i.test(
      `${instruction} ${metaTitle} ${lowerAll}`,
    ) && !/(boşluk|doldur|فراغ)/i.test(`${instruction} ${metaTitle} ${lowerAll}`);

  if (promptItems.length === 0) {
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
          promptItems.push({
            id: `irab-${Date.now()}-${idx}`,
            prompt: `${idx}. boşluğa gelecek kelime`,
            expectedAnswer: inner,
          });
          return `___(${idx})___`;
        }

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
      reasonPrefix ||
      (keyedCount > 0
        ? `Boşluk doldurma (${promptItems.length} madde · otomatik puanlamalı)`
        : `İ'rab / boşluk doldurma (${promptItems.length} madde · öğretmen onaylı)`),
  };
}

function buildPracticeFromContext(
  ctx: ParsedMetaContext,
  reasonPrefix?: string,
): SmartParsedBonusAssignment {
  const { metaTitle, metaDesc, metaXp, metaUrl, nonEmptyLines } = ctx;
  const BULLET_RE = /^(?:[-•*☐✓]|\[[ xX]?\]|\d+[\)\.\-:])\s+/;
  const bulletLines = nonEmptyLines.filter((l) => BULLET_RE.test(l));
  const useLines = bulletLines.length >= 1 ? bulletLines : nonEmptyLines;
  const firstLineIsHeader =
    bulletLines.length >= 1 &&
    !BULLET_RE.test(nonEmptyLines[0]) &&
    nonEmptyLines[0].length <= 80;

  const checklist = useLines
    .map((l) =>
      l
        .replace(BULLET_RE, "")
        .replace(/^\[[ xX]?\]\s*/, "")
        .replace(/(?:https?:\/\/\S+|\/kutuphane\/\S+)/gi, "")
        .trim(),
    )
    .filter(Boolean);

  return {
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
      checklist: checklist.length > 0 ? checklist : [ctx.bodyText],
      ...(metaUrl ? { resourceUrl: metaUrl } : {}),
    } satisfies BonusPracticeContent,
    detectedReason:
      reasonPrefix ||
      `${checklist.length} maddelik pratik görev listesi otomatik algılandı`,
  };
}

function buildReadingQaFromContext(
  ctx: ParsedMetaContext,
  reasonPrefix?: string,
): SmartParsedBonusAssignment | null {
  let { metaTitle } = ctx;
  const { metaDesc, metaXp, metaUrl, nonEmptyLines } = ctx;

  const isExplicitQuestionLine = (l: string) =>
    /^(?:soru|sorular|özet\s*sorusu|anlama\s*sorusu|soru\s*\d*)\s*[:\-]/i.test(l);

  const firstQuestionIdx = nonEmptyLines.findIndex(
    (l, idx) =>
      idx > 0 && (isExplicitQuestionLine(l) || /[?؟]\s*$/.test(l)),
  );

  if (firstQuestionIdx <= 0 && !reasonPrefix) return null;

  let questionLines: string[] = [];
  let passageParts: string[] = [];

  if (firstQuestionIdx > 0) {
    passageParts = nonEmptyLines
      .slice(0, firstQuestionIdx)
      .filter((l) => l !== metaUrl && !/^(?:metin|okuma\s*parçası|parça)\s*[:\-]?$/i.test(l))
      .map((l) => l.replace(/^(?:metin|okuma\s*parçası|parça)\s*[:\-]\s*/i, "").trim())
      .filter(Boolean);
    questionLines = nonEmptyLines
      .slice(firstQuestionIdx)
      .filter((l) => l !== metaUrl)
      .map((l) =>
        l
          .replace(
            /^(?:soru|sorular|özet\s*sorusu|anlama\s*sorusu|soru\s*\d*)\s*[:\-]\s*/i,
            "",
          )
          .trim(),
      )
      .filter(Boolean);
  } else {
    passageParts = nonEmptyLines.filter((l) => l !== metaUrl);
    questionLines = ["Metinden çıkardığın ana fikri kısaca özetle."];
  }

  if (
    !metaTitle &&
    passageParts.length > 1 &&
    passageParts[0].length <= 65 &&
    countArabicRatio(passageParts[0]) < 0.2
  ) {
    metaTitle = passageParts.shift()!.replace(/:$/, "");
  }

  const passage = passageParts.join("\n\n").trim();
  const question = questionLines.join("\n").trim();
  if (!passage || !question) return null;

  const words = passage.split(/\s+/).filter(Boolean).length;
  return {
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
      question,
      ...(metaUrl ? { bookUrl: metaUrl } : {}),
    } satisfies BonusReadingQaContent,
    detectedReason:
      reasonPrefix || "Okuma metni + anlama sorusu otomatik algılandı",
  };
}

function buildTranslationFromContext(
  ctx: ParsedMetaContext,
  reasonPrefix?: string,
): SmartParsedBonusAssignment {
  let { metaTitle, metaDesc } = ctx;
  const { metaXp, metaHint, metaModelTr, bodyText, nonEmptyLines, lowerAll } =
    ctx;

  const cleanedLines = nonEmptyLines
    .filter((l) => !/^(?:metin|arapça\s*metin|tercüme\s*metni)\s*[:\-]?$/i.test(l))
    .map((l) =>
      l.replace(/^(?:metin|arapça\s*metin|tercüme\s*metni)\s*[:\-]\s*/i, "").trim(),
    )
    .filter(Boolean);

  if (
    cleanedLines.length > 1 &&
    /(tercüme|çevir|ترجم|aşağıdaki)/i.test(cleanedLines[0])
  ) {
    const first = cleanedLines.shift()!;
    if (!metaDesc) metaDesc = first;
  } else if (
    !metaTitle &&
    cleanedLines.length > 1 &&
    cleanedLines[0].length <= 65 &&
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
      reasonPrefix ||
      (direction === "ar-to-tr"
        ? "Arapça → Türkçe tercüme ödevi otomatik algılandı"
        : "Türkçe → Arapça tercüme ödevi otomatik algılandı"),
  };
}

/**
 * Tek bir metin kutusuna yapıştırılan herhangi bir ödevi (düz metin, soru listesi,
 * Arapça tercüme parçası, i'rab/boşluk doldurma, okuma+soru, görev listesi veya JSON)
 * otomatik tanıyıp başlığını, XP'sini ve yapılandırılmış formunu üretir.
 * İsteğe bağlı `forcedType` ile öğretmen tek tıkla türü değiştirebilir.
 */
export function parseSmartBonusAssignment(
  raw: string,
  forcedType?: BonusAssignmentType | null,
): { parsed: SmartParsedBonusAssignment | null; error: string | null } {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (!trimmed) {
    return { parsed: null, error: null };
  }

  // 1. JSON biçiminde yapıştırılmışsa (tür elle zorlanmadıysa) doğrudan oku
  if (!forcedType && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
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
              missingAnswerCount: 0,
            },
            error: null,
          };
        }
      } else if (obj && typeof obj === "object") {
        const rawType = String(obj.assignmentType ?? obj.type ?? "").trim();
        const explicitTitle = String(obj.title ?? "").trim();
        const explicitDesc = String(obj.description ?? "").trim();
        const explicitXp = Number(obj.maxXp ?? obj.xp ?? 0);

        if (
          rawType === "quiz" ||
          Array.isArray(obj.questions) ||
          Array.isArray(
            (obj.content as Record<string, unknown> | undefined)?.questions,
          )
        ) {
          const qSource = Array.isArray(obj.questions)
            ? JSON.stringify(obj.questions)
            : JSON.stringify(
                (obj.content as Record<string, unknown>)?.questions ?? [],
              );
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
                missingAnswerCount: 0,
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
              const itemObj = (it as Record<string, unknown>) ?? {};
              const p = String(itemObj.prompt ?? "").trim();
              const exp = String(
                itemObj.expectedAnswer ??
                  itemObj.answer ??
                  itemObj.expected ??
                  itemObj.expectedHint ??
                  "",
              ).trim();
              return {
                id: `irab-${Date.now()}-${idx + 1}`,
                prompt: p,
                ...(exp ? { expectedAnswer: exp } : {}),
              };
            })
            .filter((it) => it.prompt);
          if (items.length > 0) {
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

  const ctx = extractMetaContext(trimmed);

  // Öğretmen önizlemeden türü elle seçtiyse doğrudan o türde ayrıştır
  if (forcedType) {
    if (forcedType === "quiz") {
      const quizAttempt = parseQuickQuizInput(ctx.bodyText);
      if (quizAttempt.questions.length > 0) {
        const qCount = quizAttempt.questions.length;
        return {
          parsed: {
            title:
              ctx.metaTitle ||
              quizAttempt.extractedTitle ||
              `Günün Testi (${qCount} Soru)`,
            assignmentType: "quiz",
            description:
              ctx.metaDesc ||
              quizAttempt.extractedDescription ||
              "Soruları dikkatlice okuyup doğru şıkkı işaretle.",
            maxXp:
              ctx.metaXp > 0 ? roundXpTo5(ctx.metaXp) : roundXpTo5(qCount * 15),
            content: { questions: quizAttempt.questions },
            detectedReason: `${qCount} soruluk test olarak ayarlandı`,
            missingAnswerCount: quizAttempt.missingAnswerCount ?? 0,
          },
          error: null,
        };
      }
      return {
        parsed: null,
        error:
          "Test modu için her sorunun altında en az 2 harf şıkkı (A) ... B) ...) bulunmalıdır.",
      };
    }
    if (forcedType === "fill_irab") {
      return {
        parsed: buildFillIrabFromContext(ctx, "Boşluk / İ'rab olarak ayarlandı"),
        error: null,
      };
    }
    if (forcedType === "practice") {
      return {
        parsed: buildPracticeFromContext(ctx, "Pratik görev listesi olarak ayarlandı"),
        error: null,
      };
    }
    if (forcedType === "reading_qa") {
      const r = buildReadingQaFromContext(ctx, "Okuma & Özet olarak ayarlandı");
      return { parsed: r, error: r ? null : "Okuma metni oluşturulamadı." };
    }
    return {
      parsed: buildTranslationFromContext(ctx, "Tercüme ödevi olarak ayarlandı"),
      error: null,
    };
  }

  // ---- ÖNCELİK 1: ÇOKTAN SEÇMELİ TEST ----
  const quizAttempt = parseQuickQuizInput(ctx.bodyText);
  if (quizAttempt.questions.length > 0) {
    const qCount = quizAttempt.questions.length;
    return {
      parsed: {
        title:
          ctx.metaTitle ||
          quizAttempt.extractedTitle ||
          `Günün Testi (${qCount} Soru)`,
        assignmentType: "quiz",
        description:
          ctx.metaDesc ||
          quizAttempt.extractedDescription ||
          "Soruları dikkatlice okuyup doğru şıkkı işaretle.",
        maxXp:
          ctx.metaXp > 0 ? roundXpTo5(ctx.metaXp) : roundXpTo5(qCount * 15),
        content: { questions: quizAttempt.questions },
        detectedReason: `${qCount} soruluk çoktan seçmeli test otomatik algılandı`,
        missingAnswerCount: quizAttempt.missingAnswerCount ?? 0,
      },
      error: null,
    };
  }

  // ---- ÖNCELİK 2: İ'RAB / BOŞLUK DOLDURMA ----
  // Yatay çizgiler (___) ve Markdown görev kutucukları (- [ ] / - [x]) hariç gerçek boşluk veya [kelime]
  const textForBlankCheck = ctx.nonEmptyLines
    .map((l) => l.replace(/^(?:[-•*]\s*)?\[[ xX✓]?\]\s+/, ""))
    .join("\n");
  const hasBlankSyntax = /_{2,}|\.{4,}|\[[^\s\]]+[^\]]*\]/.test(
    textForBlankCheck,
  );
  const hasIrabKeyword =
    /(i['’]?rab|irab|irap|harekele|hareke|boşluk|إعراب|أعرب|تشكيل|فراغ)/i.test(
      ctx.lowerAll,
    );

  if (hasBlankSyntax || hasIrabKeyword) {
    return {
      parsed: buildFillIrabFromContext(ctx),
      error: null,
    };
  }

  const hasTranslationKeyword = /(tercüme|çevir|ترجم)/i.test(ctx.lowerAll);

  // ---- ÖNCELİK 3: KISA OKUMA & SORU-CEVAP (Açık Metin:/Soru: veya paragraf + ? soruları) ----
  const hasExplicitReadingStructure = ctx.nonEmptyLines.some((l) =>
    /^(?:metin|okuma\s*parçası|soru|sorular|özet\s*sorusu|anlama\s*sorusu)\s*[:\-]?/i.test(
      l.toLocaleLowerCase("tr-TR"),
    ),
  );
  if (!hasTranslationKeyword && hasExplicitReadingStructure) {
    const readingParsed = buildReadingQaFromContext(ctx);
    if (readingParsed) {
      return { parsed: readingParsed, error: null };
    }
  }

  // ---- ÖNCELİK 4: PRATİK GÖREV LİSTESİ ----
  const bulletLines = ctx.nonEmptyLines.filter((l) =>
    /^(?:[-•*☐✓]|\[[ xX]?\]|\d+[\)\.\-:])\s+/.test(l),
  );
  const allBulletsAreQuestions =
    bulletLines.length > 0 && bulletLines.every((l) => /[?؟]\s*$/.test(l));
  if (bulletLines.length >= 2 && !hasTranslationKeyword && !allBulletsAreQuestions) {
    return {
      parsed: buildPracticeFromContext(ctx),
      error: null,
    };
  }

  // ---- ÖNCELİK 5: KISA OKUMA & SORU-CEVAP (Başlıksız paragraf + sonundaki soru) ----
  if (!hasTranslationKeyword) {
    const readingParsed = buildReadingQaFromContext(ctx);
    if (readingParsed) {
      return { parsed: readingParsed, error: null };
    }
  }

  // ---- ÖNCELİK 6: TERCÜME ÖDEVİ ----
  return {
    parsed: buildTranslationFromContext(ctx),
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
