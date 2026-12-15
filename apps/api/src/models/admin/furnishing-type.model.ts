import { pgTable } from 'drizzle-orm/pg-core';
import { lookupColumns } from './lookup-columns.js';

export const furnishingTypes = pgTable('furnishing_types', lookupColumns('furnishing_types'));
