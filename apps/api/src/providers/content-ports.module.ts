import { Global, Module, type Provider } from '@nestjs/common';
import { OperatorNamesPort } from '../services/content/index.js';
import { IdentityModule } from './identity.module.js';
import { UserDirectory } from '../services/auth/index.js';

/** A typed useExisting: the implementation must have every method the port declares. */
function bind<T>(
  port: abstract new () => T,
  implementation: new (...args: never[]) => T,
): Provider {
  return { provide: port, useExisting: implementation };
}

/**
 * Binds content's ports to identity's public services (docs/decisions.md, P4.4 rule 5).
 *
 * Content imports only admin, and identity imports no other module, so neither import edge is
 * added. Global modules are not import edges in Nest, so this adds no cycle. A missing binding
 * stops the application at startup, which every API test exercises.
 *
 * UserDirectory must never depend on a content provider, or the providers would form a cycle.
 */
@Global()
@Module({
  imports: [IdentityModule],
  providers: [bind(OperatorNamesPort, UserDirectory)],
  exports: [OperatorNamesPort],
})
export class ContentPortsModule {}
