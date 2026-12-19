# mail

Outgoing email.

**What goes here**

- `MailService`, the one place every email goes through.
- The templates, in Arabic and English.
- `MailDeliveryError`, which carries no message and no address, so no recipient reaches the log.

**What must not**

- The decision to send an email: it belongs in a service.
- An import of an area.

**Example:** [mail.service.ts](./mail.service.ts): renders a template and sends it over SMTP.

**Enforced by:** `boundaries/dependencies` in [apps/api/eslint.config.mjs](../../eslint.config.mjs). `mail/` may import only `config/`, `events/` and `support/`.
