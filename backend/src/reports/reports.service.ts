import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ComplaintStatus,
  JobState,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';
import { Account } from '../database/entities/account.entity';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import { Complaint, Feedback } from '../database/entities/complaint.entity';
import { Assignment } from '../database/entities/work.entity';

export interface ReportFilter {
  from?: string;
  to?: string;
  categoryId?: string;
  priorityId?: string;
  status?: ComplaintStatus;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Complaint) private complaintRepo: Repository<Complaint>,
    @InjectRepository(Feedback) private feedbackRepo: Repository<Feedback>,
    @InjectRepository(Assignment)
    private assignmentRepo: Repository<Assignment>,
    @InjectRepository(Account) private accountRepo: Repository<Account>,
    @InjectRepository(AuditEvent) private auditRepo: Repository<AuditEvent>,
  ) {}

  private validateRange(from?: string, to?: string) {
    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(
        'Report start date must not exceed end date',
      );
    }
  }

  async getDashboard(filter: ReportFilter) {
    this.validateRange(filter.from, filter.to);

    const baseQb = this.complaintRepo
      .createQueryBuilder('c')
      .leftJoin('c.category', 'cat')
      .leftJoin('c.priority', 'prio');

    if (filter.from)
      baseQb.andWhere('c.createdAt >= :from', { from: filter.from });
    if (filter.to) baseQb.andWhere('c.createdAt <= :to', { to: filter.to });
    if (filter.categoryId)
      baseQb.andWhere('c.categoryId = :categoryId', {
        categoryId: filter.categoryId,
      });
    if (filter.priorityId)
      baseQb.andWhere('c.priorityId = :priorityId', {
        priorityId: filter.priorityId,
      });
    if (filter.status)
      baseQb.andWhere('c.status = :status', { status: filter.status });

    const [byStatus, byCategory, byPriority] = await Promise.all([
      baseQb
        .clone()
        .select('c.status', 'status')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('c.status')
        .getRawMany(),
      baseQb
        .clone()
        .select('cat.name', 'category')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('cat.name')
        .getRawMany(),
      baseQb
        .clone()
        .select("COALESCE(prio.name, 'Unassigned')", 'priority')
        .addSelect('COUNT(*)::int', 'count')
        .groupBy('prio.name')
        .getRawMany(),
    ]);

    const openCount = await baseQb
      .clone()
      .andWhere('c.status NOT IN (:...term)', {
        term: [ComplaintStatus.CLOSED, ComplaintStatus.REJECTED],
      })
      .getCount();

    const overdueCount = await baseQb
      .clone()
      .andWhere('c.dueAt IS NOT NULL AND c.dueAt < NOW()')
      .andWhere('c.status NOT IN (:...term)', {
        term: [ComplaintStatus.CLOSED, ComplaintStatus.REJECTED],
      })
      .getCount();

    const completedCount = await baseQb
      .clone()
      .andWhere('c.status = :closed', { closed: ComplaintStatus.CLOSED })
      .getCount();

    // Closure metrics filtered by closure date (SRS Section 10.3)
    const closureQb = this.complaintRepo
      .createQueryBuilder('c')
      .select(
        'AVG(EXTRACT(EPOCH FROM (c.closed_at - c.created_at)) / 3600.0)',
        'avgHours',
      )
      .where('c.status = :closed AND c.closed_at IS NOT NULL', {
        closed: ComplaintStatus.CLOSED,
      });
    if (filter.from)
      closureQb.andWhere('c.closed_at >= :from', { from: filter.from });
    if (filter.to) closureQb.andWhere('c.closed_at <= :to', { to: filter.to });
    const closureRaw = await closureQb.getRawOne();

    // Feedback metrics filtered by feedback date (SRS Section 10.3)
    const fbQb = this.feedbackRepo
      .createQueryBuilder('f')
      .select('AVG(f.rating)::float', 'avgRating')
      .addSelect('COUNT(*)::int', 'feedbackCount');
    if (filter.from)
      fbQb.andWhere('f.created_at >= :from', { from: filter.from });
    if (filter.to) fbQb.andWhere('f.created_at <= :to', { to: filter.to });
    const fbRaw = await fbQb.getRawOne();

    // Technician workload (pending & active jobs)
    const workload = await this.accountRepo
      .createQueryBuilder('t')
      .leftJoin(
        Assignment,
        'a',
        'a.technician_id = t.account_id AND a.job_state IN (:...states)',
        { states: [JobState.PENDING, JobState.ACTIVE] },
      )
      .select('t.account_id', 'technicianId')
      .addSelect('t.name', 'name')
      .addSelect(
        "COUNT(CASE WHEN a.job_state = 'PENDING' THEN 1 END)::int",
        'pendingJobs',
      )
      .addSelect(
        "COUNT(CASE WHEN a.job_state = 'ACTIVE' THEN 1 END)::int",
        'activeJobs',
      )
      .where('t.role = :role AND t.active = true', {
        role: UserRole.TECHNICIAN,
      })
      .groupBy('t.account_id')
      .addGroupBy('t.name')
      .orderBy('t.name', 'ASC')
      .getRawMany();

    return {
      totals: { openCount, overdueCount, completedCount },
      byStatus,
      byCategory,
      byPriority,
      averageClosureHours: closureRaw?.avgHours
        ? Number(Number(closureRaw.avgHours).toFixed(2))
        : null,
      feedback: {
        averageRating: fbRaw?.avgRating
          ? Number(Number(fbRaw.avgRating).toFixed(2))
          : null,
        count: fbRaw?.feedbackCount ?? 0,
      },
      technicianWorkload: workload,
    };
  }

  private escapeCsvCell(value: unknown): string {
    let str = value == null ? '' : String(value);
    // FR-26 / P7.2: Neutralize spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      str = `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  async exportCsv(adminId: string, filter: ReportFilter): Promise<string> {
    this.validateRange(filter.from, filter.to);

    const qb = this.complaintRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.category', 'category')
      .leftJoinAndSelect('c.location', 'location')
      .leftJoinAndSelect('c.priority', 'priority')
      .orderBy('c.createdAt', 'DESC');

    if (filter.from) qb.andWhere('c.createdAt >= :from', { from: filter.from });
    if (filter.to) qb.andWhere('c.createdAt <= :to', { to: filter.to });
    if (filter.categoryId)
      qb.andWhere('c.categoryId = :categoryId', {
        categoryId: filter.categoryId,
      });
    if (filter.priorityId)
      qb.andWhere('c.priorityId = :priorityId', {
        priorityId: filter.priorityId,
      });
    if (filter.status)
      qb.andWhere('c.status = :status', { status: filter.status });

    const rows = await qb.getMany();

    const headers = [
      'Reference',
      'Title',
      'Category',
      'Location',
      'Priority',
      'Status',
      'Created At',
      'Target Due At',
      'Closed At',
      'Closure Cycle',
    ];

    const lines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.reference,
          r.title,
          r.category?.name ?? '',
          r.location?.name ?? '',
          r.priority?.name ?? 'Unassigned',
          r.status,
          r.createdAt?.toISOString() ?? '',
          r.dueAt?.toISOString() ?? '',
          r.closedAt?.toISOString() ?? '',
          r.closureCycle,
        ]
          .map((v) => this.escapeCsvCell(v))
          .join(','),
      ),
    ];

    await this.auditRepo.save(
      this.auditRepo.create({
        eventType: 'REPORT_EXPORTED',
        entityType: 'REPORT',
        entityId: 'complaints_csv',
        actorId: adminId,
        visibility: Visibility.STAFF_ONLY,
        safeMetadata: { filter, rowCount: rows.length },
      }),
    );

    return lines.join('\r\n');
  }

  async listAuditHistory(params: {
    actorId?: string;
    eventType?: string;
    complaintId?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Number(params.page) || 1;
    const limit = Math.min(Number(params.limit) || 25, 100);

    const qb = this.auditRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.actor', 'actor')
      .orderBy('e.occurredAt', 'DESC');

    if (params.actorId)
      qb.andWhere('e.actorId = :actorId', { actorId: params.actorId });
    if (params.eventType)
      qb.andWhere('e.eventType = :eventType', { eventType: params.eventType });
    if (params.complaintId)
      qb.andWhere('e.complaintId = :complaintId', {
        complaintId: params.complaintId,
      });
    if (params.from)
      qb.andWhere('e.occurredAt >= :from', { from: params.from });
    if (params.to) qb.andWhere('e.occurredAt <= :to', { to: params.to });

    qb.skip((page - 1) * limit).take(limit);
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }
}
