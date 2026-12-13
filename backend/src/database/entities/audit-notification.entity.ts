import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ComplaintStatus, Visibility } from '../../common/enums/ccmms.enums';
import { Account } from './account.entity';
import { Complaint } from './complaint.entity';

@Entity('audit_events')
@Index('uq_audit_breach_key', ['breachKey'], {
  unique: true,
  where: `"breach_key" IS NOT NULL`,
})
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid', { name: 'event_id' })
  id: string;

  @Column({ name: 'event_type', length: 64 })
  eventType: string;

  @Column({ name: 'entity_type', length: 64 })
  entityType: string;

  @Column({ name: 'entity_id', length: 64 })
  entityId: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId?: string | null;

  @ManyToOne(() => Account, { nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor?: Account | null;

  @Column({ name: 'complaint_id', type: 'uuid', nullable: true })
  complaintId?: string | null;

  @ManyToOne(() => Complaint, { nullable: true })
  @JoinColumn({ name: 'complaint_id' })
  complaint?: Complaint | null;

  @Column({
    name: 'old_status',
    type: 'enum',
    enum: ComplaintStatus,
    nullable: true,
  })
  oldStatus?: ComplaintStatus | null;

  @Column({
    name: 'new_status',
    type: 'enum',
    enum: ComplaintStatus,
    nullable: true,
  })
  newStatus?: ComplaintStatus | null;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ type: 'enum', enum: Visibility, default: Visibility.STAFF_ONLY })
  visibility: Visibility;

  @Column({ name: 'safe_metadata', type: 'jsonb', nullable: true })
  safeMetadata?: Record<string, unknown> | null;

  @Column({
    name: 'breach_key',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  breachKey?: string | null;

  @CreateDateColumn({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;
}

@Entity('notifications')
@Unique('uq_notification_recipient_event_type', [
  'recipientId',
  'eventId',
  'noticeType',
])
export class Notification {
  @PrimaryGeneratedColumn('uuid', { name: 'notice_id' })
  id: string;

  @Column({ name: 'recipient_id', type: 'uuid' })
  recipientId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'recipient_id' })
  recipient: Account;

  @Column({ name: 'event_id', type: 'uuid' })
  eventId: string;

  @ManyToOne(() => AuditEvent)
  @JoinColumn({ name: 'event_id' })
  event: AuditEvent;

  @Column({ name: 'notice_type', length: 64 })
  noticeType: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ name: 'complaint_id', type: 'uuid', nullable: true })
  complaintId?: string | null;

  @ManyToOne(() => Complaint, { nullable: true })
  @JoinColumn({ name: 'complaint_id' })
  complaint?: Complaint | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt?: Date | null;
}
