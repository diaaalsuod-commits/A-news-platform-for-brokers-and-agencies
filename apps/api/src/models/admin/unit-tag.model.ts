import { pgTable } from 'drizzle-orm/pg-core';
import { lookupColumns } from './lookup-columns.js';

export const unitTags = pgTable('unit_tags', lookupColumns('unit_tags'));
