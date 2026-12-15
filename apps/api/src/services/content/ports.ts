/*
 * What content needs from modules it may not import (docs/decisions.md, P4.4 rule 5). Content
 * imports only admin; src/providers/content-ports.module.ts binds each port to the owning module's public
 * service.
 */

/**
 * FR-DAT-09: who changed a unit's price or status, by name. Bound to identity's UserDirectory.
 * The display name only, never an email or a phone; null when the user has none, and an unknown id
 * is left out of the map.
 */
export abstract class OperatorNamesPort {
  abstract displayNames(userIds: readonly string[]): Promise<Map<string, string | null>>;
}
