import { foreignKey, pgTable, primaryKey, uuid } from 'drizzle-orm/pg-core';
import { projects } from './project.model.js';
import { salesContacts } from './sales-contact.model.js';

export const projectSalesContacts = pgTable(
  'project_sales_contacts',
  {
    projectId: uuid('project_id').notNull(),
    salesContactId: uuid('sales_contact_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'project_sales_contacts_pkey', columns: [t.projectId, t.salesContactId] }),
    foreignKey({
      name: 'project_sales_contacts_project_id_fk',
      columns: [t.projectId],
      foreignColumns: [projects.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'project_sales_contacts_sales_contact_id_fk',
      columns: [t.salesContactId],
      foreignColumns: [salesContacts.id],
    }).onDelete('cascade'),
  ],
);
