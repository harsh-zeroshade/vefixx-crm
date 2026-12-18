export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

export interface TransportRequest {
  method: HttpMethod;
  path: string;
  url: string;
  headers: Record<string, string>;
  json?: unknown;
  /** Multipart text fields (sent alongside `file`). */
  fields?: Record<string, string>;
  file?: UploadFile;
  timeoutMs: number;
}

export interface TransportResponse {
  status: number;
  ok: boolean;
  data: unknown;
}

export type Transport = (req: TransportRequest) => Promise<TransportResponse>;