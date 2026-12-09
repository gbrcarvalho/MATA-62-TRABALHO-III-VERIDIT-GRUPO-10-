import type { Page } from '../../domain/page.js';

export class PaginatedRecordsDto<T> {
  private constructor(
    readonly items: T[],
    readonly page: number,
    readonly pageSize: number,
    readonly total: number,
  ) {}

  static fromPage<T, R>(page: Page<T>, mapItem: (item: T) => R): PaginatedRecordsDto<R> {
    return new PaginatedRecordsDto(
      page.items.map(mapItem),
      page.page,
      page.pageSize,
      page.total,
    );
  }
}
