/**
 * @typedef {{ kind: "submit", action: "know" | "unknown" | "already_known" } | { kind: "defer" }} RearapcaSwipeOutcome
 */

/**
 * Kart kaydırmasını ekrandaki iki karar butonuyla aynı eyleme dönüştürür.
 * Kartın görünüm aşaması bu kararı etkilemez; kullanıcı anlamı açtıktan veya
 * bir alıştırmayı tamamladıktan sonra da aynı yönler çalışmaya devam eder.
 *
 * @param {{
 *   direction: "left" | "right",
 *   invertSwipe?: boolean,
 *   sessionKind: "new" | "review",
 *   isInLearningPhase?: boolean,
 * }} options
 * @returns {RearapcaSwipeOutcome}
 */
export function resolveRearapcaSwipeOutcome({
  direction,
  invertSwipe = false,
  sessionKind,
  isInLearningPhase = false,
}) {
  const outcomeDirection = invertSwipe
    ? direction === "left"
      ? "right"
      : "left"
    : direction;

  if (sessionKind === "review" || isInLearningPhase) {
    return {
      kind: "submit",
      action: outcomeDirection === "left" ? "know" : "unknown",
    };
  }

  return outcomeDirection === "left"
    ? { kind: "submit", action: "already_known" }
    : { kind: "defer" };
}
