// category.entity.ts
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('categories')
export class Category {
  @PrimaryGeneratedColumn('uuid', { name: 'category_id' })
  id: string;

  @Column({ unique: true, length: 100 })
  name: string;

  @Column({ default: true })
  active: boolean;

  @Column({ type: 'text', nullable: true })
  description?: string;
}

// location.entity.ts
@Entity('locations')
export class Location {
  @PrimaryGeneratedColumn('uuid', { name: 'location_id' })
  id: string;

  @Column({ unique: true, length: 100 })
  name: string;

  @Column({ default: true })
  active: boolean;

  @Column({ type: 'text', nullable: true })
  description?: string;
}

// priority.entity.ts
@Entity('priorities')
export class Priority {
  @PrimaryGeneratedColumn('uuid', { name: 'priority_id' })
  id: string;

  @Column({ unique: true, length: 50 })
  name: string;

  @Column({ name: 'target_hours', type: 'int' })
  targetHours: number;

  @Column({ default: true })
  active: boolean;

  @Column({ name: 'display_order', type: 'int', default: 0 })
  displayOrder: number;
}
