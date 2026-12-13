import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import {
  ComplaintStatus,
  ReopenDecision,
} from '../../common/enums/ccmms.enums';
import { Account } from './account.entity';
import { Category, Priority } from './reference.entity';
import { Location } from './reference.entity';

@Entity('complaints')
@Unique('uq_complaint_user_submission_token', ['userId', 'submissionToken'])
export class Complaint {
  @PrimaryGeneratedColumn('uuid', { name: 'complaint_id' })
  id: string;

  @Column({ unique: true, length: 32 })
  reference: string; // e.g. CMP-2026-000123

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'user_id' })
  user: Account;

  @Column({ name: 'category_id' })
  categoryId: string;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({ name: 'location_id' })
  locationId: string;

  @ManyToOne(() => Location)
  @JoinColumn({ name: 'location_id' })
  location: Location;

  @Column({ name: 'priority_id', nullable: true })
  priorityId?: string;

  @ManyToOne(() => Priority, { nullable: true })
  @JoinColumn({ name: 'priority_id' })
  priority?: Priority;

  @Column({ length: 120 })
  title: string;

  @Column({ name: 'original_description', type: 'text' })
  originalDescription: string;

  @Index()
  @Column({
    type: 'enum',
    enum: ComplaintStatus,
    default: ComplaintStatus.SUBMITTED,
  })
  status: ComplaintStatus;

  @VersionColumn()
  version: number;

  @Column({ name: 'closure_cycle', type: 'int', default: 0 })
  closureCycle: number;

  @Column({ name: 'submission_token', length: 128 })
  submissionToken: string;

  @Column({ name: 'due_at', type: 'timestamptz', nullable: true })
  dueAt?: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date | null;

  @Column({ name: 'closure_note', type: 'text', nullable: true })
  closureNote?: string | null;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('clarifications')
export class Clarification {
  @PrimaryGeneratedColumn('uuid', { name: 'clarification_id' })
  id: string;

  @Column({ name: 'complaint_id' })
  complaintId: string;

  @ManyToOne(() => Complaint)
  @JoinColumn({ name: 'complaint_id' })
  complaint: Complaint;

  @Column({ name: 'requested_by' })
  requestedById: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'requested_by' })
  requestedBy: Account;

  @Column({ name: 'request_text', type: 'text' })
  requestText: string;

  @CreateDateColumn({ name: 'requested_at', type: 'timestamptz' })
  requestedAt: Date;

  @Column({ name: 'response_text', type: 'text', nullable: true })
  responseText?: string;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt?: Date;
}

@Entity('feedback')
@Unique('uq_feedback_complaint_cycle', ['complaintId', 'closureCycle'])
export class Feedback {
  @PrimaryGeneratedColumn('uuid', { name: 'feedback_id' })
  id: string;

  @Column({ name: 'complaint_id' })
  complaintId: string;

  @ManyToOne(() => Complaint)
  @JoinColumn({ name: 'complaint_id' })
  complaint: Complaint;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'user_id' })
  user: Account;

  @Column({ name: 'closure_cycle', type: 'int' })
  closureCycle: number;

  @Column({ type: 'int' })
  rating: number; // 1-5

  @Column({ type: 'text', nullable: true })
  comment?: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('reopen_requests')
@Index('uq_one_pending_reopen_per_cycle', ['complaintId', 'closureCycle'], {
  unique: true,
  where: `"decision" = 'PENDING'`,
})
export class ReopenRequest {
  @PrimaryGeneratedColumn('uuid', { name: 'request_id' })
  id: string;

  @Column({ name: 'complaint_id' })
  complaintId: string;

  @ManyToOne(() => Complaint)
  @JoinColumn({ name: 'complaint_id' })
  complaint: Complaint;

  @Column({ name: 'user_id' })
  userId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'user_id' })
  user: Account;

  @Column({ name: 'closure_cycle', type: 'int' })
  closureCycle: number;

  @Column({ type: 'text' })
  reason: string;

  @CreateDateColumn({ name: 'requested_at', type: 'timestamptz' })
  requestedAt: Date;

  @Column({
    type: 'enum',
    enum: ReopenDecision,
    default: ReopenDecision.PENDING,
  })
  decision: ReopenDecision;

  @Column({ name: 'decided_by', nullable: true })
  decidedById?: string;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'decided_by' })
  decidedBy?: Account;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt?: Date;

  @Column({ name: 'decision_reason', type: 'text', nullable: true })
  decisionReason?: string;
}
