import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  IsNull,
  LessThan,
  MoreThan,
  Not,
  In,
  Repository,
} from 'typeorm';
import {
  ComplaintStatus,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import {
  AuditEvent,
  Notification,
} from '../database/entities/audit-notification.entity';
import { Complaint } from '../database/entities/complaint.entity';

const NOTIFIABLE_EVENTS = [
  'COMPLAINT_SUBMITTED',
  'CLARIFICATION_REQUESTED',
  'CLARIFICATION_PROVIDED',
  'COMPLAINT_REJECTED',
  'JOB_ASSIGNED',
  'JOB_REASSIGNED',
  'JOB_UNASSIGNED',
  'JOB_ACCEPTED',
  'JOB_DECLINED',
  'JOB_ON_HOLD',
  'JOB_RESUMED',
  'JOB_COMPLETED',
  'COMPLAINT_CLOSED',
  'WORK_RETURNED_FOR_REWORK',
  'REOPEN_REQUESTED',
  'REOPEN_APPROVED',
  'REOPEN_DENIED',
  'OVERDUE_BREACH',
];

@Injectable()
export class NotificationsService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(Notification)
    private notificationRepo: Repository<Notification>,
    @InjectRepository(AuditEvent) private auditRepo: Repository<AuditEvent>,
    @InjectRepository(Complaint) private complaintRepo: Repository<Complaint>,
    @InjectRepository(Account) private accountRepo: Repository<Account>,
  ) {}

  // P6.2: Scan nonterminal complaints past due_at (holds do not stop the clock)
  @Cron(CronExpression.EVERY_5_MINUTES)
  async scanOverdueCases() {
    const overdueList = await this.complaintRepo.find({
      where: {
        dueAt: LessThan(new Date()),
        status: Not(In([ComplaintStatus.CLOSED, ComplaintStatus.REJECTED])),
      },
    });

    let created = 0;
    for (const complaint of overdueList) {
      if (!complaint.dueAt) continue;
      const breachKey = `overdue:${complaint.id}:${complaint.dueAt.toISOString()}`;

      // Unique partial index on breach_key ensures at most one breach per target (AT-07)
      const res = await this.dataSource
        .createQueryBuilder()
        .insert()
        .into(AuditEvent)
        .values({
          eventType: 'OVERDUE_BREACH',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: null,
          complaintId: complaint.id,
          visibility: Visibility.STAFF_ONLY,
          breachKey,
          safeMetadata: {
            reference: complaint.reference,
            dueAt: complaint.dueAt.toISOString(),
          },
        })
        .orIgnore()
        .execute();

      if (res.identifiers.some((id) => id && id.id)) created += 1;
    }

    await this.dispatchPendingEventNotices();
    return { scanned: overdueList.length, newBreaches: created };
  }

  // P6.1: Durable outbox processor converting D5 events into deduplicated D6 notices
  @Cron(CronExpression.EVERY_10_SECONDS)
  async dispatchPendingEventNotices() {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const events = await this.auditRepo.find({
      where: {
        eventType: In(NOTIFIABLE_EVENTS),
        occurredAt: MoreThan(since),
      },
      order: { occurredAt: 'ASC' },
      take: 200,
    });

    if (events.length === 0) return;

    const activeAdmins = await this.accountRepo.find({
      where: { role: UserRole.ADMIN, active: true },
      select: {
        id: true,
      },
    });
    const adminIds = activeAdmins.map((a) => a.id);

    for (const ev of events) {
      if (!ev.complaintId) continue;
      const complaint = await this.complaintRepo.findOne({
        where: { id: ev.complaintId },
        select: {
          id: true,
          reference: true,
          userId: true,
        },
      });
      if (!complaint) continue;

      const meta = (ev.safeMetadata || {}) as Record<string, any>;
      const targets: Array<{ recipientId: string; message: string }> = [];

      switch (ev.eventType) {
        case 'COMPLAINT_SUBMITTED':
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `New complaint ${complaint.reference} submitted.`,
            }),
          );
          break;
        case 'CLARIFICATION_REQUESTED':
          targets.push({
            recipientId: complaint.userId,
            message: `More information requested on ${complaint.reference}.`,
          });
          break;
        case 'CLARIFICATION_PROVIDED':
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `Resident replied with clarification on ${complaint.reference}.`,
            }),
          );
          break;
        case 'COMPLAINT_REJECTED':
          targets.push({
            recipientId: complaint.userId,
            message: `Complaint ${complaint.reference} was rejected.`,
          });
          break;
        case 'JOB_ASSIGNED':
          targets.push({
            recipientId: complaint.userId,
            message: `A technician was assigned to ${complaint.reference}.`,
          });
          if (meta.technicianId) {
            targets.push({
              recipientId: meta.technicianId,
              message: `New job assigned: ${complaint.reference}.`,
            });
          }
          break;
        case 'JOB_REASSIGNED':
          targets.push({
            recipientId: complaint.userId,
            message: `Complaint ${complaint.reference} was reassigned.`,
          });
          if (meta.technicianId) {
            targets.push({
              recipientId: meta.technicianId,
              message: `Job assigned to you: ${complaint.reference}.`,
            });
          }
          if (
            meta.previousTechnicianId &&
            meta.previousTechnicianId !== meta.technicianId
          ) {
            targets.push({
              recipientId: meta.previousTechnicianId,
              message: `Job ${complaint.reference} was reassigned to another technician.`,
            });
          }
          break;
        case 'JOB_UNASSIGNED':
          if (meta.previousTechnicianId) {
            targets.push({
              recipientId: meta.previousTechnicianId,
              message: `Job ${complaint.reference} was unassigned.`,
            });
          }
          break;
        case 'JOB_ACCEPTED':
          targets.push({
            recipientId: complaint.userId,
            message: `Work is now in progress on ${complaint.reference}.`,
          });
          break;
        case 'JOB_DECLINED':
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `Technician declined job ${complaint.reference}.`,
            }),
          );
          break;
        case 'JOB_ON_HOLD':
          targets.push({
            recipientId: complaint.userId,
            message: `Work on ${complaint.reference} is temporarily on hold.`,
          });
          break;
        case 'JOB_RESUMED':
          targets.push({
            recipientId: complaint.userId,
            message: `Work resumed on ${complaint.reference}.`,
          });
          break;
        case 'JOB_COMPLETED':
          targets.push({
            recipientId: complaint.userId,
            message: `Work completed on ${complaint.reference}; pending verification.`,
          });
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `Job ${complaint.reference} marked Resolved and ready for review.`,
            }),
          );
          break;
        case 'COMPLAINT_CLOSED':
          targets.push({
            recipientId: complaint.userId,
            message: `Complaint ${complaint.reference} has been closed.`,
          });
          break;
        case 'WORK_RETURNED_FOR_REWORK':
          targets.push({
            recipientId: complaint.userId,
            message: `Complaint ${complaint.reference} was returned for rework.`,
          });
          if (meta.technicianId) {
            targets.push({
              recipientId: meta.technicianId,
              message: `Rework assigned for ${complaint.reference}.`,
            });
          }
          break;
        case 'REOPEN_REQUESTED':
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `Resident requested reopening of ${complaint.reference}.`,
            }),
          );
          break;
        case 'REOPEN_APPROVED':
          targets.push({
            recipientId: complaint.userId,
            message: `Reopening request approved for ${complaint.reference}.`,
          });
          break;
        case 'REOPEN_DENIED':
          targets.push({
            recipientId: complaint.userId,
            message: `Reopening request denied for ${complaint.reference}.`,
          });
          break;
        case 'OVERDUE_BREACH':
          adminIds.forEach((id) =>
            targets.push({
              recipientId: id,
              message: `Overdue alert: ${complaint.reference} passed its resolution target.`,
            }),
          );
          break;
      }

      for (const t of targets) {
        await this.dataSource
          .createQueryBuilder()
          .insert()
          .into(Notification)
          .values({
            recipientId: t.recipientId,
            eventId: ev.id,
            noticeType: ev.eventType,
            message: t.message,
            complaintId: complaint.id,
          })
          .orIgnore() // Unique (recipient_id, event_id, notice_type) prevents duplicates
          .execute();
      }
    }
  }

  async listInbox(userId: string, unreadOnly = false) {
    return this.notificationRepo.find({
      where: unreadOnly
        ? { recipientId: userId, readAt: IsNull() }
        : { recipientId: userId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async unreadCount(userId: string) {
    const count = await this.notificationRepo.count({
      where: { recipientId: userId, readAt: IsNull() },
    });
    return { unreadCount: count };
  }

  async markRead(userId: string, noticeId: string) {
    const notice = await this.notificationRepo.findOne({
      where: { id: noticeId, recipientId: userId },
    });
    if (!notice) throw new NotFoundException('Notification not found');
    if (!notice.readAt) {
      notice.readAt = new Date();
      await this.notificationRepo.save(notice);
    }
    return notice;
  }

  async markAllRead(userId: string) {
    await this.notificationRepo.update(
      { recipientId: userId, readAt: IsNull() },
      { readAt: new Date() },
    );
    return { message: 'All notifications marked read' };
  }
}
