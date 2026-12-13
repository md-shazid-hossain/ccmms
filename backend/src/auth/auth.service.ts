import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { UserRole, Visibility } from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import { Location } from '../database/entities/reference.entity';
import { Session } from '../database/entities/session.entity';
import { CompleteResetDto, LoginDto, RegisterDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private dataSource: DataSource,
    private jwtService: JwtService,
    @InjectRepository(Account) private accountRepo: Repository<Account>,
    @InjectRepository(Location) private locationRepo: Repository<Location>,
    @InjectRepository(Session) private sessionRepo: Repository<Session>,
    @InjectRepository(AuditEvent) private auditRepo: Repository<AuditEvent>,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const location = await this.locationRepo.findOne({
      where: { id: dto.locationId, active: true },
    });
    if (!location)
      throw new BadRequestException(
        'Selected community location is invalid or inactive',
      );

    const existing = await this.accountRepo.findOne({ where: { email } });
    if (existing)
      throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const saved = await this.dataSource.transaction(async (manager) => {
      const account = manager.create(Account, {
        role: UserRole.USER, // FR-01: self-registration creates User only
        name: dto.name.trim(),
        email,
        passwordHash,
        locationId: location.id,
        phone: dto.phone?.trim(),
        active: true,
      });
      const created = await manager.save(account);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'ACCOUNT_REGISTERED',
          entityType: 'ACCOUNT',
          entityId: created.id,
          actorId: created.id,
          visibility: Visibility.STAFF_ONLY,
          safeMetadata: { role: UserRole.USER, locationId: location.id },
        }),
      );

      return created;
    });

    return {
      id: saved.id,
      name: saved.name,
      email: saved.email,
      role: saved.role,
      locationId: saved.locationId,
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const account = await this.accountRepo
      .createQueryBuilder('a')
      .addSelect('a.passwordHash')
      .where('a.email = :email', { email })
      .getOne();

    // FR-02: reject incorrect credentials without exposing account existence
    if (!account || !account.active) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, account.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({ accountId: account.id, expiresAt }),
    );

    await this.auditRepo.save(
      this.auditRepo.create({
        eventType: 'AUTH_LOGIN',
        entityType: 'SESSION',
        entityId: session.id,
        actorId: account.id,
        visibility: Visibility.STAFF_ONLY,
      }),
    );

    const accessToken = await this.jwtService.signAsync({
      sub: account.id,
      sid: session.id,
      role: account.role,
    });

    return {
      accessToken,
      user: {
        id: account.id,
        name: account.name,
        email: account.email,
        role: account.role,
        locationId: account.locationId,
      },
    };
  }

  async logout(sessionId: string, actorId: string) {
    await this.sessionRepo.update({ id: sessionId }, { revokedAt: new Date() });
    await this.auditRepo.save(
      this.auditRepo.create({
        eventType: 'AUTH_LOGOUT',
        entityType: 'SESSION',
        entityId: sessionId,
        actorId,
        visibility: Visibility.STAFF_ONLY,
      }),
    );
    return { message: 'Signed out' };
  }

  async completePasswordReset(dto: CompleteResetDto) {
    const email = dto.email.trim().toLowerCase();
    const account = await this.accountRepo
      .createQueryBuilder('a')
      .addSelect(['a.resetTokenHash', 'a.resetExpiry'])
      .where('a.email = :email', { email })
      .getOne();

    if (
      !account ||
      !account.active ||
      !account.resetTokenHash ||
      !account.resetExpiry ||
      account.resetExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired temporary credential');
    }

    const matches = await bcrypt.compare(
      dto.temporaryCredential,
      account.resetTokenHash,
    );
    if (!matches)
      throw new BadRequestException('Invalid or expired temporary credential');

    const newHash = await bcrypt.hash(dto.newPassword, 12);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Account,
        { id: account.id },
        {
          passwordHash: newHash,
          resetTokenHash: null as any,
          resetExpiry: null as any,
        },
      );
      // Revoke existing sessions on password reset
      await manager
        .createQueryBuilder()
        .update(Session)
        .set({ revokedAt: new Date() })
        .where('account_id = :id AND revoked_at IS NULL', { id: account.id })
        .execute();

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'PASSWORD_RESET_COMPLETED',
          entityType: 'ACCOUNT',
          entityId: account.id,
          actorId: account.id,
          visibility: Visibility.STAFF_ONLY,
        }),
      );
    });

    return {
      message: 'Password updated. Please sign in with your new password.',
    };
  }
}
