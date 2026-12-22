import { type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer, Reflector } from '@nestjs/core';
import type { UserRole } from '@reih/contracts';
import { IS_PUBLIC } from '../../src/middleware/public.decorator.js';
import { type RateLimitOptions, rateLimitsOf } from '../../src/middleware/rate-limit.js';
import { ROLES } from '../../src/middleware/roles.decorator.js';

export type RouteMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Route {
  method: RouteMethod;
  /** Without the /api/v1 prefix and without slashes at its ends: "projects/:projectId". */
  path: string;
  /** What @Roles() names, or null without it. */
  roles: UserRole[] | null;
  public: boolean;
  limits: RateLimitOptions[];
}

/** "GET projects/:projectId", the name of a route in the tests and in the endpoint table. */
export const routeName = (route: Pick<Route, 'method' | 'path'>): string =>
  `${route.method} ${route.path}`;

/** Every route of the running application, read from its controllers, sorted by path. */
export function registeredRoutes(app: INestApplication): Route[] {
  const reflector = app.get(Reflector);
  const routes: Route[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const { metatype } of module.controllers.values()) {
      if (typeof metatype !== 'function') continue;
      const controller = metatype as new () => object;
      const prototype = controller.prototype as Record<string, unknown>;
      for (const name of Object.getOwnPropertyNames(prototype)) {
        const handler = prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (method === undefined) continue;
        const targets = [handler as never, controller];
        routes.push({
          method: RequestMethod[method] as RouteMethod,
          path: [controller, handler]
            .map((target) => Reflect.getMetadata(PATH_METADATA, target) as string)
            .map((path) => path.replace(/^\/|\/$/g, ''))
            .filter(Boolean)
            .join('/'),
          roles: reflector.getAllAndOverride<UserRole[] | undefined>(ROLES, targets) ?? null,
          public: reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, targets) === true,
          limits: rateLimitsOf(handler as (...args: never[]) => unknown),
        });
      }
    }
  }
  const order = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  return routes.sort(
    (a, b) =>
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0) ||
      order.indexOf(a.method) - order.indexOf(b.method),
  );
}
