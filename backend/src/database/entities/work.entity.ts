import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { JobState, NoteType, Visibility } from '../../common/enums/ccmms.enums';
import { Account } from './account.entity';
import { Clarification, Complaint } from './complaint.entity';

@Entity('assignments')
@Index('uq_one_active_assignment_per_complaint', ['complaintId'], {
  unique: true,
  where: `"job_state" IN ('PENDING', 'ACTIVE')`,
})
export class Assignment {
  @PrimaryGeneratedColumn('uuid', { name: 'assignment_id' })
  id: string;

  @Column({ name: 'complaint_id' })
  complaintId: string;

  @ManyToOne(() => Complaint)
  @JoinColumn({ name: 'complaint_id' })
  complaint: Complaint;

  @Column({ name: 'technician_id' })
  technicianId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'technician_id' })
  technician: Account;

  @Column({ name: 'assigned_by' })
  assignedById: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'assigned_by' })
  assignedBy: Account;

  @Column({ type: 'text' })
  instructions: string;

  @CreateDateColumn({ name: 'assigned_at', type: 'timestamptz' })
  assignedAt: Date;

  @Column({
    name: 'job_state',
    type: 'enum',
    enum: JobState,
    default: JobState.PENDING,
  })
  jobState: JobState;

  @Column({ name: 'accepted_at', type: 'timestamptz', nullable: true })
  acceptedAt?: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt?: Date;

  @Column({ name: 'end_reason', type: 'text', nullable: true })
  endReason?: string;
}

@Entity('work_notes')
export class WorkNote {
  @PrimaryGeneratedColumn('uuid', { name: 'note_id' })
  id: string;

  @Column({ name: 'assignment_id' })
  assignmentId: string;

  @ManyToOne(() => Assignment)
  @JoinColumn({ name: 'assignment_id' })
  assignment: Assignment;

  @Column({ name: 'author_id' })
  authorId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'author_id' })
  author: Account;

  @Column({ name: 'note_type', type: 'enum', enum: NoteType })
  noteType: NoteType;

  @Column({ name: 'note_text', type: 'text' })
  noteText: string;

  @Column({
    type: 'enum',
    enum: Visibility,
    default: Visibility.RESIDENT_VISIBLE,
  })
  visibility: Visibility;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn('uuid', { name: 'attachment_id' })
  id: string;

  @Column({ name: 'complaint_id' })
  complaintId: string;

  @ManyToOne(() => Complaint)
  @JoinColumn({ name: 'complaint_id' })
  complaint: Complaint;

  @Column({ name: 'uploaded_by' })
  uploadedById: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'uploaded_by' })
  uploadedBy: Account;

  @Column({ name: 'file_name', length: 255 })
  fileName: string;

  @Column({ name: 'media_type', length: 100 })
  mediaType: string;

  @Column({ name: 'byte_size', type: 'int' })
  byteSize: number;

  @Column({ name: 'storage_key', length: 500 })
  storageKey: string;

  @Column({ name: 'assignment_id', nullable: true })
  assignmentId?: string;

  @ManyToOne(() => Assignment, { nullable: true })
  @JoinColumn({ name: 'assignment_id' })
  assignment?: Assignment;

  @Column({ name: 'clarification_id', nullable: true })
  clarificationId?: string;

  @ManyToOne(() => Clarification, { nullable: true })
  @JoinColumn({ name: 'clarification_id' })
  clarification?: Clarification;

  @Column({
    type: 'enum',
    enum: Visibility,
    default: Visibility.RESIDENT_VISIBLE,
  })
  visibility: Visibility;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
