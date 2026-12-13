import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { DataSource, In, Repository } from 'typeorm';
import { JobState, UserRole, Visibility } from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import { Location } from '../database/entities/reference.entity';
import { Session } from '../database/entities/session.entity';
import { Assignment } from '../database/entities/work.entity';
import {
  AdminCreateAccountDto,
  AdminUpdateAccountDto,
  ChangePasswordDto,
  UpdateOwnProfileDto,
} from './dto/accounts.dto';

@Injectable()
export class AccountsService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(Account) private accountRepo: Repository<Account>,
    @InjectRepository(Location) private locationRepo: Repository<Location>,
    @InjectRepository(Assignment)
    private assignmentRepo: Repository<Assignment>,
  ) {}

  async getOwnProfile(accountId: string) {
    const account = await this.accountRepo.findOne({
      where: { id: accountId },
      relations: { location: true },
    });
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }

  async updateOwnProfile(accountId: string, dto: UpdateOwnProfileDto) {
    const account = await this.accountRepo.findOne({
      where: { id: accountId },
    });
    if (!account) throw new NotFoundException('Account not found');

    if (dto.locationId) {
      const loc = await this.locationRepo.findOne({
        where: { id: dto.locationId, active: true },
      });
      if (!loc) throw new BadRequestException('Invalid or inactive location');
      account.locationId = loc.id;
    }
    if (dto.name !== undefined) account.name = dto.name.trim();
    if (dto.phone !== undefined) account.phone = dto.phone.trim();

    return this.dataSource.transaction(async (manager) => {
      const updated = await manager.save(account);
      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'PROFILE_UPDATED',
          entityType: 'ACCOUNT',
          entityId: account.id,
          actorId: account.id,
          visibility: Visibility.STAFF_ONLY,
        }),
      );
      return updated;
    });
  }

  async changeOwnPassword(accountId: string, dto: ChangePasswordDto) {
    const account = await this.accountRepo
      .createQueryBuilder('a')
      .addSelect('a.passwordHash')
      .where('a.id = :id', { id: accountId })
      .getOne();
    if (!account) throw new NotFoundException('Account not found');

    const ok = await bcrypt.compare(dto.currentPassword, account.passwordHash);
    if (!ok) throw new BadRequestException('Current password is incorrect');

    const newHash = await bcrypt.hash(dto.newPassword, 12);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Account,
        { id: accountId },
        { passwordHash: newHash },
      );
      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'PASSWORD_CHANGED',
          entityType: 'ACCOUNT',
          entityId: accountId,
          actorId: accountId,
          visibility: Visibility.STAFF_ONLY,
        }),
      );
    });

    return { message: 'Password updated' };
  }

  async listAccounts(role?: UserRole) {
    return this.accountRepo.find({
      where: role ? { role } : {},
      relations: { location: true },
      order: { createdAt: 'DESC' },
    });
  }

  async adminCreateStaff(adminId: string, dto: AdminCreateAccountDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.accountRepo.findOne({ where: { email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);

    return this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Account, {
          role: dto.role,
          name: dto.name.trim(),
          email,
          passwordHash,
          phone: dto.phone?.trim(),
          active: true,
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'STAFF_ACCOUNT_CREATED',
          entityType: 'ACCOUNT',
          entityId: created.id,
          actorId: adminId,
          visibility: Visibility.STAFF_ONLY,
          safeMetadata: { role: dto.role },
        }),
      );

      return created;
    });
  }

  async adminUpdateAccount(
    adminId: string,
    targetId: string,
    dto: AdminUpdateAccountDto,
  ) {
    const target = await this.accountRepo.findOne({ where: { id: targetId } });
    if (!target) throw new NotFoundException('Account not found');

    // FR-04: Guard against disabling last active Admin or Technician with active/pending job
    if (dto.active === false && target.active) {
      if (target.role === UserRole.ADMIN) {
        const activeAdmins = await this.accountRepo.count({
          where: { role: UserRole.ADMIN, active: true },
        });
        if (activeAdmins <= 1) {
          throw new ConflictException(
            'Cannot disable the last active Admin account',
          );
        }
      }

      if (target.role === UserRole.TECHNICIAN) {
        const activeJobs = await this.assignmentRepo.count({
          where: {
            technicianId: target.id,
            jobState: In([JobState.PENDING, JobState.ACTIVE]),
          },
        });
        if (activeJobs > 0) {
          throw new ConflictException(
            'Cannot disable a technician with active or pending jobs; reassign jobs first',
          );
        }
      }
    }

    if (dto.locationId) {
      const loc = await this.locationRepo.findOne({
        where: { id: dto.locationId, active: true },
      });
      if (!loc) throw new BadRequestException('Invalid or inactive location');
      target.locationId = loc.id;
    }
    if (dto.name !== undefined) target.name = dto.name.trim();
    if (dto.phone !== undefined) target.phone = dto.phone.trim();
    if (dto.active !== undefined) target.active = dto.active;

    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(target);

      if (dto.active === false) {
        await manager
          .createQueryBuilder()
          .update(Session)
          .set({ revokedAt: new Date() })
          .where('account_id = :id AND revoked_at IS NULL', { id: target.id })
          .execute();
      }

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'ACCOUNT_ADMIN_UPDATED',
          entityType: 'ACCOUNT',
          entityId: target.id,
          actorId: adminId,
          visibility: Visibility.STAFF_ONLY,
          safeMetadata: { active: saved.active },
        }),
      );

      return saved;
    });
  }

  async issueTemporaryReset(adminId: string, targetId: string) {
    const target = await this.accountRepo.findOne({ where: { id: targetId } });
    if (!target) throw new NotFoundException('Account not found');

    const temporaryCredential = crypto.randomBytes(12).toString('base64url');
    const resetTokenHash = await bcrypt.hash(temporaryCredential, 12);
    const resetExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour single-use

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        Account,
        { id: target.id },
        { resetTokenHash, resetExpiry },
      );
      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'RESET_CREDENTIAL_ISSUED',
          entityType: 'ACCOUNT',
          entityId: target.id,
          actorId: adminId,
          visibility: Visibility.STAFF_ONLY,
        }),
      );
    });

    // Return once to Admin to hand off securely; never stored in plaintext
    return {
      accountId: target.id,
      email: target.email,
      temporaryCredential,
      expiresAt: resetExpiry,
    };
  }
}
