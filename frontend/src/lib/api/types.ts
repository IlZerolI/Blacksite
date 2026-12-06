/** Response contracts mirroring the backend Pydantic schemas. */

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
  api_version: string;
  started_at: string;
  uptime_seconds: number;
}

export interface DatabaseInfo {
  connected: boolean;
  engine: "sqlite";
  location: string;
  schema_version: string | null;
  tables: string[];
  size_bytes: number;
  latency_ms: number;
  error: string | null;
}

export interface DatabaseHealthResponse {
  status: "ok" | "degraded";
  database: DatabaseInfo;
}

export interface RuntimeInfo {
  python_version: string;
  platform: string;
  started_at: string;
  uptime_seconds: number;
  desktop_shell: string;
}

export interface ConfigurationInfo {
  host: string;
  port: number;
  log_level: string;
  log_format: string;
  data_dir: string;
  cors_origins: string[];
}

export interface SystemInfoResponse {
  name: string;
  version: string;
  environment: string;
  api_version: string;
  runtime: RuntimeInfo;
  configuration: ConfigurationInfo;
  database: DatabaseInfo;
}
