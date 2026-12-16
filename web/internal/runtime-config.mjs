import { loadEnvFile } from 'node:process';
import path from 'node:path';

// Resolve configuration beside the server, including when launched from another directory.
// Existing environment variables (for example Docker settings and PORT) take precedence.
export function loadServerEnv(directory) {
  try {
    loadEnvFile(path.join(directory, '.env'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
