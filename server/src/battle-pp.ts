// PP only matters in trainer-style battles. Field (wild) battles never
// consume PP and never block a move for lack of it.
export const ppAppliesToBattle = (kind: string) => kind !== 'wild' && kind !== 'field-trainer';
