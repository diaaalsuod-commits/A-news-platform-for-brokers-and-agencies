/** What a reveal is judged by. FR-CNT-02 (Phase 9) adds the user's reveals of the Syria day. */
export interface RevealFacts {
  /** BR-10: the user's agency is active now, whatever it was when the session started. */
  agencyActive: boolean;
  /** FR-DAT-02, BR-08: the contact is active and assigned to this project, which is published. */
  contactAvailable: boolean;
}

export type RevealRefusal = 'AGENCY_SUSPENDED' | 'CONTACT_NOT_AVAILABLE';

type RevealRule = (facts: RevealFacts) => RevealRefusal | null;

/** BR-10, in the order of UC-02.8: the first rule that refuses gives the answer. */
const RULES: readonly RevealRule[] = [
  ({ agencyActive }) => (agencyActive ? null : 'AGENCY_SUSPENDED'),
  ({ contactAvailable }) => (contactAvailable ? null : 'CONTACT_NOT_AVAILABLE'),
];

/** Why this reveal is refused, or null when it is allowed. */
export function refusalOf(facts: RevealFacts): RevealRefusal | null {
  for (const rule of RULES) {
    const refusal = rule(facts);
    if (refusal) return refusal;
  }
  return null;
}
