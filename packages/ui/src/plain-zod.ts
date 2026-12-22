import { config } from 'zod';

/*
 * NFR-08: zod compiles a schema with eval when it can. The pages' policy refuses eval, and each try would be
 * reported in the console, so in the browser zod uses its plain parser. A schema reads this setting when
 * it is made, so src/instrumentation-client.ts of both apps imports this file: Next.js runs it before
 * any other code of the page.
 */
config({ jitless: true });
