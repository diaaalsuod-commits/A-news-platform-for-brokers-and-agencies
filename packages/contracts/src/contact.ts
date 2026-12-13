import { z } from 'zod';

// Sales contact reveal (SRS 4.7): POST /api/v1/contacts/:id/reveal, for the Broker and the Agency
// Admin. Its answer is the only one for them that carries a contact's phone, WhatsApp or email.

/**
 * The project the contact is shown on. Strict: the user and the agency come from the session, so a
 * body that names an agency is refused.
 */
export const revealContactRequestSchema = z.object({ projectId: z.uuid() }).strict();
export type RevealContactRequest = z.infer<typeof revealContactRequestSchema>;

/** FR-CNT-01, FR-CNT-03: the numbers to call, open in WhatsApp or copy. */
export const revealedContactSchema = z.object({
  contactId: z.uuid(),
  projectId: z.uuid(),
  fullName: z.string(),
  title: z.string().nullable(),
  languages: z.array(z.string()),
  phone: z.string(),
  whatsapp: z.string().nullable(),
  email: z.string().nullable(),
  revealedAt: z.iso.datetime(),
});
export type RevealedContact = z.infer<typeof revealedContactSchema>;
