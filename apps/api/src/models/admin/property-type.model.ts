import { pgTable } from 'drizzle-orm/pg-core';
import { lookupColumns } from './lookup-columns.js';

export const propertyTypes = pgTable('property_types', lookupColumns('property_types'));
