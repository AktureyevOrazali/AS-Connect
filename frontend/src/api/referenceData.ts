import { queryClient } from '../queryClient.ts';
import { useAuthStore } from '../store/auth.ts';

/** Share in-flight requests and short-lived snapshots between pages and global directory. */
export function referenceData<T>(resource: string, queryFn: () => Promise<T>): Promise<T> {
  return queryClient.fetchQuery({
    queryKey: ['reference-data', useAuthStore.getState().user?.id, resource],
    queryFn, staleTime: 30_000, retry: false,
  });
}

export function invalidateReferenceData() {
  for (const prefix of ['reference-data', 'employee-directory', 'people-page', 'department-options', 'organization-options', 'employee-card']) {
    void queryClient.invalidateQueries({ queryKey: [prefix] });
  }
}
