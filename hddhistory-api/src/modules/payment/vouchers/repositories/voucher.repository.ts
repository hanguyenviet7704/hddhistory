import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, FindOptionsWhere, In, Like, Repository } from 'typeorm';

import { AbstractRepository } from '@base/database/mysql/abstract.repository';

import { GetListVoucherDto } from '../dto/get-voucher.dto';
import { Voucher } from '../entitys/voucher.entity';

@Injectable()
export class VoucherRepository extends AbstractRepository<Voucher> {
  constructor(@InjectRepository(Voucher) repository: Repository<Voucher>) {
    super(repository);
  }

  async findOption(dto: GetListVoucherDto) {
    const { page, take, search, orderBy, order, isActive } = dto;

    const where: FindOptionsWhere<Voucher>[] = [];
    const baseCondition: FindOptionsWhere<Voucher> = {};

    if (isActive !== undefined) baseCondition.isActive = isActive;

    if (search) {
      where.push(
        { ...baseCondition, code: Like(`%${search.toUpperCase()}%`) },
        { ...baseCondition, owner: Like(`%${search}%`) },
      );
    } else {
      where.push(baseCondition);
    }

    const sortField = orderBy ?? 'createdAt';
    const sortDirection =
      (order?.toUpperCase() as 'ASC' | 'DESC') ?? ('DESC' as const);

    return this.paginateQuery<Voucher>({
      where,
      page,
      take,
      orderOptions: { [sortField]: sortDirection },
    });
  }

  async findExistingCodes(codes: string[]): Promise<string[]> {
    if (!codes.length) return [];
    const rows = await this.repository.find({
      where: { code: In(codes) },
      select: ['code'],
    });
    return rows.map((row) => row.code);
  }

  async createMany(
    data: DeepPartial<Voucher>[],
    userId?: string,
  ): Promise<Voucher[]> {
    const withAudit = data.map((item) => ({
      ...item,
      createdBy: userId,
      updatedBy: userId,
    }));
    const entities = this.repository.create(withAudit);
    return this.repository.save(entities);
  }
}
