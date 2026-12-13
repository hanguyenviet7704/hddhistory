import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';

import { Configuration } from '@base/config/configuration';

export const KG_UNAVAILABLE_MESSAGE =
  'Tư liệu lịch sử tạm thời chưa truy cập được';

const DEFAULT_TIMEOUT_MS = 5_000;

/**
 * Client HTTP của kg-service (Python) — chủ duy nhất của Neo4j và mọi logic
 * chạy trên đồ thị tri thức. API không còn giữ bản chụp hay nối Neo4j; mọi
 * module cần đồ thị (tra cứu, Coach lịch sử, sinh câu hỏi) gọi qua đây.
 *
 * - 404 của kg-service → `null` (nơi gọi tự quyết 404 hay bỏ qua).
 * - Chưa cấu hình / không kết nối được / 503 → 503 với thông điệp tiếng Việt.
 * - Lỗi khác → 502: lỗi phía kg-service, không phải lỗi người dùng.
 */
@Injectable()
export class KgServiceClient {
  private readonly logger = new Logger(KgServiceClient.name);
  private http: AxiosInstance | null = null;

  constructor(private readonly configuration: Configuration) {}

  get configured(): boolean {
    return Boolean(this.configuration.getKgServiceHost?.trim());
  }

  async get<T>(path: string, params?: Record<string, unknown>): Promise<T | null> {
    return this.call<T>(http => http.get(path, { params: clean(params) }));
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    const data = await this.call<T>(http => http.post(path, body));
    if (data === null) throw new BadGatewayException(`kg-service: ${path} không tìm thấy`);

    return data;
  }

  /**
   * Lệnh ghi của trang admin (`/v1/admin/*`). Khác `get`/`post`: lỗi 400/404/409
   * của kg-service là lỗi của người sửa (thời kỳ không có, quan hệ trùng…), nên
   * được chuyển nguyên thông điệp về admin thay vì gộp thành 502.
   */
  async write<T>(
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    options: {
      body?: unknown;
      params?: Record<string, unknown>;
      actor?: string;
      timeoutMs?: number;
    } = {},
  ): Promise<T> {
    const data = await this.call<T>(
      http =>
        http.request({
          method,
          url: path,
          data: options.body,
          params: clean(options.params),
          headers: options.actor ? { 'X-Kg-Actor': asciiHeader(options.actor) } : {},
          timeout: options.timeoutMs,
        }),
      { passThroughClientErrors: true },
    );
    if (data === null) throw new BadGatewayException(`kg-service: ${path} không tìm thấy`);

    return data;
  }

  private async call<T>(
    run: (http: AxiosInstance) => Promise<{ data: T }>,
    options: { passThroughClientErrors?: boolean } = {},
  ): Promise<T | null> {
    let http: AxiosInstance;
    try {
      http = this.client();
    } catch {
      throw new ServiceUnavailableException(KG_UNAVAILABLE_MESSAGE);
    }
    try {
      return (await run(http)).data;
    } catch (error: any) {
      const status = error?.response?.status;
      if (options.passThroughClientErrors && [400, 404, 409].includes(status)) {
        const message =
          error.response.data?.detail?.message ?? `kg-service trả HTTP ${status}`;
        if (status === 400) throw new BadRequestException(message);
        if (status === 404) throw new NotFoundException(message);
        throw new ConflictException(message);
      }
      if (
        options.passThroughClientErrors &&
        status === 502 &&
        error.response.data?.detail?.code === 'llm_error'
      ) {
        throw new BadGatewayException(error.response.data.detail.message);
      }
      if (status === 404) return null;
      const detail = status
        ? `HTTP ${status} ${JSON.stringify(error.response.data)}`
        : `${error?.code ?? ''} ${error?.message ?? error}`;
      this.logger.warn(`kg-service lỗi: ${detail}`);
      if (!status || status === 503) {
        throw new ServiceUnavailableException(KG_UNAVAILABLE_MESSAGE);
      }
      throw new BadGatewayException('kg-service trả lỗi');
    }
  }

  private client(): AxiosInstance {
    if (this.http) return this.http;
    const host = this.configuration.getKgServiceHost?.trim();
    if (!host) throw new Error('KG_SERVICE_HOST chưa cấu hình');
    const token = this.configuration.getKgServiceToken?.trim();
    const timeout = Number(this.configuration.getKgServiceTimeoutMs);
    this.http = axios.create({
      baseURL: host.replace(/\/+$/, ''),
      timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    return this.http;
  }
}

/** Header HTTP chỉ nhận ASCII; id người sửa vốn là ASCII, phần lạ thay bằng '?'. */
const asciiHeader = (value: string) => value.replace(/[^\x20-\x7e]/g, '?').slice(0, 200);

const clean = (params?: Record<string, unknown>) =>
  params
    ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null))
    : undefined;
