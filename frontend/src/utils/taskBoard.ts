import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { globalTasksApi, type TaskBoard, type TaskColumn, type TaskStatus } from '../api/globalTasks';

export const taskStages: TaskStatus[] = ['Назначено', 'В работе', 'Выполнено'];
export const taskState = (status: string) => status === 'Выполнено' ? 'done' : status === 'В работе' ? 'active' : 'waiting';
export const defaultTaskColumnColors: Record<TaskStatus, string> = {
  'Назначено': '#64748b',
  'В работе': '#2563eb',
  'Выполнено': '#15803d',
};
export type { TaskColumn } from '../api/globalTasks';

const defaultBoard: TaskBoard = {
  revision: 0,
  columns: taskStages.map(status => ({ id: status, title: status, status })),
  placements: {},
};

function readLegacyBoard(key: string) {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return null;
    const board = JSON.parse(stored) as TaskBoard;
    if (!Array.isArray(board.columns) || !board.placements || typeof board.placements !== 'object') return null;
    return board;
  } catch {
    return null;
  }
}

async function loadBoard(scope: string, userId: string) {
  const board = await globalTasksApi.getBoard(scope);
  if (board.revision) return board;
  const key = `azia:task-board:${userId}:${scope}`;
  const local = readLegacyBoard(key);
  if (!local) return board;

  try {
    return await globalTasksApi.saveBoard(scope, {
      revision: 0,
      columns: local.columns,
      placements: Object.entries(local.placements).map(([taskId, columnId]) => ({ taskId, columnId })),
    });
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 409) return globalTasksApi.getBoard(scope);
    if (isAxiosError(error) && error.response?.status === 400) return board;
    throw error;
  }
}

export function useTaskBoard(userId: string | undefined, scope: string, enabled: boolean) {
  const queryKey = ['task-board', userId, scope];
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: () => loadBoard(scope, userId!),
    enabled: enabled && !!userId,
    refetchInterval: 15_000,
    staleTime: 0,
  });
  const refresh = () => client.invalidateQueries({ queryKey });

  return {
    ...(query.data ?? defaultBoard),
    isPending: query.isPending,
    isError: query.isError,
    refresh,
    async saveColumns(columns: TaskColumn[], revision: number) {
      try {
        const saved = await globalTasksApi.saveBoard(scope, { columns, revision });
        await client.cancelQueries({ queryKey });
        client.setQueryData(queryKey, saved);
      } finally {
        void refresh();
      }
    },
  };
}
