import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  ComplaintStatus,
  JobState,
  NoteType,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import { Complaint } from '../database/entities/complaint.entity';
import {
  Assignment,
  Attachment,
  WorkNote,
} from '../database/entities/work.entity';
import { LocalStorageService } from '../attachments/local-storage.service';
import {
  AddWorkNoteDto,
  AssignJobDto,
  CompleteJobDto,
  DeclineJobDto,
  HoldJobDto,
  ResumeJobDto,
  UnassignJobDto,
} from './dto/assignments.dto';

@Injectable()
export class AssignmentsService {
  constructor(
    private dataSource: DataSource,
    private storage: LocalStorageService,
    @InjectRepository(Assignment)
    private assignmentRepo: Repository<Assignment>,
  ) {}

  async assignOrReassign(
    adminId: string,
    complaintId: string,
    dto: AssignJobDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version) {
        throw new ConflictException(
          'Stale version; please refresh and confirm again',
        );
      }

      const allowedStatuses = [
        ComplaintStatus.UNDER_REVIEW,
        ComplaintStatus.ASSIGNED,
        ComplaintStatus.IN_PROGRESS,
        ComplaintStatus.ON_HOLD,
      ];
      if (!allowedStatuses.includes(complaint.status)) {
        throw new BadRequestException(
          `Cannot assign complaint in ${complaint.status} status`,
        );
      }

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

      const existingJob = await manager.findOne(Assignment, {
        where: {
          complaintId,
          jobState: In([JobState.PENDING, JobState.ACTIVE]),
        },
      });

      const isReassign = Boolean(existingJob);
      if (isReassign && !dto.reason?.trim()) {
        throw new BadRequestException(
          'A reason is required when reassigning an open job',
        );
      }

      if (existingJob) {
        existingJob.jobState = JobState.ENDED;
        existingJob.endedAt = new Date();
        existingJob.endReason = dto.reason!.trim();
        await manager.save(existingJob);
      }

      const newJob = await manager.save(
        manager.create(Assignment, {
          complaintId: complaint.id,
          technicianId: tech.id,
          assignedById: adminId,
          instructions: dto.instructions.trim(),
          jobState: JobState.PENDING,
        }),
      );

      const oldStatus = complaint.status;
      complaint.status = ComplaintStatus.ASSIGNED;
      await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: isReassign ? 'JOB_REASSIGNED' : 'JOB_ASSIGNED',
          entityType: 'ASSIGNMENT',
          entityId: newJob.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus,
          newStatus: ComplaintStatus.ASSIGNED,
          reason: dto.reason?.trim() || null,
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: {
            technicianId: tech.id,
            previousTechnicianId: existingJob?.technicianId ?? null,
          },
        }),
      );

      return newJob;
    });
  }

  async unassign(adminId: string, complaintId: string, dto: UnassignJobDto) {
    return this.dataSource.transaction(async (manager) => {
      const complaint = await manager.findOne(Complaint, {
        where: { id: complaintId },
      });
      if (!complaint) throw new NotFoundException('Complaint not found');
      if (complaint.version !== dto.version) {
        throw new ConflictException('Stale version; please refresh');
      }

      const activeJob = await manager.findOne(Assignment, {
        where: {
          complaintId,
          jobState: In([JobState.PENDING, JobState.ACTIVE]),
        },
      });
      if (!activeJob)
        throw new BadRequestException(
          'No active assignment exists for this complaint',
        );

      activeJob.jobState = JobState.ENDED;
      activeJob.endedAt = new Date();
      activeJob.endReason = dto.reason.trim();
      await manager.save(activeJob);

      const oldStatus = complaint.status;
      complaint.status = ComplaintStatus.UNDER_REVIEW;
      await manager.save(complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_UNASSIGNED',
          entityType: 'ASSIGNMENT',
          entityId: activeJob.id,
          actorId: adminId,
          complaintId: complaint.id,
          oldStatus,
          newStatus: ComplaintStatus.UNDER_REVIEW,
          reason: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
          safeMetadata: { previousTechnicianId: activeJob.technicianId },
        }),
      );

      return { message: 'Job unassigned and returned to Under Review' };
    });
  }

  async listTechnicianJobs(technicianId: string) {
    return this.assignmentRepo.find({
      where: {
        technicianId,
        jobState: In([JobState.PENDING, JobState.ACTIVE]),
      },
      relations: {
        complaint: {
          category: true,
          location: true,
          priority: true,
        },
      },
      order: { assignedAt: 'DESC' },
    });
  }

  async acceptJob(technicianId: string, assignmentId: string) {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (job.jobState !== JobState.PENDING) {
        throw new BadRequestException(
          'Only pending assignments can be accepted',
        );
      }

      job.jobState = JobState.ACTIVE;
      job.acceptedAt = new Date();
      await manager.save(job);

      const oldStatus = job.complaint.status;
      job.complaint.status = ComplaintStatus.IN_PROGRESS;
      await manager.save(job.complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_ACCEPTED',
          entityType: 'ASSIGNMENT',
          entityId: job.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          oldStatus,
          newStatus: ComplaintStatus.IN_PROGRESS,
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return job;
    });
  }

  async declineJob(
    technicianId: string,
    assignmentId: string,
    dto: DeclineJobDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (job.jobState !== JobState.PENDING) {
        throw new BadRequestException(
          'Only pending assignments can be declined',
        );
      }

      job.jobState = JobState.DECLINED;
      job.endedAt = new Date();
      job.endReason = dto.reason.trim();
      await manager.save(job);

      const oldStatus = job.complaint.status;
      job.complaint.status = ComplaintStatus.UNDER_REVIEW;
      await manager.save(job.complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_DECLINED',
          entityType: 'ASSIGNMENT',
          entityId: job.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          oldStatus,
          newStatus: ComplaintStatus.UNDER_REVIEW,
          reason: dto.reason.trim(),
          visibility: Visibility.STAFF_ONLY,
        }),
      );

      return job;
    });
  }

  async addWorkNote(
    technicianId: string,
    assignmentId: string,
    dto: AddWorkNoteDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (job.jobState !== JobState.ACTIVE) {
        throw new BadRequestException(
          'Work notes can only be added to an active job',
        );
      }

      const visibility = dto.visibility ?? Visibility.RESIDENT_VISIBLE;
      const note = await manager.save(
        manager.create(WorkNote, {
          assignmentId: job.id,
          authorId: technicianId,
          noteType: NoteType.PROGRESS,
          noteText: dto.noteText.trim(),
          visibility,
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'WORK_NOTE_ADDED',
          entityType: 'WORK_NOTE',
          entityId: note.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          visibility,
        }),
      );

      return note;
    });
  }

  async holdJob(technicianId: string, assignmentId: string, dto: HoldJobDto) {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (
        job.jobState !== JobState.ACTIVE ||
        job.complaint.status !== ComplaintStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          'Only In Progress jobs can be placed On Hold',
        );
      }

      job.complaint.status = ComplaintStatus.ON_HOLD;
      await manager.save(job.complaint);

      const note = await manager.save(
        manager.create(WorkNote, {
          assignmentId: job.id,
          authorId: technicianId,
          noteType: NoteType.HOLD,
          noteText: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_ON_HOLD',
          entityType: 'ASSIGNMENT',
          entityId: job.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          oldStatus: ComplaintStatus.IN_PROGRESS,
          newStatus: ComplaintStatus.ON_HOLD,
          reason: dto.reason.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return note;
    });
  }

  async resumeJob(
    technicianId: string,
    assignmentId: string,
    dto: ResumeJobDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (
        job.jobState !== JobState.ACTIVE ||
        job.complaint.status !== ComplaintStatus.ON_HOLD
      ) {
        throw new BadRequestException('Only On Hold jobs can be resumed');
      }

      job.complaint.status = ComplaintStatus.IN_PROGRESS;
      await manager.save(job.complaint);

      await manager.save(
        manager.create(WorkNote, {
          assignmentId: job.id,
          authorId: technicianId,
          noteType: NoteType.RESUME,
          noteText: dto.noteText?.trim() || 'Work resumed',
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_RESUMED',
          entityType: 'ASSIGNMENT',
          entityId: job.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          oldStatus: ComplaintStatus.ON_HOLD,
          newStatus: ComplaintStatus.IN_PROGRESS,
          reason: dto.noteText?.trim() || null,
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return { status: ComplaintStatus.IN_PROGRESS };
    });
  }

  async submitCompletion(
    technicianId: string,
    assignmentId: string,
    dto: CompleteJobDto,
    files: Express.Multer.File[] = [],
  ) {
    this.storage.validateFiles(files);

    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(Assignment, {
        where: { id: assignmentId },
        relations: {
          complaint: true,
        },
      });
      if (!job) throw new NotFoundException('Assignment not found');
      if (job.technicianId !== technicianId)
        throw new ForbiddenException('Access denied');
      if (
        job.jobState !== JobState.ACTIVE ||
        job.complaint.status !== ComplaintStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          'Only active In Progress jobs can be submitted for completion',
        );
      }

      const completionNote = await manager.save(
        manager.create(WorkNote, {
          assignmentId: job.id,
          authorId: technicianId,
          noteType: NoteType.COMPLETION,
          noteText: dto.summary.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      for (const file of files) {
        const storageKey = await this.storage.saveFile(job.complaintId, file);
        await manager.save(
          manager.create(Attachment, {
            complaintId: job.complaintId,
            assignmentId: job.id,
            uploadedById: technicianId,
            fileName: file.originalname,
            mediaType: file.mimetype,
            byteSize: file.size,
            storageKey,
            visibility: Visibility.RESIDENT_VISIBLE,
          }),
        );
      }

      job.jobState = JobState.COMPLETED;
      job.endedAt = new Date();
      await manager.save(job);

      // FR-18: Moves to RESOLVED pending Admin review (technician cannot close)
      job.complaint.status = ComplaintStatus.RESOLVED;
      await manager.save(job.complaint);

      await manager.save(
        manager.create(AuditEvent, {
          eventType: 'JOB_COMPLETED',
          entityType: 'ASSIGNMENT',
          entityId: job.id,
          actorId: technicianId,
          complaintId: job.complaintId,
          oldStatus: ComplaintStatus.IN_PROGRESS,
          newStatus: ComplaintStatus.RESOLVED,
          reason: dto.summary.trim(),
          visibility: Visibility.RESIDENT_VISIBLE,
        }),
      );

      return { job, completionNote };
    });
  }
}
