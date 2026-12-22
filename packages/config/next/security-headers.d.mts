/** OpenFreeMap, the one outside host the web apps talk to. */
export declare const MAP_HOST: string;

/** The security headers of every page and file of both web apps, for headers() of next.config.ts. */
export declare function webSecurityHeaders(options: {
  development: boolean;
}): { key: string; value: string }[];
