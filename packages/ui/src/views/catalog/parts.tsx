'use client';

import type { ReactNode } from 'react';
import { richTags } from '../../components/text';

/**
 * Rich-text tags of the catalog messages: <user> keeps text the broker or the content team typed
 * (a title, a client or project name) in its own direction inside a message of either language.
 */
export const userTags = { ...richTags, user: (chunks: ReactNode) => <bdi>{chunks}</bdi> };
