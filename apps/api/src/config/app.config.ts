import { validateEnv, type AppEnv } from '@logistics/config';

export function loadAppConfig(config: Record<string, unknown>): AppEnv {
  return validateEnv({
    ...config,
    ...process.env,
  });
}
