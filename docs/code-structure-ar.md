<div dir="rtl">

# هيكلية كود REIH

يشرح هذا الملف كيف قُسّم الكود، وأين يوجد كل شيء، وكيف ينتقل الطلب من الشاشة إلى قاعدة البيانات. وهو يصف المستودع كما هو في 14 ديسمبر 2026، بعد المرحلة السادسة وبعد ترتيب كل وحدة في الخادم بمجلدات MVC.

المرجع عند أي تعارض: `docs/srs.md` للمتطلبات، و`CLAUDE.md` لقواعد العمل، و`docs/decisions.md` للقرارات.

## 1. الصورة العامة

REIH منصة ويب لوسطاء العقارات في الإمارات. الكود كله في مستودع واحد (monorepo) تديره pnpm workspaces وTurborepo، ومكتوب بلغة TypeScript.

| المجلد      | محتواه                                                             |
| ----------- | ------------------------------------------------------------------ |
| `apps/`     | التطبيقات التي تعمل: الخادم، وواجهتا الويب، وعامل PDF، واختبارات e2e |
| `packages/` | كود مشترك بين التطبيقات                                            |
| `docs/`     | المتطلبات والتصميم والخطط والقرارات ومتابعة التقدم                 |
| `perf/`     | اختبارات الأداء بأداة k6                                           |
| `spikes/`   | تجارب تقنية مبكرة للخريطة وPDF، وليست جزءًا من المنتج              |

وفي الجذر ملفات التشغيل: `docker-compose.yml` يشغّل PostgreSQL وRedis وMailpit وCaddy، و`Caddyfile` يوزّع الطلبات، و`turbo.json` يرتّب مهام البناء والاختبار.

## 2. التطبيقات (`apps/`)

| التطبيق      | دوره                                              | المستخدمون                    |
| ------------ | ------------------------------------------------- | ----------------------------- |
| `api`        | الخادم: NestJS، وكل مساراته تحت `/api/v1`         | واجهتا الويب                  |
| `broker-web` | واجهة الوسيط: Next.js على `https://app.localhost` | Broker وAgency Admin          |
| `ops-web`    | لوحة التشغيل: Next.js على `https://ops.localhost` | Data Operator وPlatform Admin |
| `pdf-worker` | عامل مستقل سيولّد ملفات PDF للكتالوجات            | لا أحد مباشرة                 |
| `e2e`        | اختبارات Playwright على النظام كاملًا             | المطوّر                       |

`pdf-worker` هيكل أولي الآن: يتحقق من متغيرات البيئة ومن الاتصال بـ Redis فقط. أما توليد PDF فيأتي مع الكتالوجات.

## 3. الحزم المشتركة (`packages/`)

| الحزمة      | محتواها                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------- |
| `contracts` | مخططات zod لشكل كل طلب وجواب. يستعملها الخادم والواجهة معًا، فلا يختلفان على شكل البيانات     |
| `ui`        | الشاشات والمكوّنات المشتركة، وعميل الـ API، والخريطة، والخطوط، و`styles.css`                  |
| `i18n`      | نصوص الواجهة في `ar.json` و`en.json`، واتجاه كل لغة                                           |
| `config`    | إعدادات ESLint وPrettier وTypeScript، وقراءة عناوين التطبيقات                                 |

**نقطة مهمة:** الشاشات نفسها في `packages/ui/src/screens/`. أما ملفات `page.tsx` داخل `broker-web` و`ops-web` فقصيرة، ومهمتها ربط العنوان بالشاشة.

## 4. الخادم (`apps/api`)

الخادم «modular monolith»: تطبيق واحد يعمل كعملية واحدة، لكنه مقسّم إلى وحدات، ولكل وحدة حدود واضحة. وداخل كل وحدة ترتيب MVC: ‏controllers ثم services ثم models.

| المسار              | محتواه                                                           |
| ------------------- | ---------------------------------------------------------------- |
| `src/main.ts`       | نقطة البداية: يفحص متغيرات البيئة ثم يشغّل التطبيق               |
| `src/app.module.ts` | يجمع كل الوحدات                                                  |
| `src/modules/`      | وحدات العمل                                                      |
| `src/shared/`       | بنية تحتية مشتركة لا تعرف شيئًا عن الوحدات                       |
| `src/cli/`          | أوامر البيانات الأولية (seed) وأوامر تجهيز اختبارات e2e          |
| `drizzle/`          | ملفات ترحيل قاعدة البيانات (migrations) بالترتيب                 |
| `test/`             | اختبارات الـ API والتكامل على قاعدة بيانات حقيقية داخل حاوية     |

### 4.1 الوحدات

كل جدول تملكه وحدة واحدة، وهي وحدها التي تكتب فيه. وفي كل وحدة ملف `README.md` يشرح غرضها وجداولها ومساراتها وما تستدعيه من غيرها، ويتتبّع طلبًا واحدًا عبر ملفاتها.

| الوحدة          | مسؤوليتها                                                             | الحالة            |
| --------------- | --------------------------------------------------------------------- | ----------------- |
| `identity`      | المستخدمون والجلسات والدعوات وكلمات المرور والصلاحيات                 | مبنية             |
| `agency`        | الوكالات وهويتها البصرية وأعضاؤها                                     | مبنية             |
| `admin`         | العملات وأسعار الصرف والإعدادات والقوائم المرجعية                     | مبنية             |
| `content`       | المطوّرون والمناطق والمشاريع والوحدات السكنية والوسائط وخطط الدفع     | مبنية             |
| `explore`       | بيانات الخريطة والبحث والفلاتر. لا تملك جداول                         | مبنية             |
| `project-query` | بطاقة المشروع وقائمة الوحدات وبطاقة الوحدة. لا تملك جداول            | مبنية             |
| `contact`       | إظهار أرقام مسؤول المبيعات وتسجيل كل إظهار                            | مبنية             |
| `catalog`       | الكتالوجات وعناصرها ونسخها                                            | مخطط الجداول فقط  |
| `favorites`     | المفضلة                                                               | مخطط الجداول فقط  |

### 4.2 مجلدات MVC داخل الوحدة

| المجلد                 | دوره                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `controllers/`         | المتحكمات: استقبال طلب HTTP والتحقق منه ثم استدعاء الخدمة، دون منطق عمل                  |
| `services/`            | الخدمات: تنفيذ حالة الاستخدام خطوة خطوة، والمعاملات (transactions)                       |
| `services/listeners/`  | خدمات تستجيب لأحداث الوحدات الأخرى                                                       |
| `models/rules/`        | قواعد العمل بـ TypeScript خالص، دون NestJS أو Drizzle، فتُختبر بسرعة ودون قاعدة بيانات   |
| `models/schema/`       | تعريف الجداول بـ Drizzle                                                                 |
| `models/repositories/` | المستودعات (repositories): استعلامات SQL على جداول الوحدة                                |
| `models/seeds/`        | البيانات الأولية لجداول الوحدة                                                           |
| `models/security/`     | في `identity` فقط: تشفير كلمة المرور بـ Argon2id                                         |
| `index.ts`             | الباب الوحيد للوحدة: ما لا يُصدَّر هنا لا تراه الوحدات الأخرى                            |

أين الـ View في MVC؟ الخادم يعيد JSON فقط، فالعرض في الواجهة: شاشات React في `packages/ui`.

الاتجاه واحد دائمًا:

</div>

```text
controllers/  ->  services/  ->  models/repositories/  ->  models/schema/
      |               |                  |
      +---------------+------------------+---->  models/rules/
```

<div dir="rtl">

- لا تستورد طبقةٌ الطبقةَ التي فوقها.
- يستعمل المتحكم من `models/` مجلد `rules/` فقط، مثل حدود المحاولات. ولا يصل إلى البيانات إلا عبر خدمة.
- لا يوجد مجلد `dto/`، لأن شكل الطلب والجواب معرّف بمخططات zod في `packages/contracts`.

ولاحقة اسم الملف تدل على دوره: `*.controller.ts` و`*.service.ts` و`*.rules.ts` و`*.policy.ts` و`*.schema.ts` و`*.repository.ts`.

مثال من وحدة `contact`:

- `controllers/contact.controller.ts` يستقبل `POST /contacts/:contactId/reveal` ويطبّق حد المحاولات.
- `services/reveal-contact.service.ts` يجمع المعلومات، ويسجّل الإظهار، ثم يعيد الأرقام.
- `models/rules/reveal.policy.ts` يقرر: هل الوكالة نشطة؟ وهل المسؤول متاح لهذا المشروع؟
- `models/repositories/contact-reveal.repository.ts` يكتب السطر في جدول `contact_reveals`.
- `models/schema/contact.schema.ts` يعرّف الجدول.

### 4.3 كيف تتعامل الوحدات مع بعضها

1. **عبر `index.ts` فقط.** مثلًا تقرأ `explore` المشاريع من `ProjectReadModel` الذي تصدّره `content`، ولا تلمس جداولها. وهو خدمة قراءة، فملفه في `services/` رغم كلمة Model في اسمه.
2. **عبر الأحداث** في `shared/events`. مثلًا ينشر إيقاف وكالة الحدث `AgencySuspended`، فتُنهي `identity` جلسات أعضائها.
3. **عبر المنافذ (ports)** عندما يسبب الاستيراد المباشر دورة. تعلن `identity` و`content` ما تحتاجانه في `services/ports.ts`، ويُربط التنفيذ في `identity-ports.module.ts` و`content-ports.module.ts`.

الاستيراد يسير في اتجاه واحد:

</div>

```text
explore, project-query  ->  content, admin
contact                 ->  content, agency
content                 ->  admin
admin                   ->  agency, identity
agency                  ->  identity
identity                ->  (no module)
```

<div dir="rtl">

هذه الحدود ليست اتفاقًا شفهيًا: يفحص `eslint-plugin-boundaries` حدود الوحدات واتجاه الطبقات معًا في `apps/api/eslint.config.mjs`، وأي مخالفة توقف البناء في CI.

### 4.4 البنية المشتركة (`src/shared/`)

| المجلد         | دوره                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------- |
| `config`       | فحص متغيرات البيئة عند التشغيل                                                            |
| `database`     | الاتصال بقاعدة البيانات، و`withUser` لتسجيل صاحب التغيير، و`withSnapshot` لقراءة متّسقة   |
| `http`         | شكل الأخطاء الموحّد، و`@Roles` و`@Public`، وحد المحاولات، والتحقق بـ zod، وأمان السجلات    |
| `files`        | حفظ الملفات، وفحص نوعها الحقيقي، وتنظيف SVG، والروابط الموقّعة قصيرة العمر                |
| `localization` | اختيار الاسم حسب اللغة، والتحويلات، واليوم بتوقيت الإمارات                                |
| `mail`         | إرسال البريد وقوالبه                                                                      |
| `queue`        | Redis وطابور توليد PDF                                                                    |
| `events`       | ناقل الأحداث بين الوحدات                                                                  |
| `audit`        | جدول `audit_logs`                                                                         |

## 5. الواجهة (`packages/ui`)

| المسار                          | محتواه                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/api/`                      | `client.ts` هو الطريق الوحيد إلى الـ API: يضيف رمز CSRF واللغة ويوحّد الأخطاء              |
| `src/screens/`                  | شاشات الحساب والوكالة                                                                     |
| `src/screens/admin/`            | شاشات مدير المنصة                                                                         |
| `src/screens/content/`          | شاشات مدخل البيانات: المشاريع والوحدات والوسائط وخطط الدفع                                |
| `src/screens/explore/`          | الخريطة والبحث والفلاتر                                                                   |
| `src/screens/project/`          | لوحة المشروع وقائمة وحداته وبطاقة الوحدة وإظهار الأرقام                                   |
| `src/map/`                      | تحميل MapLibre ومصدر الخرائط                                                              |
| `src/shell.tsx`                 | إطار الصفحة، وفحص الجلسة والدور (`AuthGate`)، وتبديل اللغة                                |

والمكوّنات المشتركة في `src/` مباشرة: `data-table.tsx` و`dialog.tsx` و`tabs.tsx` و`popover.tsx` و`forms.tsx`.

نمط متكرر: ملف `*-model.ts` يحوي المنطق الخالص وله اختبارات وحدة، وملف `*.tsx` المقابل يعرضه. مثلًا `explore-model.ts` مع `map-explorer.tsx`.

## 6. رحلة خمسة طلبات

البداية واحدة في كل الرحلات: ترسل الشاشة الطلب عبر `packages/ui/src/api/client.ts`، ثم يوجّه `Caddyfile` كل ما يبدأ بـ `/api/` إلى الخادم، ثم تعمل الحُرّاس في `apps/api/src/modules/identity/controllers/guards.ts` بالترتيب: الجلسة، ثم رمز CSRF للطلبات التي تغيّر البيانات، ثم الدور. لذلك تبدأ خطوات الخادم أدناه بعد الحُرّاس.

مسارات الواجهة أدناه تبدأ من `packages/ui/src/screens/`، ومسارات الخادم تبدأ من `apps/api/src/modules/`.

### 6.1 تسجيل الدخول

`POST /api/v1/auth/login`

1. `login.tsx` يفحص النموذج بمخطط zod ويرسل البريد وكلمة المرور.
2. المسار معلن `@Public()`، فلا تُطلب جلسة، ويُفحص رمز CSRF فقط.
3. `identity/controllers/auth.controller.ts` يطبّق حدود المحاولات من `identity/models/rules/rate-limits.rules.ts`، ثم يستدعي الخدمة.
4. `identity/services/auth.service.ts` يطلب المستخدم من `identity/models/repositories/user.repository.ts`.
5. `identity/models/rules/login.policy.ts` يقرر هل الحساب مقفل، و`identity/models/security/password-hasher.ts` يفحص كلمة المرور.
6. إذا كان المستخدم عضوًا في وكالة، تُسأل `agency` عبر المنفذ في `identity/services/ports.ts`: هل الوكالة نشطة؟ وكل رفض له الجواب نفسه، فلا يُعرف السبب.
7. `identity/services/session.service.ts` ينشئ الجلسة عبر `identity/models/repositories/session.repository.ts`، ولا يُخزَّن من رمزها إلا بصمته (SHA-256).
8. يضع المتحكم ملف تعريف الارتباط `reih_session`، وتنتقل الشاشة إلى الصفحة الرئيسية للمستخدم.

### 6.2 الخريطة مع فلتر

`GET /api/v1/map/projects`

1. يختار الوسيط فلترًا في `explore/filter-bar.tsx`، فتتغيّر الفلاتر في `explore/map-explorer.tsx`.
2. `explore/explore-model.ts` يحوّل الفلاتر إلى معاملات في العنوان، وتُرسل مع حدود الخريطة الظاهرة.
3. `explore/controllers/explore.controller.ts` يتحقق من المعاملات بمخطط zod من `packages/contracts/src/explore.ts`.
4. إذا كُتب السعر بعملة أخرى، يطلب `explore/services/explore.service.ts` آخر سعر صرف من `admin/services/rates-reader.service.ts`.
5. `explore/models/rules/criteria.rules.ts` يحوّل السعر إلى الدرهم والمساحة إلى المتر المربع.
6. تطلب الخدمة المشاريع من `content/services/project-read-model.service.ts`.
7. `content/models/repositories/project-read.repository.ts` ينفّذ استعلام PostGIS على المشاريع المنشورة فقط.
8. يعود الجواب بصيغة GeoJSON، فتفحصه الواجهة بالمخطط نفسه، ثم يرسم `explore/explore-map.tsx` العلامات.

### 6.3 فتح بطاقة مشروع

`GET /api/v1/projects/:projectId`

1. يضغط الوسيط علامة في `explore/explore-map.tsx`، فتفتح `explore/map-explorer.tsx` اللوحة `project/project-panel.tsx`.
2. `project/use-project-card.ts` يطلب البطاقة بلغة المستخدم وعملته ووحدة المساحة.
3. `project-query/controllers/project-query.controller.ts` يتحقق من الرقم والمعاملات.
4. `project-query/services/project-query.service.ts` يفتح لقطة قراءة واحدة (`withSnapshot`)، فتعرض البطاقة كلها حالة واحدة من القاعدة.
5. يقرأ داخلها المشروع ووحداته ووسائطه وخططه من `content/services/project-read-model.service.ts`، ومسؤولي المبيعات دون أرقامهم من `content/services/sales-contact-reader.service.ts`.
6. ويقرأ الأسماء وسعر الصرف والإعدادات من `admin/services/reference-data-reader.service.ts` و`admin/services/rates-reader.service.ts` و`admin/services/settings-reader.service.ts`.
7. `project-query/models/rules/display.rules.ts` يجهّز الأسعار والمساحات للعرض، و`project-query/models/rules/order.rules.ts` يرتّب القوائم.
8. توقّع الخدمة روابط الصور والمستندات بـ `apps/api/src/shared/files/signed-urls.ts`، ثم تعرض اللوحة البطاقة في تبويباتها.

المشروع غير المنشور والمشروع غير الموجود لهما الجواب نفسه: 404.

### 6.4 إظهار أرقام مسؤول المبيعات

`POST /api/v1/contacts/:contactId/reveal`

1. يضغط الوسيط زر الإظهار في `project/seller-section.tsx`، فيرسل `project/use-reveals.ts` الطلب. والضغط المزدوج يرسل طلبًا واحدًا.
2. `contact/controllers/contact.controller.ts` يطبّق الحد من `contact/models/rules/rate-limits.rules.ts`: عشرون محاولة لكل مستخدم في 15 دقيقة.
3. `contact/services/reveal-contact.service.ts` يسأل `agency/services/agency.service.ts`: هل الوكالة نشطة؟ ويطلب المسؤول من `content/services/sales-contact-reader.service.ts`.
4. `contact/models/rules/reveal.policy.ts` يقرر السماح أو الرفض. والرفض لا يكتب سطرًا.
5. `contact/models/repositories/contact-reveal.repository.ts` يسجّل الإظهار في `contact_reveals` أولًا. فإن تعذّر التسجيل فشل الطلب ولم يخرج أي رقم.
6. تعود الأرقام إلى الشاشة، وتبقى في ذاكرة المكوّن فقط، فتختفي عند إغلاق البطاقة.

### 6.5 مدخل البيانات ينشر مشروعًا

`POST /api/v1/content/projects/:id/publish`

1. يضغط مدخل البيانات زر النشر في `content/project-status.tsx`.
2. `content/controllers/projects.controller.ts` يتحقق من الرقم ويستدعي الخدمة.
3. `content/services/project-publishing.service.ts` يفتح معاملة ويقفل صف المشروع عبر `content/models/repositories/project.repository.ts`.
4. `content/services/publish-gate.service.ts` يجمع المعلومات، و`content/models/rules/project.rules.ts` يعيد قائمة النواقص.
5. إن وُجد نقص، يكون الجواب 422 بالرمز `PUBLISH_BLOCKED` مع القائمة ولا يتغيّر شيء. ويعرضها `content/project-status.tsx`، ويحدد `content/publish-blockers.ts` مكان إصلاح كل نقص.
6. وإلا تصبح حالة المشروع منشورًا، وبعد اكتمال المعاملة يُنشر الحدث `ProjectPublished` عبر `apps/api/src/shared/events/event-bus.ts`. لا أحد يستمع إليه حتى الآن.
7. `content/project-cache.ts` يحدّث المشروع والقوائم في الشاشة. ومن هذه اللحظة يراه الوسطاء، لأن `ProjectReadModel` يقرأ المنشور فقط.

## 7. قاعدة البيانات

- PostgreSQL 16 مع PostGIS، والتصميم المرجعي في `docs/design/schema.sql` (36 جدولًا).
- كل وحدة تعرّف جداولها في ملف `models/schema/<module>.schema.ts`، ويقرأها `apps/api/drizzle.config.ts` من هذا المجلد فقط.
- أي تغيير يكون بملف ترحيل جديد في `apps/api/drizzle/`، ولا يُعدَّل ملف طُبِّق من قبل.
- بعض القواعد محمية داخل القاعدة نفسها في `0002_business_rules.sql`: مجموع خطة الدفع 100%، وسجل الوحدات لا يُعدَّل ولا يُحذف، وكل تغيير في سعر الوحدة أو حالتها يُسجَّل تلقائيًا.

## 8. قواعد تظهر في كل الكود

- **المال:** الأسعار بالدرهم كنص عشري أو `decimal.js`، دون حساب float. والسعر المحوّل للعرض فقط، ومعه دائمًا السعر بالدرهم.
- **المساحات:** تُخزَّن بالمتر المربع، وتُحوَّل إلى القدم المربع للعرض فقط.
- **الوقت:** يُخزَّن بتوقيت UTC ويُعرض بتوقيت الإمارات.
- **اللغة:** لا نص ثابت داخل الشاشات، وكل النصوص في `packages/i18n`. والاسم الناقص يُعرض باللغة الأخرى.
- **الصلاحيات:** كل مسار يعلن `@Roles(...)` أو `@Public()`.
- **أرقام مسؤولي المبيعات:** لا تصل إلى الوسيط إلا من `POST /contacts/:id/reveal`.

## 9. الاختبارات

| النوع           | المكان                               | الأداة                     |
| --------------- | ------------------------------------ | -------------------------- |
| وحدة            | بجانب الملف: `*.test.ts`             | Vitest                     |
| API وتكامل      | `apps/api/test/`                     | Supertest وTestcontainers  |
| النظام كاملًا   | `apps/e2e/tests/`                    | Playwright                 |
| لقطات ومراجعة لوحة المفاتيح | `apps/e2e/screens/`      | Playwright                 |
| الأداء          | `perf/`                              | k6                         |

تحمل الاختبارات رقم المتطلب في اسمها، مثل `FR-CNT-01`، فالبحث عن الرقم يوصلك إلى الاختبار والكود معًا.

## 10. أين أبحث؟

| أريد أن…                  | أبدأ من                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| أفهم وحدة في الخادم       | `apps/api/src/modules/<module>/README.md`                                                    |
| أغيّر نصًا في الواجهة     | `packages/i18n/src/messages/ar.json` و`en.json`                                              |
| أعدّل شاشة                | `packages/ui/src/screens/`                                                                   |
| أغيّر شكل طلب أو جواب     | `packages/contracts/src/`                                                                    |
| أعدّل مسارًا أو صلاحيته   | `apps/api/src/modules/<module>/controllers/`                                                 |
| أعدّل خطوات حالة استخدام  | `apps/api/src/modules/<module>/services/`                                                    |
| أعدّل قاعدة عمل           | `apps/api/src/modules/<module>/models/rules/`                                                |
| أعدّل استعلامًا           | `apps/api/src/modules/<module>/models/repositories/`                                         |
| أعدّل جدولًا              | `apps/api/src/modules/<module>/models/schema/`، ثم `pnpm db:generate`                        |
| أضيف صفحة جديدة           | شاشة في `packages/ui`، ثم `page.tsx` في التطبيق، ثم رابط في `packages/ui/src/app-config.ts`   |
| أفهم سبب قرار             | `docs/decisions.md`                                                                          |
| أعرف ما أُنجز             | `docs/progress.md`                                                                           |

خطوات التشغيل المحلي والأوامر في `README.md`.

</div>
