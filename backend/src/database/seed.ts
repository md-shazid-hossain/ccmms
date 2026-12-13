import * as bcrypt from 'bcrypt';
import { AppDataSource } from './data-source';
import { Account } from './entities/account.entity';
import { AuditEvent, Notification } from './entities/audit-notification.entity';
import {
  Clarification,
  Complaint,
  Feedback,
  ReopenRequest,
} from './entities/complaint.entity';
import { Category, Location, Priority } from './entities/reference.entity';
import { Assignment, WorkNote } from './entities/work.entity';
import {
  ComplaintStatus,
  JobState,
  NoteType,
  ReopenDecision,
  UserRole,
  Visibility,
} from '../common/enums/ccmms.enums';

async function seedDemo() {
  await AppDataSource.initialize();

  const categoryRepo = AppDataSource.getRepository(Category);
  const locationRepo = AppDataSource.getRepository(Location);
  const priorityRepo = AppDataSource.getRepository(Priority);
  const accountRepo = AppDataSource.getRepository(Account);
  const complaintRepo = AppDataSource.getRepository(Complaint);
  const clarificationRepo = AppDataSource.getRepository(Clarification);
  const assignmentRepo = AppDataSource.getRepository(Assignment);
  const workNoteRepo = AppDataSource.getRepository(WorkNote);
  const feedbackRepo = AppDataSource.getRepository(Feedback);
  const reopenRepo = AppDataSource.getRepository(ReopenRequest);
  const auditRepo = AppDataSource.getRepository(AuditEvent);
  const notificationRepo = AppDataSource.getRepository(Notification);

  // 1. Reference Settings (D7)
  const categories = Object.fromEntries(
    await Promise.all(
      [
        'Electrical',
        'Plumbing',
        'Sanitation',
        'Roads',
        'Security',
        'Other',
      ].map(async (name) => {
        await categoryRepo.upsert({ name, active: true }, ['name']);
        const row = await categoryRepo.findOneByOrFail({ name });
        return [name, row];
      }),
    ),
  );

  const locations = Object.fromEntries(
    await Promise.all(
      ['Block A', 'Block B', 'Block C', 'Community Park', 'Main Gate'].map(
        async (name) => {
          await locationRepo.upsert({ name, active: true }, ['name']);
          const row = await locationRepo.findOneByOrFail({ name });
          return [name, row];
        },
      ),
    ),
  );

  const priorities = Object.fromEntries(
    await Promise.all(
      [
        { name: 'Urgent', targetHours: 24, displayOrder: 1 },
        { name: 'High', targetHours: 48, displayOrder: 2 },
        { name: 'Normal', targetHours: 120, displayOrder: 3 },
        { name: 'Low', targetHours: 240, displayOrder: 4 },
      ].map(async (p) => {
        await priorityRepo.upsert({ ...p, active: true }, ['name']);
        const row = await priorityRepo.findOneByOrFail({ name: p.name });
        return [p.name, row];
      }),
    ),
  );

  // 2. Accounts (D1)
  async function ensureAccount(data: {
    email: string;
    name: string;
    role: UserRole;
    password: string;
    locationId?: string;
    phone?: string;
  }) {
    const existing = await accountRepo.findOne({
      where: { email: data.email },
    });
    if (existing) return existing;
    const passwordHash = await bcrypt.hash(data.password, 12);
    return accountRepo.save(
      accountRepo.create({
        email: data.email,
        name: data.name,
        role: data.role,
        passwordHash,
        locationId: data.locationId,
        phone: data.phone,
        active: true,
      }),
    );
  }

  const admin = await ensureAccount({
    email: process.env.SEED_ADMIN_EMAIL || 'admin@community.local',
    name: 'Community Admin',
    role: UserRole.ADMIN,
    password: process.env.SEED_ADMIN_PASSWORD || 'ChangeMeAdmin123!',
    phone: '+8801700000001',
  });

  const tech1 = await ensureAccount({
    email: 'tech1@community.local',
    name: 'Rafiq Ahmed',
    role: UserRole.TECHNICIAN,
    password: 'TechPass12345!',
    phone: '+8801700000011',
  });

  const tech2 = await ensureAccount({
    email: 'tech2@community.local',
    name: 'Nadia Islam',
    role: UserRole.TECHNICIAN,
    password: 'TechPass12345!',
    phone: '+8801700000012',
  });

  const resident1 = await ensureAccount({
    email: 'resident1@community.local',
    name: 'Tariq Hasan',
    role: UserRole.USER,
    password: 'UserPass12345!',
    locationId: locations['Block B'].id,
    phone: '+8801700000021',
  });

  const resident2 = await ensureAccount({
    email: 'resident2@community.local',
    name: 'Farhana Rahman',
    role: UserRole.USER,
    password: 'UserPass12345!',
    locationId: locations['Block A'].id,
    phone: '+8801700000022',
  });

  // Helper to create complaints idempotently
  const now = Date.now();
  const hours = (h: number) => new Date(now + h * 60 * 60 * 1000);

  async function ensureComplaint(
    input: Partial<Complaint> & { reference: string; submissionToken: string },
  ) {
    const existing = await complaintRepo.findOne({
      where: { reference: input.reference },
    });
    if (existing) return { complaint: existing, created: false };
    const saved = await complaintRepo.save(complaintRepo.create(input));
    return { complaint: saved, created: true };
  }

  // Advance sequence so new UI complaints don't collide with seeded references
  await AppDataSource.query(
    `CREATE SEQUENCE IF NOT EXISTS complaint_ref_seq START 1`,
  );
  await AppDataSource.query(
    `SELECT setval('complaint_ref_seq', GREATEST(100, (SELECT last_value FROM complaint_ref_seq)))`,
  );

  // Case 1: SUBMITTED (ready for Admin review)
  const c1 = await ensureComplaint({
    reference: 'CMP-2026-000001',
    submissionToken: 'seed-token-001',
    userId: resident1.id,
    categoryId: categories['Electrical'].id,
    locationId: locations['Block B'].id,
    title: 'Streetlight not working near Block B entrance',
    originalDescription:
      'The main pole light outside Block B gate has been completely dark for two evenings.',
    status: ComplaintStatus.SUBMITTED,
    closureCycle: 0,
  });
  if (c1.created) {
    const ev = await auditRepo.save(
      auditRepo.create({
        eventType: 'COMPLAINT_SUBMITTED',
        entityType: 'COMPLAINT',
        entityId: c1.complaint.id,
        actorId: resident1.id,
        complaintId: c1.complaint.id,
        newStatus: ComplaintStatus.SUBMITTED,
        visibility: Visibility.RESIDENT_VISIBLE,
      }),
    );
    await notificationRepo.save(
      notificationRepo.create({
        recipientId: admin.id,
        eventId: ev.id,
        noticeType: 'COMPLAINT_SUBMITTED',
        message: 'New complaint CMP-2026-000001 submitted.',
        complaintId: c1.complaint.id,
      }),
    );
  }

  // Case 2: NEEDS_INFORMATION (ready for Resident clarification)
  const c2 = await ensureComplaint({
    reference: 'CMP-2026-000002',
    submissionToken: 'seed-token-002',
    userId: resident2.id,
    categoryId: categories['Plumbing'].id,
    locationId: locations['Block A'].id,
    priorityId: priorities['Normal'].id,
    dueAt: hours(96),
    title: 'Water leakage in Block A basement corridor',
    originalDescription:
      'There is standing water near the staircase in the basement every morning.',
    status: ComplaintStatus.NEEDS_INFORMATION,
    closureCycle: 0,
  });
  if (c2.created) {
    await clarificationRepo.save(
      clarificationRepo.create({
        complaintId: c2.complaint.id,
        requestedById: admin.id,
        requestText:
          'Could you confirm whether the leak is near the north or south staircase?',
      }),
    );
    const ev = await auditRepo.save(
      auditRepo.create({
        eventType: 'CLARIFICATION_REQUESTED',
        entityType: 'COMPLAINT',
        entityId: c2.complaint.id,
        actorId: admin.id,
        complaintId: c2.complaint.id,
        oldStatus: ComplaintStatus.UNDER_REVIEW,
        newStatus: ComplaintStatus.NEEDS_INFORMATION,
        reason:
          'Could you confirm whether the leak is near the north or south staircase?',
        visibility: Visibility.RESIDENT_VISIBLE,
      }),
    );
    await notificationRepo.save(
      notificationRepo.create({
        recipientId: resident2.id,
        eventId: ev.id,
        noticeType: 'CLARIFICATION_REQUESTED',
        message: 'More information requested on CMP-2026-000002.',
        complaintId: c2.complaint.id,
      }),
    );
  }

  // Case 3: ASSIGNED (pending Technician accept/decline)
  const c3 = await ensureComplaint({
    reference: 'CMP-2026-000003',
    submissionToken: 'seed-token-003',
    userId: resident1.id,
    categoryId: categories['Electrical'].id,
    locationId: locations['Block B'].id,
    priorityId: priorities['High'].id,
    dueAt: hours(36),
    title: 'Generator room breaker tripping repeatedly',
    originalDescription:
      'Backup power switches off within 5 minutes during load shedding.',
    status: ComplaintStatus.ASSIGNED,
    closureCycle: 0,
  });
  if (c3.created) {
    const job = await assignmentRepo.save(
      assignmentRepo.create({
        complaintId: c3.complaint.id,
        technicianId: tech1.id,
        assignedById: admin.id,
        instructions:
          'Inspect transfer switch and breaker load in Block B generator room.',
        jobState: JobState.PENDING,
      }),
    );
    const ev = await auditRepo.save(
      auditRepo.create({
        eventType: 'JOB_ASSIGNED',
        entityType: 'ASSIGNMENT',
        entityId: job.id,
        actorId: admin.id,
        complaintId: c3.complaint.id,
        oldStatus: ComplaintStatus.UNDER_REVIEW,
        newStatus: ComplaintStatus.ASSIGNED,
        visibility: Visibility.RESIDENT_VISIBLE,
      }),
    );
    await notificationRepo.save(
      notificationRepo.create({
        recipientId: tech1.id,
        eventId: ev.id,
        noticeType: 'JOB_ASSIGNED',
        message: 'New job assigned: CMP-2026-000003.',
        complaintId: c3.complaint.id,
      }),
    );
  }

  // Case 4: IN_PROGRESS + OVERDUE (tests overdue monitor & staff-only notes)
  const c4 = await ensureComplaint({
    reference: 'CMP-2026-000004',
    submissionToken: 'seed-token-004',
    userId: resident2.id,
    categoryId: categories['Plumbing'].id,
    locationId: locations['Block A'].id,
    priorityId: priorities['Urgent'].id,
    dueAt: hours(-6), // 6 hours overdue!
    title: 'Main overhead water supply valve leaking heavily',
    originalDescription:
      'Water is spraying from the riser valve on the 3rd floor landing.',
    status: ComplaintStatus.IN_PROGRESS,
    closureCycle: 0,
  });
  if (c4.created) {
    const job = await assignmentRepo.save(
      assignmentRepo.create({
        complaintId: c4.complaint.id,
        technicianId: tech1.id,
        assignedById: admin.id,
        instructions:
          'Shut off riser isolation valve and replace damaged gasket immediately.',
        jobState: JobState.ACTIVE,
        acceptedAt: hours(-12),
      }),
    );
    await workNoteRepo.save([
      workNoteRepo.create({
        assignmentId: job.id,
        authorId: tech1.id,
        noteType: NoteType.PROGRESS,
        noteText:
          'Isolated the 3rd floor line and removed the worn valve assembly.',
        visibility: Visibility.RESIDENT_VISIBLE,
      }),
      workNoteRepo.create({
        assignmentId: job.id,
        authorId: tech1.id,
        noteType: NoteType.PROGRESS,
        noteText:
          'Internal note: brass flange threads look corroded; may need full replacement next quarter.',
        visibility: Visibility.STAFF_ONLY,
      }),
    ]);
  }

  // Case 5: RESOLVED (ready for Admin to Close or Return for Rework)
  const c5 = await ensureComplaint({
    reference: 'CMP-2026-000005',
    submissionToken: 'seed-token-005',
    userId: resident1.id,
    categoryId: categories['Roads'].id,
    locationId: locations['Community Park'].id,
    priorityId: priorities['Normal'].id,
    dueAt: hours(48),
    title: 'Loose paving tiles on park jogging track',
    originalDescription:
      'Several concrete tiles near the west bench are cracked and uneven.',
    status: ComplaintStatus.RESOLVED,
    closureCycle: 0,
  });
  if (c5.created) {
    const job = await assignmentRepo.save(
      assignmentRepo.create({
        complaintId: c5.complaint.id,
        technicianId: tech2.id,
        assignedById: admin.id,
        instructions:
          'Re-level sand bed and replace cracked tiles along the west bench section.',
        jobState: JobState.COMPLETED,
        acceptedAt: hours(-20),
        endedAt: hours(-2),
      }),
    );
    await workNoteRepo.save(
      workNoteRepo.create({
        assignmentId: job.id,
        authorId: tech2.id,
        noteType: NoteType.COMPLETION,
        noteText:
          'Replaced 6 cracked paving tiles, leveled the base, and cleared debris.',
        visibility: Visibility.RESIDENT_VISIBLE,
      }),
    );
  }

  // Case 6: CLOSED + Feedback + Pending 7-day Reopen Request
  const c6 = await ensureComplaint({
    reference: 'CMP-2026-000006',
    submissionToken: 'seed-token-006',
    userId: resident2.id,
    categoryId: categories['Security'].id,
    locationId: locations['Main Gate'].id,
    priorityId: priorities['High'].id,
    dueAt: hours(-24),
    closedAt: hours(-48),
    closureNote: 'Verified audio clarity after intercom speaker replacement.',
    title: 'Main gate visitor intercom speaker not working',
    originalDescription:
      'Visitors cannot hear security staff through the main gate intercom panel.',
    status: ComplaintStatus.CLOSED,
    closureCycle: 1,
  });
  if (c6.created) {
    await feedbackRepo.save(
      feedbackRepo.create({
        complaintId: c6.complaint.id,
        userId: resident2.id,
        closureCycle: 1,
        rating: 4,
        comment: 'Quick repair, though volume is still slightly low at night.',
      }),
    );
    await reopenRepo.save(
      reopenRepo.create({
        complaintId: c6.complaint.id,
        userId: resident2.id,
        closureCycle: 1,
        reason:
          'Intercom speaker stopped working again after last night’s rain.',
        decision: ReopenDecision.PENDING,
      }),
    );
  }

  // Case 7: REJECTED
  await ensureComplaint({
    reference: 'CMP-2026-000007',
    submissionToken: 'seed-token-007',
    userId: resident1.id,
    categoryId: categories['Other'].id,
    locationId: locations['Block C'].id,
    title: 'Repaint apartment interior bedroom wall',
    originalDescription:
      'Requesting community maintenance to repaint my personal bedroom.',
    status: ComplaintStatus.REJECTED,
    rejectionReason:
      'Out of scope: interior private apartment painting is the resident’s responsibility.',
    closureCycle: 0,
  });

  console.log('Demo seed completed successfully.');
  await AppDataSource.destroy();
}

seedDemo().catch((err) => {
  console.error(err);
  process.exit(1);
});
