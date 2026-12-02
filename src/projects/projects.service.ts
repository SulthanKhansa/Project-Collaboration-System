import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ProjectRole } from '../common/enums/project-role.enum.js';
import { Member } from '../members/entities/member.entity.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectMember } from './entities/project-member.entity.js';
import { Project } from './entities/project.entity.js';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectsRepository: Repository<Project>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateProjectDto): Promise<Project> {
    const { ownerId, ...projectData } = dto;
    const members = dto.members ?? [];

    this.ensureMemberIdsAreUnique(ownerId, members);

    return this.dataSource.transaction(async (manager) => {
      await this.ensureMembersExist(manager, [
        ...(ownerId ? [ownerId] : []),
        ...members.map((member) => member.memberId),
      ]);

      const project = await manager.save(
        manager.create(Project, projectData),
      );

      const projectMembers = [
        ...(ownerId
          ? [
              {
                projectId: project.id,
                memberId: ownerId,
                role: ProjectRole.OWNER,
              },
            ]
          : []),
        ...members.map((member) => ({
          projectId: project.id,
          memberId: member.memberId,
          role: member.role ?? ProjectRole.MEMBER,
        })),
      ];

      if (projectMembers.length > 0) {
        await manager.insert(ProjectMember, projectMembers);
      }

      return manager.findOneOrFail(Project, {
        where: { id: project.id },
        relations: { projectMembers: { member: true } },
      });
    });
  }

  findAll(): Promise<Project[]> {
    return this.projectsRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.projectsRepository.findOneBy({ id });

    if (!project) {
      throw new NotFoundException(`Project with id ${id} was not found`);
    }

    return project;
  }

  async update(id: string, dto: UpdateProjectDto): Promise<Project> {
    const project = await this.findOne(id);
    this.projectsRepository.merge(project, dto);
    return this.projectsRepository.save(project);
  }

  async remove(id: string): Promise<void> {
    const result = await this.projectsRepository.delete(id);

    if (!result.affected) {
      throw new NotFoundException(`Project with id ${id} was not found`);
    }
  }

  async ensureExists(id: string): Promise<Project> {
    return this.findOne(id);
  }

  private ensureMemberIdsAreUnique(
    ownerId: string | undefined,
    members: NonNullable<CreateProjectDto['members']>,
  ): void {
    const memberIds = members.map((member) => member.memberId);

    if (new Set(memberIds).size !== memberIds.length) {
      throw new BadRequestException(
        'members must not contain duplicate memberId values',
      );
    }

    if (ownerId !== undefined && memberIds.includes(ownerId)) {
      throw new BadRequestException(
        'ownerId must not also be listed in members',
      );
    }
  }

  private async ensureMembersExist(
    manager: EntityManager,
    memberIds: string[],
  ): Promise<void> {
    if (memberIds.length === 0) {
      return;
    }

    const uniqueMemberIds = [...new Set(memberIds)];
    const existingMembers = await manager.find(Member, {
      where: { id: In(uniqueMemberIds) },
      select: { id: true },
    });
    const existingMemberIds = new Set(
      existingMembers.map((member) => member.id),
    );
    const missingMemberIds = uniqueMemberIds.filter(
      (memberId) => !existingMemberIds.has(memberId),
    );

    if (missingMemberIds.length > 0) {
      throw new NotFoundException(
        `Members with ids ${missingMemberIds.join(', ')} were not found`,
      );
    }
  }
}
