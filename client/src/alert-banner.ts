// Encounter-alert banner ownership (pure, unit-testable).
// A banner belongs to exactly one battle: it must never survive into the
// next battle (chain roll, flee + new encounter, battle end). The banner
// carries the battleId (and opponent species) it was raised for, and is
// only visible while that very battle — with its alert — is on screen.
export interface AlertBannerLike {
  battleId?: string | number | null;
  speciesId?: number | null;
  [key: string]: any;
}
export interface BattleLike {
  id?: string | number | null;
  kind?: string;
  alert?: any;
  opponent?: { speciesId?: number | null } | null;
}

export function visibleAlertBanner<T extends AlertBannerLike>(
  banner: T | null | undefined,
  battle: BattleLike | null | undefined,
): T | null {
  if (!banner || !battle) return null;
  if (battle.kind !== 'wild' || !battle.alert) return null;
  if (banner.battleId == null || banner.battleId !== battle.id) return null;
  // Belt and braces: even if a battle id were reused, the banner may only
  // ever name the opponent of the battle currently on screen.
  if (banner.speciesId != null && battle.opponent?.speciesId != null
    && banner.speciesId !== battle.opponent.speciesId) return null;
  return banner;
}
