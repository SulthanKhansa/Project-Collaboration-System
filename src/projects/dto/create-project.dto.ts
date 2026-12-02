import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { ProjectStatus } from '../../common/enums/project-status.enum.js';
import { AddProjectMemberDto } from './add-project-member.dto.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateProjectDto {
  @IsString()
  @Length(1, 150)
  name: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, {
    message: 'startDate must use the YYYY-MM-DD format',
  })
  startDate?: string | null;

  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, {
    message: 'endDate must use the YYYY-MM-DD format',
  })
  endDate?: string | null;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddProjectMemberDto)
  members?: AddProjectMemberDto[];
}
