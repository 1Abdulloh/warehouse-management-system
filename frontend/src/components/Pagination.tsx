interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({ page, totalPages, total, pageSize, onPageChange }: PaginationProps) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="pagination">
      <span className="pagination-info">
        {from}–{to} из {total}
      </span>
      <div className="pagination-btns">
        <button className="btn-outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          ← Назад
        </button>
        <span className="pagination-page">{page} / {totalPages}</span>
        <button className="btn-outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Вперёд →
        </button>
      </div>
    </div>
  );
}

export const PAGE_SIZE = 18;

export function paginate<T>(items: T[], page: number, pageSize = PAGE_SIZE): T[] {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}

export function totalPages(count: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(count / pageSize));
}
