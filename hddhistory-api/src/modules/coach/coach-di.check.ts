/**
 * Dựng CoachModule (và hai module nó dựa vào) qua chính injector của Nest.
 *
 * Chạy từ bản build (ts-node + tsconfig-paths hiện vỡ khi nạp driver
 * `mongodb`: `BSON.onDemand` undefined), với env của máy:
 *   npm run build && node dist/modules/coach/coach-di.check.js
 *   COACH_DI_CHECK_DB=1 node dist/modules/coach/coach-di.check.js  (có Mongo + MySQL)
 *
 * Tồn tại vì một provider thiếu phụ thuộc TRONG MODULE KHAI NÓ lọt qua cả
 * `tsc`, `nest build` lẫn mọi lần quét import — chỉ lộ ra khi Nest duyệt đồ
 * thị, tức là trên production: container khởi động lại liên tục và trả 502.
 *
 * Chỉ duyệt đồ thị module, không truy vấn gì. Module cần Mongo mà không có
 * Mongo thì báo NEEDS-DB, tách khỏi lỗi nối dây thật. Đặt
 * `COACH_DI_CHECK_DB=1` ở nơi Mongo truy cập được để kiểm tra đủ cả.
 */
/* eslint-disable @typescript-eslint/no-var-requires */
import { config as loadEnv } from 'dotenv';

loadEnv();

// Joi từ chối chuỗi rỗng cho khoá tuỳ chọn, mà `.env` mẫu để trống vài khoá.
for (const [key, value] of Object.entries(process.env)) {
  if (value === '') delete process.env[key];
}

/**
 * Firebase được giả lập chứ không bỏ qua: `google-service.json` trên máy dev
 * là bản mẫu nên `credential.cert` ném lỗi, và mọi module chạm tới AuthModule
 * chết trước khi Nest kịp xét nối dây — che mất đúng loại lỗi cần bắt.
 */
function stubFirebase() {
  const admin = require('firebase-admin');
  const app = {
    auth: () => ({}),
    messaging: () => ({}),
    remoteConfig: () => ({}),
  };
  admin.credential.cert = () => ({});
  admin.initializeApp = () => app;
}

async function main() {
  stubFirebase();

  const { Logger, Module } = require('@nestjs/common');
  const { NestFactory } = require('@nestjs/core');

  Logger.overrideLogger(false);

  const targets: Array<{ name: string; module: any }> = [
    {
      name: 'KnowledgeGraphModule',
      module: require('../knowledge-graph/knowledge-graph.module')
        .KnowledgeGraphModule,
    },
    {
      name: 'KeypointModule',
      module: require('../courses/src/modules/keypoint/keypoint.module')
        .KeypointModule,
    },
    {
      name: 'CoachModule',
      module: require('./coach.module').CoachModule,
    },
  ];

  // Những module @Global mà AppModule nạp sẵn — thiếu thì mọi module chạm
  // OnboardingService/I18nService báo thiếu RequestService, không phải lỗi thật.
  const fs = require('fs');
  const path = require('path');
  const { HeaderResolver, I18nModule } = require('nestjs-i18n/dist');
  // Cùng quy tắc với app.module: trong dist nếu có, không thì src.
  const built = path.join(__dirname, '..', '..', 'base', 'i18n');
  const i18nPath = fs.existsSync(built)
    ? built
    : path.join(process.cwd(), 'src', 'base', 'i18n');
  const globals = [
    require('../../base/service/global.module').GlobalModule,
    require('../../base/logging/logger.module').LoggerModule,
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: { path: i18nPath },
      resolvers: [new HeaderResolver(['lang'])],
    }),
  ];

  const canReachDb = process.env.COACH_DI_CHECK_DB === '1';
  const dbModules = canReachDb
    ? [
        // MongoDbModule đọc URI qua ConfigService nên config phải global như
        // trong app.module.
        require('@nestjs/config').ConfigModule.forRoot({ isGlobal: true }),
        require('../../base/database/mongodb/mongodb.module').MongoDbModule,
        // KeypointModule → CourseVersionModule kéo tới PurchaseRepository
        // (TypeORM), nên cần cả MySQL.
        require('../../base/database/mysql/mysql.module').MysqlModule,
      ]
    : [];

  if (!canReachDb) {
    console.log(
      '  (COACH_DI_CHECK_DB chưa đặt — module cần Mongo bị bỏ qua, không tính là qua)\n',
    );
  }

  let failed = 0;

  for (const { name, module } of targets) {
    @Module({ imports: [...globals, ...dbModules, module] })
    class Harness {}

    try {
      const app = await NestFactory.createApplicationContext(Harness, {
        logger: false,
        abortOnError: false,
      });
      await app.close();
      console.log(`  RESOLVED   ${name}`);
    } catch (error: any) {
      const message = String(error?.message ?? error);
      // Thiếu token model/connection của Mongoose nghĩa là module cần DB,
      // không phải nối dây sai.
      const needsDb =
        !canReachDb && /Model|Connection|DataSource|Repository/.test(message);
      console.log(`  ${needsDb ? 'NEEDS-DB  ' : 'FAILED    '} ${name}`);
      if (!needsDb) {
        console.log(`     ${message.split('\n')[0]}`);
        failed += 1;
      }
    }
  }

  console.log(
    failed
      ? `\n${failed} module không dựng được.`
      : '\nKhông có lỗi nối dây.',
  );
  process.exit(failed ? 1 : 0);
}

void main();
