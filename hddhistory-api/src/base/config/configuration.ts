import * as Joi from 'joi';

export class Configuration {
  private readonly envConfig: { [key: string]: string };
  constructor() {
    this.envConfig = this.validateInput(
      Object.fromEntries(
        Object.entries(process.env).map(([key, value]) => [key, value ?? '']),
      ),
    );
  }
  private validateInput(env: { [key: string]: string }): {
    [key: string]: string;
  } {
    const schema = Joi.object({
      JWT_SECRET: Joi.string().required(),
      MONGODB_URI: Joi.string().required(),
      MAX_DEVICE: Joi.number().required(),
      JWT_EXPIRATION: Joi.string(),
      JWT_REFRESH_EXPIRATION: Joi.string(),
      MYSQL_HOST: Joi.string().required(),
      MYSQL_PORT: Joi.string().required(),
      MYSQL_USERNAME: Joi.string().required(),
      MYSQL_PASSWORD: Joi.string().required(),
      MYSQL_DB: Joi.string().required(),
      GEMINI_API_KEY: Joi.string().optional(),
      GEMINI_MODEL: Joi.string().optional(),
      GEMINI_FALLBACK_MODELS: Joi.string().optional(),
      GEMINI_TIMEOUT_MS: Joi.string().optional(),
      // Đồ thị tri thức (module knowledge-graph). Để optional có chủ đích: mọi
      // môi trường đang chạy đều chưa có 3 biến này, bắt buộc sẽ làm app crash
      // ngay lúc khởi động. Thiếu cấu hình thì module trả 503 thay vì chết app.
      KG_SERVICE_HOST: Joi.string().allow('').optional(),
      KG_SERVICE_TOKEN: Joi.string().allow('').optional(),
      KG_SERVICE_TIMEOUT_MS: Joi.string().allow('').optional(),
      NODE_ENV: Joi.string().valid('development', 'production').required(),
    }).unknown();
    const { error, value } = schema.validate(env);
    if (error) {
      throw new Error(`Configuration validation error: ${error.message}`);
    }
    return value;
  }
  get jwtSecret(): string {
    return this.envConfig.JWT_SECRET;
  }
  get mongodbUri(): string {
    return this.envConfig.MONGODB_URI;
  }
  get maxDevice(): string {
    return this.envConfig.MAX_DEVICE;
  }
  get getJwtExpiration(): string {
    return this.envConfig.JWT_EXPIRATION;
  }
  get getJwtRefreshExpiration(): string {
    return this.envConfig.JWT_REFRESH_EXPIRATION;
  }
  get getEnvironment(): string {
    return this.envConfig.NODE_ENV;
  }
  /**
   * Chỉ dùng cho stack test local: AUTH_TOKEN_NO_EXPIRY=true thì token mới
   * cấp không có `exp`. Bỏ qua khi NODE_ENV=production (JwtUtil log cảnh báo).
   */
  get authTokenNoExpiryRequested(): boolean {
    return this.envConfig.AUTH_TOKEN_NO_EXPIRY === 'true';
  }

  // kg-service (Python): chủ duy nhất của Neo4j và mọi logic chạy trên đồ thị
  // tri thức (tra cứu, Coach lịch sử, sinh câu hỏi). Không đặt host → các
  // endpoint đó trả 503, app vẫn khởi động.
  get getKgServiceHost(): string | undefined {
    return this.envConfig.KG_SERVICE_HOST;
  }
  get getKgServiceToken(): string | undefined {
    return this.envConfig.KG_SERVICE_TOKEN;
  }
  get getKgServiceTimeoutMs(): string | undefined {
    return this.envConfig.KG_SERVICE_TIMEOUT_MS;
  }

  // Gemini, used only by the learning-import feature (PDF/YouTube -> generated
  // lesson). Optional on purpose: without a key the rest of the API boots and
  // runs exactly as before, and the import endpoints reject with a clear
  // AI_NOT_CONFIGURED instead of the whole app refusing to start.
  //
  // ENV ONLY. A dev key briefly lived here as a constant (2026-08-10..11) so the
  // feature could be exercised on api-dev before it reached k8s config; a secret
  // in code is one every clone keeps forever, so the environment is now the only
  // source and each environment needs it set.
  get getGeminiApiKey(): string | undefined {
    return this.envConfig.GEMINI_API_KEY;
  }

  // Model id lives in env rather than in code so it can be swapped -- for cost,
  // quality, or a deprecation -- without a deploy.
  get getGeminiModel(): string | undefined {
    return this.envConfig.GEMINI_MODEL;
  }

  // Comma-separated, best first: the models a busy one hands the call on to,
  // for the mornings Gemini answers 429/503. Read by the Coach lịch sử's
  // Gemini client.
  get getGeminiFallbackModels(): string | undefined {
    return this.envConfig.GEMINI_FALLBACK_MODELS;
  }

  get getGeminiTimeoutMs(): string | undefined {
    return this.envConfig.GEMINI_TIMEOUT_MS;
  }
}
