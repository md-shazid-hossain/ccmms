import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole, Visibility } from '../common/enums/ccmms.enums';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuditEvent } from '../database/entities/audit-notification.entity';
import {
  Category,
  Location,
  Priority,
} from '../database/entities/reference.entity';
import {
  CreatePriorityDto,
  CreateSimpleSettingDto,
  UpdatePriorityDto,
  UpdateSimpleSettingDto,
} from './dto/settings.dto';

@Controller('settings')
export class SettingsController {
  constructor(
    @InjectRepository(Category) private categoryRepo: Repository<Category>,
    @InjectRepository(Location) private locationRepo: Repository<Location>,
    @InjectRepository(Priority) private priorityRepo: Repository<Priority>,
    @InjectRepository(AuditEvent) private auditRepo: Repository<AuditEvent>,
  ) {}

  @Get('public')
  async getPublicReferenceData() {
    const [categories, locations, priorities] = await Promise.all([
      this.categoryRepo.find({
        where: { active: true },
        order: { name: 'ASC' },
      }),
      this.locationRepo.find({
        where: { active: true },
        order: { name: 'ASC' },
      }),
      this.priorityRepo.find({
        where: { active: true },
        order: { displayOrder: 'ASC' },
      }),
    ]);
    return { categories, locations, priorities };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get('admin')
  async getAllForAdmin() {
    const [categories, locations, priorities] = await Promise.all([
      this.categoryRepo.find({ order: { name: 'ASC' } }),
      this.locationRepo.find({ order: { name: 'ASC' } }),
      this.priorityRepo.find({ order: { displayOrder: 'ASC' } }),
    ]);
    return { categories, locations, priorities };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post('categories')
  async createCategory(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateSimpleSettingDto,
  ) {
    const saved = await this.categoryRepo.save(
      this.categoryRepo.create({
        name: dto.name.trim(),
        description: dto.description?.trim(),
        active: true,
      }),
    );
    await this.logConfig(user.id, 'CATEGORY', saved.id, 'SETTING_CREATED', {
      after: saved,
    });
    return saved;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch('categories/:id')
  async updateCategory(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSimpleSettingDto,
  ) {
    const item = await this.categoryRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Category not found');
    const before = { ...item };
    Object.assign(item, dto);
    const saved = await this.categoryRepo.save(item);
    await this.logConfig(user.id, 'CATEGORY', saved.id, 'SETTING_UPDATED', {
      before,
      after: saved,
    });
    return saved;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post('locations')
  async createLocation(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateSimpleSettingDto,
  ) {
    const saved = await this.locationRepo.save(
      this.locationRepo.create({
        name: dto.name.trim(),
        description: dto.description?.trim(),
        active: true,
      }),
    );
    await this.logConfig(user.id, 'LOCATION', saved.id, 'SETTING_CREATED', {
      after: saved,
    });
    return saved;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch('locations/:id')
  async updateLocation(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSimpleSettingDto,
  ) {
    const item = await this.locationRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Location not found');
    const before = { ...item };
    Object.assign(item, dto);
    const saved = await this.locationRepo.save(item);
    await this.logConfig(user.id, 'LOCATION', saved.id, 'SETTING_UPDATED', {
      before,
      after: saved,
    });
    return saved;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post('priorities')
  async createPriority(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePriorityDto,
  ) {
    const saved = await this.priorityRepo.save(
      this.priorityRepo.create({
        name: dto.name.trim(),
        targetHours: dto.targetHours,
        displayOrder: dto.displayOrder ?? 0,
        active: true,
      }),
    );
    await this.logConfig(user.id, 'PRIORITY', saved.id, 'SETTING_CREATED', {
      after: saved,
    });
    return saved;
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch('priorities/:id')
  async updatePriority(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePriorityDto,
  ) {
    const item = await this.priorityRepo.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Priority not found');
    const before = { ...item };
    Object.assign(item, dto);
    const saved = await this.priorityRepo.save(item);
    // Existing complaint due dates remain unchanged (FR-27)
    await this.logConfig(user.id, 'PRIORITY', saved.id, 'SETTING_UPDATED', {
      before,
      after: saved,
    });
    return saved;
  }

  private logConfig(
    actorId: string,
    entityType: string,
    entityId: string,
    eventType: string,
    safeMetadata: Record<string, unknown>,
  ) {
    return this.auditRepo.save(
      this.auditRepo.create({
        eventType,
        entityType,
        entityId,
        actorId,
        visibility: Visibility.STAFF_ONLY,
        safeMetadata,
      }),
    );
  }
}
