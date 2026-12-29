// New-player tutorial state: pure decisions mirrored by the endpoints in
// index.ts. Existing accounts are grandfathered (tutorial_done defaults
// to 1 in db.ts); only fresh registrations start at 0.
export const TUTORIAL_STEPS = 16;
export const TUTORIAL_FREE_SUMMON_BANNER = 'starters';
export const TUTORIAL_REWARD = { silver: 5000, itemId: 'poke-ball', itemQty: 5 };

export const tutorialShouldOpen = (u: any) =>
  Number(u?.tutorial_done ?? 1) === 0;

export const clampTutorialStep = (step: unknown) =>
  Math.max(0, Math.min(TUTORIAL_STEPS - 1, Math.floor(Number(step) || 0)));

// Free summon / finish reward are each claimable exactly once, ever.
export const canClaimFreeSummon = (u: any) =>
  Number(u?.tutorial_free_summon || 0) === 0;
export const canClaimReward = (u: any, skipped: boolean) =>
  !skipped && Number(u?.tutorial_reward || 0) === 0;
