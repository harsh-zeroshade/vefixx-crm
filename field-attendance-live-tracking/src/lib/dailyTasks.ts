import { apiDelete, apiGet, apiPost, apiPut } from './apiClient';
import type { DailyTask, DailyTaskStatus } from '../types';

interface TasksResponse {
  tasks?: DailyTask[];
  task?: DailyTask | null;
}

export async function listDailyTasks(): Promise<DailyTask[]> {
  const payload = await apiGet<TasksResponse>('/api/employee/daily-tasks', { timeoutMs: 15_000 });
  return Array.isArray(payload?.tasks)
    ? payload.tasks.map((t) => ({ ...t, self_assigned: t.self_assigned ?? false }))
    : [];
}

export async function createDailyTask(input: {
  title: string;
  description?: string;
  task_date?: string;
}): Promise<DailyTask | null> {
  const payload = await apiPost<TasksResponse>('/api/employee/daily-tasks', input);
  return payload?.task ?? null;
}

export async function updateDailyTask(input: {
  id: number;
  status?: DailyTaskStatus;
  title?: string;
  description?: string | null;
  task_date?: string;
}): Promise<DailyTask | null> {
  const payload = await apiPut<TasksResponse>('/api/employee/daily-tasks', input);
  return payload?.task ?? null;
}

export async function deleteDailyTask(id: number): Promise<void> {
  await apiDelete('/api/employee/daily-tasks', { json: { id } });
}
