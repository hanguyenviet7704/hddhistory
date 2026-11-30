import { Injectable, Logger } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';

import { Configuration } from '@base/config/configuration';

@Injectable()
export class JwtUtil {
  private readonly logger = new Logger(JwtUtil.name);
  private readonly secret: string;
  /**
   * AUTH_TOKEN_NO_EXPIRY=true (local test only): every token signed here —
   * access and refresh alike — is issued without `exp`, so logins never lapse.
   * Refused in production, where an endless token is a security decision of
   * its own.
   */
  readonly noExpiry: boolean;

  constructor(private readonly configuration: Configuration) {
    this.secret = configuration.jwtSecret;
    const requested = configuration.authTokenNoExpiryRequested;
    const isProduction = configuration.getEnvironment === 'production';
    if (requested && isProduction) {
      this.logger.warn(
        'AUTH_TOKEN_NO_EXPIRY=true bị bỏ qua vì NODE_ENV=production',
      );
    }
    this.noExpiry = requested && !isProduction;
    if (this.noExpiry) {
      this.logger.warn('AUTH_TOKEN_NO_EXPIRY bật: token mới cấp không hết hạn');
    }
  }

  sign(payload: any, expiresIn = '7d') {
    if (this.noExpiry) {
      return jwt.sign(payload, this.secret);
    }
    return jwt.sign(payload, this.secret, { expiresIn });
  }

  verify<T = any>(token: string): T | null {
    try {
      return jwt.verify(token, this.secret) as T;
    } catch {
      return null;
    }
  }
}
