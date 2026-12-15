import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '../../providers/database.module.js';
import { FilesModule } from '../../providers/files.module.js';
import { MailModule } from '../../providers/mail.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthGuard, CsrfGuard, RolesGuard } from './controllers/guards.js';
import { MeController } from './controllers/me.controller.js';
import { AccountLinks } from './services/account-links.service.js';
import { AccountService } from './services/account.service.js';
import { ActivationService } from './services/activation.service.js';
import { AuthService } from './services/auth.service.js';
import { InvitationService } from './services/invitation.service.js';
import { MeService } from './services/me.service.js';
import { PasswordService } from './services/password.service.js';
import { SessionTerminationListener } from './services/listeners/session-termination.listener.js';
import { SessionService } from './services/session.service.js';
import { UserDirectory } from './services/user-directory.service.js';
import { InvitationRepository } from './models/repositories/invitation.repository.js';
import { PasswordHasher } from '../../support/security/password-hasher.js';
import { PasswordResetRepository } from './models/repositories/password-reset.repository.js';
import { SessionRepository } from './models/repositories/session.repository.js';
import { DirectoryRepository } from './models/repositories/directory.repository.js';
import { UserRepository } from './models/repositories/user.repository.js';

@Module({
  // identity imports no other module. What it needs from agency and admin comes through the ports in
  // services/ports.ts, bound in src/identity-ports.module.ts (docs/decisions.md, P3.1).
  imports: [DatabaseModule, MailModule, FilesModule],
  controllers: [AuthController, MeController],
  providers: [
    UserRepository,
    SessionRepository,
    InvitationRepository,
    PasswordResetRepository,
    DirectoryRepository,
    PasswordHasher,
    AccountLinks,
    SessionService,
    MeService,
    AuthService,
    ActivationService,
    InvitationService,
    PasswordService,
    AccountService,
    UserDirectory,
    SessionTerminationListener,
    // Global guards run in this order: session, then CSRF, then role.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [InvitationService, UserDirectory],
})
export class IdentityModule {}
