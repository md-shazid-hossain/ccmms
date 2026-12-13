import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  ComplaintStatus,
  JobState,
  ReopenDecision,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import {
  Complaint,
  Feedback,
  ReopenRequest,
} from '../database/entities/complaint.entity';
import { Assignment } from '../database/entities/work.entity';
import {
  CloseComplaintDto,
  CreateReopenRequestDto,
  DecideReopenRequestDto,
  ReworkComplaintDto,
  SubmitFeedbackDto,
} from './dto/closure.dto';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class ClosureService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(ReopenRequest)
    private reopenRepo: Repository<ReopenRequest>,
  ) {}

  async closeComplaint(
    adminId: string,
    complaintId: string,
    dto: CloseComplaintDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version)
        throw new ConflictException('Stale version; please refresh');
      if (complaint.status !== ComplaintStatus.RESOLVED) {
        throw new BadRequestException('Only Resolved complaints can be closed');
      }

      complaint.status = ComplaintStatus.CLOSED;
      complaint.closedAt = new Date();
      complaint.closureNote = dto.closureNote.trim();
      complaint.closureCycle += 1;
      const saved = await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'COMPLAINT_CLOSED',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus: ComplaintStatus.RESOLVED,
          newStatus: ComplaintStatus.CLOSED,
          reason: dto.closureNote.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: { closureCycle: saved.closureCycle },
        }),
      );

      return saved;
    });
  }

  async returnForRework(
    adminId: string,
    complaintId: string,
    dto: ReworkComplaintDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version)
        throw new ConflictException('Stale version; please refresh');
      if (complaint.status !== ComplaintStatus.RESOLVED) {
        throw new BadRequestException(
          'Only Resolved complaints can be returned for rework',
        );
      }

      let nextStatus = ComplaintStatus.UNDER_REVIEW;

      if (dto.technicianId) {
        const tech = await manager.findOne(Account, {
          where: {
            id: dto.technicianId,
            role: UserRole.TECHNICIAN,
            active: true,
          },
        });
        if (!tech)
          throw new BadRequestException(
            'Selected technician is invalid or inactive',
          );

        await manager.save(
          manager.create(Assignment, {
            complaintId: complaint.id,
            technicianId: tech.id,
            assignedById: adminId,
            instructions:
              dto.instructions?.trim() ||
              `Rework required: ${dto.reason.trim()}`,
            jobState: JobState.PENDING,
          }),
        );
        nextStatus = ComplaintStatus.ASSIGNED;
      }

      complaint.status = nextStatus;
      const saved = await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'WORK_RETURNED_FOR_REWORK',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus: ComplaintStatus.RESOLVED,
          newStatus: nextStatus,
          reason: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: { technicianId: dto.technicianId ?? null },
        }),
      );

      return saved;
    });
  }

  async submitFeedback(
    userId: string,
    complaintId: string,
    dto: SubmitFeedbackDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.userId !== userId)
        throw new ForbiddenException('Access denied');
      if (complaint.status !== ComplaintStatus.CLOSED) {
        throw new BadRequestException(
          'Feedback can only be submitted for Closed complaints',
        );
      }

      const existing = await manager.findOne(Feedback, {
        where: { complaintId, closureCycle: complaint.closureCycle },
      });
      if (existing) {
        throw new ConflictException(
          'Feedback has already been submitted for this closure cycle',
        );
      }

      const feedback = await manager.save(
        manager.create(Feedback, {
          complaintId: complaint.id,
          userId,
          closureCycle: complaint.closureCycle,
          rating: dto.rating,
          comment: dto.comment?.trim(),
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'FEEDBACK_SUBMITTED',
          entityType: 'FEEDBACK',
          entityId: feedback.id,
          actorId: userId,
          complaintId: complaint.id,
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: {
            rating: dto.rating,
            closureCycle: complaint.closureCycle,
          },
        }),
      );

      return feedback;
    });
  }

  async requestReopen(
    userId: string,
    complaintId: string,
    dto: CreateReopenRequestDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.userId !== userId)
        throw new ForbiddenException('Access denied');
      if (complaint.status !== ComplaintStatus.CLOSED || !complaint.closedAt) {
        throw new BadRequestException(
          'Only Closed complaints can be requested for reopening',
        );
      }

      // FR-22: Must be within 7 calendar days of closure
      if (Date.now() - complaint.closedAt.getTime() > SEVEN_DAYS_MS) {
        throw new BadRequestException(
          'Reopening requests must be submitted within 7 days of closure',
        );
      }

      const pending = await manager.findOne(ReopenRequest, {
        where: {
          complaintId,
          closureCycle: complaint.closureCycle,
          decision: ReopenDecision.PENDING,
        },
      });
      if (pending) {
        throw new ConflictException(
          'A reopening request is already pending for this complaint',
        );
      }

      const req = await manager.save(
        manager.create(ReopenRequest, {
          complaintId: complaint.id,
          userId,
          closureCycle: complaint.closureCycle,
          reason: dto.reason.trim(),
          decision: ReopenDecision.PENDING,
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'REOPEN_REQUESTED',
          entityType: 'REOPEN_REQUEST',
          entityId: req.id,
          actorId: userId,
          complaintId: complaint.id,
          reason: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return req;
    });
  }

  async listPendingReopenRequests() {
    return this.reopenRepo.find({
      where: { decision: ReopenDecision.PENDING },
      relations: {
        complaint: true,
        user: true,
      },
      order: { requestedAt: 'ASC' },
    });
  }

  async decideReopen(
    adminId: string,
    requestId: string,
    dto: DecideReopenRequestDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const req = await manager.findOne(ReopenRequest, {
        where: { id: requestId },
        relations: {
          complaint: true,
        },
      });
      if (!req) throw new NotFoundException('Reopen request not found');
      if (req.decision !== ReopenDecision.PENDING) {
        throw new ConflictException(
          'This reopen request has already been decided',
        );
      }

      req.decision = dto.decision;
      req.decidedById = adminId;
      req.decidedAt = new Date();
      req.decisionReason = dto.decisionReason.trim();
      await manager.save(req);

      let newStatus: ComplaintStatus | null = null;
      if (dto.decision === ReopenDecision.APPROVED) {
        req.complaint.status = ComplaintStatus.UNDER_REVIEW;
        req.complaint.dueAt = null; // SRS P5.4: clear prior due date for new review
        req.complaint.closedAt = null;
        await manager.save(req.complaint);
        newStatus = ComplaintStatus.UNDER_REVIEW;
      }

      await manager.save(
        manager.create(AuditEvent, {
          eventType:
            dto.decision === ReopenDecision.APPROVED
              ? 'REOPEN_APPROVED'
              : 'REOPEN_DENIED',
          entityType: 'REOPEN_REQUEST',
          entityId: req.id,
          actorId: adminId,
          complaintId: req.complaintId,
          oldStatus: ComplaintStatus.CLOSED,
          newStatus,
          reason: dto.decisionReason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return req;
    });
  }
}
