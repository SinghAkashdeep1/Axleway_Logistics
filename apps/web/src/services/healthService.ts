import type { HealthStatus } from '@logistics/shared-types';
import { apiRequest } from '@/lib/apiClient';

export async function fetchApiHealth(): Promise<HealthStatus> {
  const res = await apiRequest<HealthStatus>('/health');
  return res.data;
}
