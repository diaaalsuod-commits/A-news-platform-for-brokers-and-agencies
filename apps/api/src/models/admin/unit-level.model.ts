import { pgTable } from 'drizzle-orm/pg-core';
import { lookupColumns } from './lookup-columns.js';

export const unitLevels = pgTable('unit_levels', lookupColumns('unit_levels'));
