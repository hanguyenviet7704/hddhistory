import * as jwt from 'jsonwebtoken';

import { JwtUtil } from './jwt';

const makeUtil = (noExpiry: boolean, env = 'development') =>
  new JwtUtil({
    jwtSecret: 'spec-secret',
    authTokenNoExpiryRequested: noExpiry,
    getEnvironment: env,
  } as any);

describe('JwtUtil', () => {
  it('mặc định token có exp theo expiresIn', () => {
    const util = makeUtil(false);
    const decoded = jwt.decode(util.sign({ id: 'u1' }, '7d')) as any;
    expect(decoded.exp - decoded.iat).toBe(7 * 24 * 3600);
    expect(util.verify(util.sign({ id: 'u1' }))?.id).toBe('u1');
  });

  it('AUTH_TOKEN_NO_EXPIRY bật thì token không có exp và vẫn verify được', () => {
    const util = makeUtil(true);
    const token = util.sign({ id: 'u1' }, '7d');
    expect((jwt.decode(token) as any).exp).toBeUndefined();
    expect(util.verify(token)?.id).toBe('u1');
  });

  it('bỏ qua cờ khi NODE_ENV=production', () => {
    const util = makeUtil(true, 'production');
    expect(util.noExpiry).toBe(false);
    expect((jwt.decode(util.sign({ id: 'u1' })) as any).exp).toBeDefined();
  });

  it('token cũ đã hết hạn vẫn bị từ chối', () => {
    const util = makeUtil(true);
    const expired = jwt.sign({ id: 'u1', exp: 1 }, 'spec-secret');
    expect(util.verify(expired)).toBeNull();
  });
});
