import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListUsersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Página inválida.' })
  @Min(1, { message: 'Página inválida.' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limite inválido.' })
  @Min(1, { message: 'Limite inválido.' })
  @Max(100, { message: 'O limite máximo é 100.' })
  limit?: number;

  @IsOptional()
  @IsString({ message: 'Busca inválida.' })
  @MaxLength(120, { message: 'Busca muito longa.' })
  search?: string;
}
