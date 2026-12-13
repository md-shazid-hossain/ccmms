import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserRole } from '../../common/enums/ccmms.enums';
import { Location } from './reference.entity';

@Entity('accounts')
export class Account {
  @PrimaryGeneratedColumn('uuid', { name: 'account_id' })
  id: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.USER })
  role: UserRole;

  @Column({ length: 100 })
  name: string;

  @Column({ unique: true, length: 254 })
  email: string;

  @Column({ name: 'password_hash', select: false })
  passwordHash: string;

  @Column({ default: true })
  active: boolean;

  @Column({ name: 'location_id', nullable: true })
  locationId?: string;

  @ManyToOne(() => Location, { nullable: true })
  @JoinColumn({ name: 'location_id' })
  location?: Location;

  @Column({ length: 30, nullable: true })
  phone?: string;

  @Column({ name: 'reset_token_hash', nullable: true, select: false })
  resetTokenHash?: string;

  @Column({
    name: 'reset_expiry',
    type: 'timestamptz',
    nullable: true,
    select: false,
  })
  resetExpiry?: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
