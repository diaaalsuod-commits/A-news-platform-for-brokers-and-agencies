import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './database.module.js';
import { FilesModule } from './files.module.js';
import { MailModule } from './mail.module.js';
import { AuthController } from '../controllers/auth/auth.controller.js';
import { AuthGuard, CsrfGuard, RolesGuard } from '../middleware/guards.js';
import { MeController } from '../controllers/auth/me.controller.js';
import { AccountLinks } from '../services/auth/account-links.service.js';
import { AccountService } from '../services/auth/account.service.js';
import { ActivationService } from '../services/auth/activation.service.js';
import { AuthService } from '../services/auth/auth.service.js';
import { InvitationService } from '../services/auth/invitation.service.js';
import { MeService } from '../services/auth/me.service.js';
import { PasswordService } from '../services/auth/password.service.js';
import { SessionTerminationListener } from '../listeners/session-termination.listener.js';
import { SessionService } from '../services/auth/session.service.js';
import { UserDirectory } from '../services/auth/user-directory.service.js';
import { InvitationRepository } from '../repositories/auth/invitation.repository.js';
import { PasswordHasher } from '../support/security/password-hasher.js';
import { PasswordResetRepository } from '../repositories/auth/password-reset.repository.js';
import { SessionRepository } from '../repositories/auth/session.repository.js';
import { DirectoryRepository } from '../repositories/auth/directory.repository.js';
import { UserRepository } from '../repositories/auth/user.repository.js';

@Module({
  // identity imports no other module. What it needs from agency and admin comes through the ports in
  // services/auth/ports.ts, bound in src/providers/identity-ports.module.ts (docs/decisions.md, P3.1).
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
