import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators/current-user.decorator';
import {
  ComplaintStatus,
  JobState,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import {
  Clarification,
  Complaint,
} from '../database/entities/complaint.entity';
import {
  Category,
  Location,
  Priority,
} from '../database/entities/reference.entity';
import {
  Assignment,
  Attachment,
  WorkNote,
} from '../database/entities/work.entity';
import { LocalStorageService } from '../attachments/local-storage.service';
import {
  ComplaintQueryDto,
  CreateComplaintDto,
  RejectComplaintDto,
  RequestClarificationDto,
  RespondClarificationDto,
  ReviewComplaintDto,
} from './dto/complaints.dto';

@Injectable()
export class ComplaintsService {
  constructor(
    private dataSource: DataSource,
    private storage: LocalStorageService,
    @InjectRepository(Complaint) private complaintRepo: Repository<Complaint>,
    @InjectRepository(Clarification)
    private clarificationRepo: Repository<Clarification>,
    @InjectRepository(Category) private categoryRepo: Repository<Category>,
    @InjectRepository(Location) private locationRepo: Repository<Location>,
    @InjectRepository(Priority) private priorityRepo: Repository<Priority>,
    @InjectRepository(Assignment)
    private assignmentRepo: Repository<Assignment>,
    @InjectRepository(Attachment)
    private attachmentRepo: Repository<Attachment>,
    @InjectRepository(WorkNote) private workNoteRepo: Repository<WorkNote>,
    @InjectRepository(AuditEvent) private auditRepo: Repository<AuditEvent>,
  ) {}

  private async generateReference(): Promise<string> {
    const year = new Date().getFullYear();
    await this.dataSource.query(
      `CREATE SEQUENCE IF NOT EXISTS complaint_ref_seq START 1`,
    );
    const [{ nextval }] = await this.dataSource.query(
      `SELECT nextval('complaint_ref_seq')`,
    );
    return `CMP-${year}-${String(nextval).padStart(6, '0')}`;
  }

  async create(
    userId: string,
    dto: CreateComplaintDto,
    files: Express.Multer.File[] = [],
  ) {
    const existing = await this.complaintRepo.findOne({
      where: { userId, submissionToken: dto.submissionToken },
      relations: {
        category: true,
        location: true,
      },
    });
    if (existing) return existing;

    this.storage.validateFiles(files);

    const [category, location] = await Promise.all([
      this.categoryRepo.findOne({
        where: { id: dto.categoryId, active: true },
      }),
      this.locationRepo.findOne({
        where: { id: dto.locationId, active: true },
      }),
    ]);
    if (!category)
      throw new BadRequestException('Selected category is invalid or inactive');
    if (!location)
      throw new BadRequestException('Selected location is invalid or inactive');

    const reference = await this.generateReference();

    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.save(
        manager.create(Complaint, {
          reference,
          userId,
          categoryId: category.id,
          locationId: location.id,
          title: dto.title.trim(),
          originalDescription: dto.originalDescription.trim(),
          status: ComplaintStatus.SUBMITTED,
          submissionToken: dto.submissionToken,
          closureCycle: 0,
        }),
      );

      for (const file of files) {
        const storageKey = await this.storage.saveFile(complaint.id, file);
        await manager.save(
          manager.create(Attachment, {
            complaintId: complaint.id,
            uploadedById: userId,
            fileName: file.originalname,
            mediaType: file.mimetype,
            byteSize: file.size,
            storageKey,
            visibility: Visibility.RESIDENT_VISIBLE,
          }),
        );
      }

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'COMPLAINT_SUBMITTED',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: userId,
          complaintId: complaint.id,
          newStatus: ComplaintStatus.SUBMITTED,
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: { reference },
        }),
      );

      return complaint;
    });
  }

  async list(user: AuthUser, query: ComplaintQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.complaintRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.category', 'category')
      .leftJoinAndSelect('c.location', 'location')
      .leftJoinAndSelect('c.priority', 'priority')
      .leftJoinAndSelect('c.user', 'owner');

    if (user.role === UserRole.USER) {
      qb.andWhere('c.userId = :userId', { userId: user.id });
    } else if (user.role === UserRole.TECHNICIAN) {
      qb.innerJoin(
        Assignment,
        'a',
        'a.complaint_id = c.complaint_id AND a.technician_id = :techId AND a.job_state IN (:...states)',
        { techId: user.id, states: [JobState.PENDING, JobState.ACTIVE] },
      );
    }

    if (query.status)
      qb.andWhere('c.status = :status', { status: query.status });
    if (query.categoryId)
      qb.andWhere('c.categoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    if (query.priorityId)
      qb.andWhere('c.priorityId = :priorityId', {
        priorityId: query.priorityId,
      });
    if (query.from) qb.andWhere('c.createdAt >= :from', { from: query.from });
    if (query.to) qb.andWhere('c.createdAt <= :to', { to: query.to });

    if (query.q && user.role === UserRole.ADMIN) {
      qb.andWhere(
        '(c.reference ILIKE :q OR c.title ILIKE :q OR location.name ILIKE :q)',
        {
          q: `%${query.q.trim()}%`,
        },
      );
    }

    if (query.technicianId && user.role === UserRole.ADMIN) {
      qb.innerJoin(
        Assignment,
        'af',
        'af.complaint_id = c.complaint_id AND af.technician_id = :filterTechId AND af.job_state IN (:...fStates)',
        {
          filterTechId: query.technicianId,
          fStates: [JobState.PENDING, JobState.ACTIVE],
        },
      );
    }

    if (query.overdue === 'true') {
      qb.andWhere('c.dueAt IS NOT NULL AND c.dueAt < NOW()').andWhere(
        'c.status NOT IN (:...terminal)',
        { terminal: [ComplaintStatus.CLOSED, ComplaintStatus.REJECTED] },
      );
    }

    qb.orderBy('c.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getDetail(user: AuthUser, complaintId: string) {
    const complaint = await this.complaintRepo.findOne({
      where: { id: complaintId },
      relations: {
        category: true,
        location: true,
        priority: true,
        user: true,
      },
    });
    if (!complaint) throw new NotFoundException('Complaint not found');

    if (user.role === UserRole.USER && complaint.userId !== user.id) {
      throw new ForbiddenException('Access denied');
    }

    if (user.role === UserRole.TECHNICIAN) {
      const hasJob = await this.assignmentRepo.exists({
        where: {
          complaintId,
          technicianId: user.id,
          jobState: In([JobState.PENDING, JobState.ACTIVE]),
        },
      });
      if (!hasJob) throw new ForbiddenException('Access denied');
    }

    const isResident = user.role === UserRole.USER;

    const [clarifications, attachments, assignments, timeline] =
      await Promise.all([
        this.clarificationRepo.find({
          where: { complaintId },
          order: { requestedAt: 'ASC' },
        }),
        this.attachmentRepo.find({
          where: isResident
            ? { complaintId, visibility: Visibility.RESIDENT_VISIBLE }
            : { complaintId },
          order: { createdAt: 'ASC' },
        }),
        this.assignmentRepo.find({
          where: { complaintId },
          relations: { technician: true, assignedBy: true },
          order: { assignedAt: 'DESC' },
        }),
        this.auditRepo.find({
          where: isResident
            ? { complaintId, visibility: Visibility.RESIDENT_VISIBLE }
            : { complaintId },
          order: { occurredAt: 'ASC' },
        }),
      ]);

    const assignmentIds = assignments.map((a) => a.id);
    const workNotes = assignmentIds.length
      ? await this.workNoteRepo.find({
          where: isResident
            ? {
                assignmentId: In(assignmentIds),
                visibility: Visibility.RESIDENT_VISIBLE,
              }
            : { assignmentId: In(assignmentIds) },
          relations: { author: true },
          order: { createdAt: 'ASC' },
        })
      : [];

    const isOverdue =
      Boolean(complaint.dueAt) &&
      complaint.dueAt! < new Date() &&
      ![ComplaintStatus.CLOSED, ComplaintStatus.REJECTED].includes(
        complaint.status,
      );

    return {
      complaint: { ...complaint, isOverdue },
      clarifications,
      attachments,
      assignments: isResident ? [] : assignments,
      workNotes,
      timeline,
    };
  }

  async reviewAndClassify(
    adminId: string,
    complaintId: string,
    dto: ReviewComplaintDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version) {
        throw new ConflictException(
          'Complaint was updated by another user; please refresh',
        );
      }
      if (
        ![ComplaintStatus.SUBMITTED, ComplaintStatus.UNDER_REVIEW].includes(
          complaint.status,
        )
      ) {
        throw new BadRequestException(
          `Cannot review complaint in ${complaint.status} status`,
        );
      }

      const oldStatus = complaint.status;

      if (dto.categoryId) {
        const cat = await manager.findOne(Category, {
          where: { id: dto.categoryId, active: true },
        });
        if (!cat) throw new BadRequestException('Invalid or inactive category');
        complaint.categoryId = cat.id;
      }

      if (dto.priorityId) {
        const prio = await manager.findOne(Priority, {
          where: { id: dto.priorityId, active: true },
        });
        if (!prio)
          throw new BadRequestException('Invalid or inactive priority');
        complaint.priorityId = prio.id;

        if (!dto.dueAt) {
          complaint.dueAt = new Date(
            Date.now() + prio.targetHours * 60 * 60 * 1000,
          );
        }
      }

      if (dto.dueAt) {
        const parsed = new Date(dto.dueAt);
        if (parsed < new Date()) {
          throw new BadRequestException(
            'Target resolution date cannot be before review time',
          );
        }
        complaint.dueAt = parsed;
      }

      complaint.status = ComplaintStatus.UNDER_REVIEW;
      const saved = await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'COMPLAINT_REVIEWED',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus,
          newStatus: ComplaintStatus.UNDER_REVIEW,
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: { priorityId: saved.priorityId, dueAt: saved.dueAt },
        }),
      );

      return saved;
    });
  }

  async requestClarification(
    adminId: string,
    complaintId: string,
    dto: RequestClarificationDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version) {
        throw new ConflictException('Stale version; please refresh');
      }
      if (complaint.status !== ComplaintStatus.UNDER_REVIEW) {
        throw new BadRequestException(
          'Clarification can only be requested while Under Review',
        );
      }

      complaint.status = ComplaintStatus.NEEDS_INFORMATION;
      await manager.save(complaint);

      const clarification = await manager.save(
        manager.create(Clarification, {
          complaintId: complaint.id,
          requestedById: adminId,
          requestText: dto.requestText.trim(),
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'CLARIFICATION_REQUESTED',
          entityType: 'CLARIFICATION',
          entityId: clarification.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus: ComplaintStatus.UNDER_REVIEW,
          newStatus: ComplaintStatus.NEEDS_INFORMATION,
          reason: dto.requestText.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return clarification;
    });
  }

  async respondClarification(
    userId: string,
    complaintId: string,
    dto: RespondClarificationDto,
    files: Express.Multer.File[] = [],
  ) {
    this.storage.validateFiles(files);

    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.userId !== userId)
        throw new ForbiddenException('Access denied');
      if (complaint.status !== ComplaintStatus.NEEDS_INFORMATION) {
        throw new BadRequestException(
          'Complaint is not awaiting clarification',
        );
      }

      const openClarification = await manager.findOne(Clarification, {
        where: { complaintId, respondedAt: IsNull() },
        order: { requestedAt: 'DESC' },
      });
      if (!openClarification)
        throw new BadRequestException('No open clarification request found');

      openClarification.responseText = dto.responseText.trim();
      openClarification.respondedAt = new Date();
      await manager.save(openClarification);

      for (const file of files) {
        const storageKey = await this.storage.saveFile(complaint.id, file);
        await manager.save(
          manager.create(Attachment, {
            complaintId: complaint.id,
            uploadedById: userId,
            clarificationId: openClarification.id,
            fileName: file.originalname,
            mediaType: file.mimetype,
            byteSize: file.size,
            storageKey,
            visibility: Visibility.RESIDENT_VISIBLE,
          }),
        );
      }

      complaint.status = ComplaintStatus.UNDER_REVIEW;
      await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'CLARIFICATION_PROVIDED',
          entityType: 'CLARIFICATION',
          entityId: openClarification.id,
          actorId: userId,
          complaintId: complaint.id,
          oldStatus: ComplaintStatus.NEEDS_INFORMATION,
          newStatus: ComplaintStatus.UNDER_REVIEW,
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return openClarification;
    });
  }

  async reject(adminId: string, complaintId: string, dto: RejectComplaintDto) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version) {
        throw new ConflictException('Stale version; please refresh');
      }
      if (complaint.status !== ComplaintStatus.UNDER_REVIEW) {
        throw new BadRequestException(
          'Only complaints Under Review can be rejected',
        );
      }

      const activeJob = await manager.count(Assignment, {
        where: {
          complaintId,
          jobState: In([JobState.PENDING, JobState.ACTIVE]),
        },
      });
      if (activeJob > 0) {
        throw new ConflictException(
          'Cannot reject a complaint with an active assignment',
        );
      }

      complaint.status = ComplaintStatus.REJECTED;
      complaint.rejectionReason = dto.reason.trim();
      const saved = await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'COMPLAINT_REJECTED',
          entityType: 'COMPLAINT',
          entityId: complaint.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus: ComplaintStatus.UNDER_REVIEW,
          newStatus: ComplaintStatus.REJECTED,
          reason: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return saved;
    });
  }
}
