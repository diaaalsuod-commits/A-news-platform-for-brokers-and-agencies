<div dir="rtl">

# هيكلية كود REIH

يشرح هذا الملف كيف قُسّم الكود، وأين يوجد كل شيء، وكيف ينتقل الطلب من الشاشة إلى قاعدة البيانات. وهو يصف المستودع كما هو في 19 ديسمبر 2026، بعد المرحلة السابعة ومرحلة الانتقال إلى السوق السورية (Phase S)، وبعد ترتيب الخادم والواجهة بطبقات MVC على طريقة Laravel.

المرجع عند أي تعارض: `docs/srs.md` للمتطلبات، و`CLAUDE.md` لقواعد العمل، و`docs/decisions.md` للقرارات.

للتعمق بعد هذا الملف:

- [ثلاثة طلبات من الضغطة إلى قاعدة البيانات](guide/request-paths-ar.md): إظهار الأرقام، ونشر مشروع، وتوليد كتالوج PDF، خطوة خطوة مع الأخطاء وقرارات المناقشة.
- [مسرد المصطلحات](guide/glossary-ar.md): كل مصطلح واسمه في الكود ومكانه.
- ملف `README.md` قصير داخل كل طبقة: ما يوضع فيها، وما لا يوضع، ومثال، وقاعدة ESLint التي تحميها. ابدأ من [controllers](../apps/api/src/controllers/README.md) في الخادم و[views](../packages/ui/src/views/README.md) في الواجهة.

## 1. الصورة العامة

REIH منصة ويب لوسطاء العقارات في سوريا، بدءًا بدمشق. العملة الأساسية هي الليرة السورية، والمساحات بالمتر المربع فقط، وتفتح الواجهة بالعربية. الكود كله في مستودع واحد (monorepo) تديره pnpm workspaces وTurborepo، ومكتوب بلغة TypeScript.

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
| `pdf-worker` | عامل مستقل يولّد ملفات PDF للكتالوجات            | لا أحد مباشرة                 |
| `e2e`        | اختبارات Playwright على النظام كاملًا             | المطوّر                       |

`pdf-worker` عملية مستقلة مبنية بـ NestJS: تأخذ المهام من الطابور `catalog-pdf` في Redis، مهمة واحدة في كل مرة، وترسم كل كتالوج من لقطته المجمّدة بمتصفح Chromium (Playwright)، ثم تحفظ الملف وتكتب حالة الإصدار في `catalog_versions`. ولا يستقبل طلبات HTTP. مجلداته في `apps/pdf-worker/src/`: `jobs/` للمهمة، و`render/` للصفحة والخرائط والطباعة، و`storage/` لملفات PDF، و`database/` لجدول الإصدارات. والتفاصيل في [المسار ج](guide/request-paths-ar.md#path-c).

## 3. الحزم المشتركة (`packages/`)

| الحزمة      | محتواها                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------- |
| `contracts` | مخططات zod لشكل كل طلب وجواب. يستعملها الخادم والواجهة معًا، فلا يختلفان على شكل البيانات     |
| `ui`        | الشاشات والمكوّنات المشتركة، وعميل الـ API، والخريطة، والخطوط، و`styles/styles.css`           |
| `i18n`      | نصوص الواجهة في `ar.json` و`en.json`، واتجاه كل لغة                                           |
| `config`    | إعدادات ESLint وPrettier وTypeScript، وقراءة عناوين التطبيقات                                 |

**نقطة مهمة:** الشاشات نفسها في `packages/ui/src/views/`. أما ملفات `page.tsx` داخل `broker-web` و`ops-web` فقصيرة، ومهمتها ربط العنوان بالشاشة عبر `@reih/ui/screens`.

## 4. الخادم (`apps/api`)

الخادم «modular monolith»: تطبيق واحد يعمل كعملية واحدة، مقسّم إلى مجالات (areas) لكل منها جداولها وحدودها. والملفات مرتّبة بطبقات على طريقة Laravel: لكل طبقة مجلد، وداخله مجلد لكل مجال، مثل `controllers/contacts/` و`services/contacts/`.

| المسار                 | محتواه                                                                          |
| ---------------------- | ------------------------------------------------------------------------------- |
| `src/main.ts`          | نقطة البداية: يفحص متغيرات البيئة ثم يشغّل التطبيق                              |
| `src/controllers/`     | المتحكمات: استقبال طلب HTTP والتحقق منه ثم استدعاء الخدمة، دون منطق عمل         |
| `src/middleware/`      | الحُرّاس، وملف الجلسة، وحدود المحاولات، و`@Roles` و`@Public`، وشكل الأخطاء الموحّد |
| `src/services/`        | الخدمات: تنفيذ حالة الاستخدام خطوة خطوة، والمعاملات (transactions)              |
| `src/repositories/`    | المستودعات (repositories): استعلامات SQL على جداول المجال                       |
| `src/models/`          | تعريف الجداول بـ Drizzle: ملف `*.model.ts` لكل جدول في `admin` و`content`، ولكل مجموعة جداول صغيرة في غيرهما |
| `src/policies/`        | قواعد العمل بـ TypeScript خالص، دون NestJS أو Drizzle، فتُختبر بسرعة ودون قاعدة بيانات |
| `src/events/`          | الأحداث بين المجالات وناقلها                                                    |
| `src/listeners/`       | ما يستجيب لهذه الأحداث، مثل إنهاء جلسات وكالة موقوفة                            |
| `src/mail/`            | إرسال البريد وقوالبه                                                            |
| `src/config/`          | فحص متغيرات البيئة عند التشغيل                                                  |
| `src/providers/`       | كل ملفات `*.module.ts` في NestJS، ومنها `app.module.ts` الذي يجمعها               |
| `src/support/`         | بنية تحتية لا تعرف شيئًا عن المجالات (التفاصيل في 4.4)                          |
| `src/console/`         | أوامر البيانات الأولية (seed) وأوامر تجهيز اختبارات e2e                          |
| `src/database/`        | `migrations/` ملفات ترحيل قاعدة البيانات بالترتيب، و`seeders/` البيانات الأولية لكل مجال |
| `tests/`               | `unit/<area>/` لاختبارات الوحدة، و`feature/<area>/` للـ API والتكامل على قاعدة حقيقية داخل حاوية، و`support/` |

### 4.1 المجالات

كل جدول يملكه مجال واحد، في `src/models/<area>/`، وهو وحده الذي يكتب فيه. ولكل مجال ملف في `docs/areas/<area>.md` يشرح غرضه وجداوله ومساراته وما يستدعيه من غيره، ويتتبّع طلبًا واحدًا عبر ملفاته.

| المجال      | مسؤوليته                                                              | الحالة            |
| ----------- | --------------------------------------------------------------------- | ----------------- |
| `auth`      | المستخدمون والجلسات والدعوات وكلمات المرور والصلاحيات                 | مبني              |
| `agency`    | الوكالات وهويتها البصرية وأعضاؤها                                     | مبني              |
| `admin`     | العملات وأسعار الصرف والإعدادات والقوائم المرجعية                     | مبني              |
| `content`   | المطوّرون والمناطق والمشاريع والوحدات السكنية والوسائط وخطط الدفع     | مبني              |
| `explore`   | بيانات الخريطة والبحث والفلاتر. لا يملك جداول                         | مبني              |
| `projects`  | بطاقة المشروع وقائمة الوحدات وبطاقة الوحدة. لا يملك جداول            | مبني              |
| `contacts`  | إظهار أرقام مسؤول المبيعات وتسجيل كل إظهار                            | مبني              |
| `catalog`   | الكتالوجات وعناصرها وإصداراتها، وإرسال مهام PDF إلى `pdf-worker`      | مبني              |
| `favorites` | المفضلة                                                               | مخطط الجداول فقط  |
| `audit`     | جدول `audit_logs`                                                     | مخطط الجدول فقط   |

أسماء الملفات والأصناف لم تتغير مع النقل: مجال `auth` مثلًا يُجمع في `providers/identity.module.ts` بالصنف `IdentityModule`.

### 4.2 الطبقات

أين الـ View في MVC؟ الخادم يعيد JSON فقط، فالعرض في الواجهة: شاشات React في `packages/ui/src/views/`.

الاتجاه واحد دائمًا:

</div>

```text
controllers/  ->  services/  ->  repositories/  ->  models/
      |               |                |
      +---------------+----------------+---->  policies/
```

<div dir="rtl">

- لا تستورد طبقةٌ الطبقةَ التي فوقها.
- لا يستورد `models/<area>/` إلا `repositories/<area>/` وملف البيانات الأولية للمجال نفسه، فلا يكتب أحد في جداول غيره.
- لا يصل المتحكم إلى البيانات إلا عبر خدمة، ويستعمل من القواعد `policies/` فقط، مثل حدود المحاولات.
- لا يوجد مجلد `dto/`، لأن شكل الطلب والجواب معرّف بمخططات zod في `packages/contracts`.

ولاحقة اسم الملف تدل على دوره: `*.controller.ts` و`*.service.ts` و`*.repository.ts` و`*.model.ts` و`*.policy.ts` و`*.seeder.ts` و`*.module.ts`.

مثال من مجال `contacts`:

- `controllers/contacts/contact.controller.ts` يستقبل `POST /contacts/:contactId/reveal` ويطبّق حد المحاولات.
- `services/contacts/reveal-contact.service.ts` يجمع المعلومات، ويسجّل الإظهار، ثم يعيد الأرقام.
- `policies/contacts/reveal.policy.ts` يقرر: هل الوكالة نشطة؟ وهل المسؤول متاح لهذا المشروع؟
- `repositories/contacts/contact-reveal.repository.ts` يكتب السطر في جدول `contact_reveals`.
- `models/contacts/contact-reveal.model.ts` يعرّف الجدول.

### 4.3 كيف تتعامل المجالات مع بعضها

1. **عبر `services/<area>/index.ts` فقط.** مثلًا يقرأ `explore` المشاريع من `ProjectReadModel` الذي يصدّره `services/content/index.ts`، ولا يلمس جداول `content`. وهو خدمة قراءة، فملفه في `services/` رغم كلمة Model في اسمه.
2. **عبر الأحداث** في `src/events`. مثلًا ينشر إيقاف وكالة الحدث `AgencySuspended`، فيُنهي `listeners/session-termination.listener.ts` جلسات أعضائها.
3. **عبر المنافذ (ports)** عندما يسبب الاستيراد المباشر دورة. يعلن `auth` و`content` ما يحتاجانه في `services/auth/ports.ts` و`services/content/ports.ts`، ويُربط التنفيذ في `providers/identity-ports.module.ts` و`providers/content-ports.module.ts`.

الاستيراد يسير في اتجاه واحد:

</div>

```text
explore, projects  ->  content, admin
contacts           ->  content, agency
catalog            ->  content, admin, agency, auth
content            ->  admin
admin              ->  agency, auth
agency             ->  auth
auth               ->  (no area)
```

<div dir="rtl">

هذه الحدود ليست اتفاقًا شفهيًا: يفحص `eslint-plugin-boundaries` اتجاه الطبقات وملكية الجداول والحدود بين المجالات في `apps/api/eslint.config.mjs`، ويفحص `tests/unit/architecture/area-graph.test.ts` أن الرسم بين المجالات بلا دورة وفي الاتجاه أعلاه. وأي مخالفة توقف البناء في CI.

### 4.4 البنية التحتية (`src/support/`)

| المجلد         | دوره                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------- |
| `database`     | الاتصال بقاعدة البيانات، و`withUser` لتسجيل صاحب التغيير، و`withSnapshot` لقراءة متّسقة   |
| `http`         | التحقق بـ zod، وأمان السجلات، وقراءة الملفات المرفوعة                                     |
| `files`        | حفظ الملفات، وفحص نوعها الحقيقي، وتنظيف SVG، والروابط الموقّعة قصيرة العمر                |
| `localization` | اختيار الاسم حسب اللغة، والتحويلات، واليوم بتوقيت سوريا                                |
| `queue`        | Redis وطابور توليد PDF                                                                    |
| `security`     | تشفير كلمة المرور بـ Argon2id                                                             |

ولا يستورد `support/` أي مجال، ولا `middleware/` ولا `providers/`.

## 5. الواجهة (`packages/ui`)

| المسار                | محتواه                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `src/api/`            | `client.ts` هو الطريق الوحيد إلى الـ API: يضيف رمز CSRF واللغة ويوحّد الأخطاء              |
| `src/views/account/`  | شاشات الحساب: الدخول والتفعيل واستعادة كلمة المرور والملف الشخصي                          |
| `src/views/agency/`   | إعدادات الوكالة                                                                           |
| `src/views/admin/`    | شاشات مدير المنصة                                                                         |
| `src/views/content/`  | شاشات مدخل البيانات: المشاريع والوحدات والوسائط وخطط الدفع                                |
| `src/views/explore/`  | الخريطة والبحث والفلاتر                                                                   |
| `src/views/project/`  | لوحة المشروع وقائمة وحداته وبطاقة الوحدة وإظهار الأرقام                                   |
| `src/views/catalog/`  | مكتبة الكتالوجات ومنشئ الكتالوج والإعدادات والإصدارات، وزر «أضف إلى الكتالوج»              |
| `src/components/`     | المكوّنات المشتركة: `shell.tsx` (إطار الصفحة و`AuthGate` وتبديل اللغة) و`data-table.tsx` و`dialog.tsx` و`tabs.tsx` و`popover.tsx` و`forms.tsx` |
| `src/hooks/`          | خطافات React التي تطلب البيانات، مثل `use-project-card.ts` و`use-reveals.ts` و`use-catalogs.ts` |
| `src/view-models/`    | المنطق الخالص للشاشات في ملفات `*-model.ts`، مع اختباراتها                                |
| `src/map/`            | تحميل MapLibre ومصدر الخرائط                                                              |
| `src/utils/`          | أدوات صغيرة: الأرقام العشرية والتنسيق والأرقام اللاتينية وإعداد التطبيقين                 |
| `src/styles/`         | `styles.css` ورموز التصميم                                                                |

نمط متكرر: ملف `view-models/*-model.ts` يحوي المنطق الخالص وله اختبارات وحدة، وشاشة `*.tsx` في `views/` تعرضه. مثلًا `view-models/explore-model.ts` مع `views/explore/map-explorer.tsx`.

وتفحص `packages/ui/eslint.config.mjs` اتجاه الاستيراد بين هذه المجلدات: لا يستورد أحد من `views/` سواها، ولا يستورد `view-models/` من React ولا من `hooks/`.

## 6. رحلة ستة طلبات

هذه الرحلات مختصرة. والطلبات 6.4 و6.5 و6.6 مشروحة خطوة خطوة، مع الأخطاء وقرارات المناقشة، في [ثلاثة طلبات من الضغطة إلى قاعدة البيانات](guide/request-paths-ar.md).

البداية واحدة في كل الرحلات: ترسل الشاشة الطلب عبر `packages/ui/src/api/client.ts`، ثم يوجّه `Caddyfile` كل ما يبدأ بـ `/api/` إلى الخادم، ثم تعمل الحُرّاس في `apps/api/src/middleware/guards.ts` بالترتيب: الجلسة، ثم رمز CSRF للطلبات التي تغيّر البيانات، ثم الدور. لذلك تبدأ خطوات الخادم أدناه بعد الحُرّاس.

مسارات الواجهة أدناه تبدأ من `packages/ui/src/`، ومسارات الخادم تبدأ من `apps/api/src/`.

### 6.1 تسجيل الدخول

`POST /api/v1/auth/login`

1. `views/account/login.tsx` يفحص النموذج بمخطط zod ويرسل البريد وكلمة المرور.
2. المسار معلن `@Public()`، فلا تُطلب جلسة، ويُفحص رمز CSRF فقط.
3. `controllers/auth/auth.controller.ts` يطبّق حدود المحاولات من `policies/auth/rate-limits.policy.ts`، ثم يستدعي الخدمة.
4. `services/auth/auth.service.ts` يطلب المستخدم من `repositories/auth/user.repository.ts`.
5. `policies/auth/login.policy.ts` يقرر هل الحساب مقفل، و`support/security/password-hasher.ts` يفحص كلمة المرور.
6. إذا كان المستخدم عضوًا في وكالة، تُسأل `agency` عبر المنفذ في `services/auth/ports.ts`: هل الوكالة نشطة؟ وكل رفض له الجواب نفسه، فلا يُعرف السبب.
7. `services/auth/session.service.ts` ينشئ الجلسة عبر `repositories/auth/session.repository.ts`، ولا يُخزَّن من رمزها إلا بصمته (SHA-256).
8. يضع المتحكم ملف تعريف الارتباط `reih_session`، وتنتقل الشاشة إلى الصفحة الرئيسية للمستخدم.

### 6.2 الخريطة مع فلتر

`GET /api/v1/map/projects`

1. يختار الوسيط فلترًا في `views/explore/filter-bar.tsx`، فتتغيّر الفلاتر في `views/explore/map-explorer.tsx`.
2. `view-models/explore-model.ts` يحوّل الفلاتر إلى معاملات في العنوان، وتُرسل مع حدود الخريطة الظاهرة.
3. `controllers/explore/explore.controller.ts` يتحقق من المعاملات بمخطط zod من `packages/contracts/src/explore.ts`.
4. إذا كُتب السعر بعملة أخرى، يطلب `services/explore/explore.service.ts` آخر سعر صرف من `services/admin/rates-reader.service.ts`.
5. `policies/explore/criteria.policy.ts` يحوّل السعر إلى الليرة السورية، والمساحة بالمتر المربع كما هي.
6. تطلب الخدمة المشاريع من `services/content/project-read-model.service.ts`.
7. `repositories/content/project-read.repository.ts` ينفّذ استعلام PostGIS على المشاريع المنشورة فقط.
8. يعود الجواب بصيغة GeoJSON، فتفحصه الواجهة بالمخطط نفسه، ثم يرسم `views/explore/explore-map.tsx` العلامات.

### 6.3 فتح بطاقة مشروع

`GET /api/v1/projects/:projectId`

1. يضغط الوسيط علامة في `views/explore/explore-map.tsx`، فتفتح `views/explore/map-explorer.tsx` اللوحة `views/project/project-panel.tsx`.
2. `hooks/use-project-card.ts` يطلب البطاقة بلغة المستخدم وعملته.
3. `controllers/projects/project-query.controller.ts` يتحقق من الرقم والمعاملات.
4. `services/projects/project-query.service.ts` يفتح لقطة قراءة واحدة (`withSnapshot`)، فتعرض البطاقة كلها حالة واحدة من القاعدة.
5. يقرأ داخلها المشروع ووحداته ووسائطه وخططه من `services/content/project-read-model.service.ts`، ومسؤولي المبيعات دون أرقامهم من `services/content/sales-contact-reader.service.ts`.
6. ويقرأ الأسماء وسعر الصرف والإعدادات من `services/admin/reference-data-reader.service.ts` و`services/admin/rates-reader.service.ts` و`services/admin/settings-reader.service.ts`.
7. `support/localization/display.ts` يجهّز الأسعار والمساحات للعرض، و`byListOrder` من `services/admin/index.ts` يرتّب القوائم.
8. توقّع الخدمة روابط الصور والمستندات بـ `support/files/signed-urls.ts`، ثم تعرض اللوحة البطاقة في تبويباتها.

المشروع غير المنشور والمشروع غير الموجود لهما الجواب نفسه: 404.

### 6.4 إظهار أرقام مسؤول المبيعات

`POST /api/v1/contacts/:contactId/reveal`

1. يضغط الوسيط زر الإظهار في `views/project/seller-section.tsx`، فيرسل `hooks/use-reveals.ts` الطلب. والضغط المزدوج يرسل طلبًا واحدًا.
2. `controllers/contacts/contact.controller.ts` يطبّق الحد من `policies/contacts/rate-limits.policy.ts`: عشرون محاولة لكل مستخدم في 15 دقيقة.
3. `services/contacts/reveal-contact.service.ts` يسأل `services/agency/agency.service.ts`: هل الوكالة نشطة؟ ويطلب المسؤول من `services/content/sales-contact-reader.service.ts`.
4. `policies/contacts/reveal.policy.ts` يقرر السماح أو الرفض. والرفض لا يكتب سطرًا.
5. `repositories/contacts/contact-reveal.repository.ts` يسجّل الإظهار في `contact_reveals` أولًا. فإن تعذّر التسجيل فشل الطلب ولم يخرج أي رقم.
6. تعود الأرقام إلى الشاشة، وتبقى في ذاكرة المكوّن فقط، فتختفي عند إغلاق البطاقة.

### 6.5 مدخل البيانات ينشر مشروعًا

`POST /api/v1/content/projects/:id/publish`

1. يضغط مدخل البيانات زر النشر في `views/content/project-status.tsx`.
2. `controllers/content/projects.controller.ts` يتحقق من الرقم ويستدعي الخدمة.
3. `services/content/project-publishing.service.ts` يفتح معاملة ويقفل صف المشروع عبر `repositories/content/project.repository.ts`.
4. `services/content/publish-gate.service.ts` يجمع المعلومات، و`policies/content/project.policy.ts` يعيد قائمة النواقص.
5. إن وُجد نقص، يكون الجواب 422 بالرمز `PUBLISH_BLOCKED` مع القائمة ولا يتغيّر شيء. ويعرضها `views/content/project-status.tsx`، ويحدد `view-models/publish-blockers-model.ts` مكان إصلاح كل نقص.
6. وإلا تصبح حالة المشروع منشورًا، وبعد اكتمال المعاملة يُنشر الحدث `ProjectPublished` عبر `events/event-bus.ts`. لا أحد يستمع إليه حتى الآن.
7. `hooks/use-project-updated.ts` يحدّث المشروع والقوائم في الشاشة. ومن هذه اللحظة يراه الوسطاء، لأن `ProjectReadModel` يقرأ المنشور فقط.

### 6.6 الوسيط يولّد كتالوج PDF

`POST /api/v1/catalogs/:catalogId/generate`

1. يضغط الوسيط «إنشاء PDF» في `views/catalog/catalog-versions.tsx`، فيرسل `hooks/use-catalogs.ts` الطلب.
2. `controllers/catalog/catalog.controller.ts` يتحقق من الرقم، ويجيب في النهاية بالرمز 202.
3. `services/catalog/catalog.service.ts` يقرأ الكتالوج ومشاريعه المنشورة وآخر سعر صرف في لقطة قراءة واحدة (`withSnapshot`)، ثم هوية الوكالة وبيانات الوسيط. وكتالوج مستخدم آخر جوابه 404.
4. `policies/catalog/snapshot.policy.ts` يبني اللقطة المجمّدة: ما سيُطبع فقط، دون الملاحظات الداخلية والأقسام المخفية.
5. في معاملة ثانية يقفل `repositories/catalog/catalog.repository.ts` صف الكتالوج، ويرفض إصدارًا ثانيًا ما دام أحدها يعمل (409 `GENERATION_IN_PROGRESS`)، ويحفظ الإصدار `queued` مع اللقطة وسعر الصرف المستعمل.
6. بعد اكتمال المعاملة يضيف `support/queue/catalog-pdf.queue.ts` مهمة فيها رقم الإصدار فقط. وإن رفضها Redis صار الإصدار `failed` وكان الجواب 503.
7. يأخذ `apps/pdf-worker` المهمة، فيرسم الصفحة من اللقطة وحدها، ويحفظ الملف في `catalog-pdfs/`، ويجعل الإصدار `ready`. والمحاولة الفاشلة تُعاد حتى ثلاث مرات.
8. تقرأ الشاشة الإصدار كل ثانيتين حتى ينتهي، ثم ينزَّل الملف برابط موقّع قصير العمر عبر `controllers/files/files.controller.ts`.

## 7. قاعدة البيانات

- PostgreSQL 16 مع PostGIS، والتصميم المرجعي في `docs/design/schema.sql` (36 جدولًا).
- كل مجال يعرّف جداوله في `src/models/<area>/*.model.ts`، ويقرأها `apps/api/drizzle.config.ts` من هذا المكان فقط. والجدول الذي لا يجده يبدو محذوفًا، فيكتب له ترحيلًا يحذفه.
- أي تغيير يكون بملف ترحيل جديد في `apps/api/src/database/migrations/`، ولا يُعدَّل ملف طُبِّق من قبل.
- بعض القواعد محمية داخل القاعدة نفسها في `0002_business_rules.sql`: مجموع خطة الدفع 100%، وسجل الوحدات لا يُعدَّل ولا يُحذف، وكل تغيير في سعر الوحدة أو حالتها يُسجَّل تلقائيًا.

## 8. قواعد تظهر في كل الكود

- **المال:** الأسعار بالليرة السورية (SYP) كنص عشري أو `decimal.js`، دون حساب float. والسعر المحوّل للعرض فقط، ومعه دائمًا السعر بالليرة السورية.
- **المساحات:** بالمتر المربع فقط، في التخزين والعرض، ولا توجد وحدة أخرى.
- **الوقت:** يُخزَّن بتوقيت UTC ويُعرض بتوقيت سوريا (Asia/Damascus، أي UTC+3 طوال السنة).
- **اللغة:** لا نص ثابت داخل الشاشات، وكل النصوص في `packages/i18n`. والاسم الناقص يُعرض باللغة الأخرى. وتفتح الواجهة بالعربية في الزيارة الأولى، ثم تُحفظ لغة المستخدم.
- **السوق:** كل قيمة تتبع السوق في ملف واحد، `packages/contracts/src/market.ts`: الدولة والتوقيت وحدود سوريا وبداية الخريطة على دمشق والعملة واللغة. والمناطق مستويان: محافظة ثم حي.
- **الصلاحيات:** كل مسار يعلن `@Roles(...)` أو `@Public()`.
- **أرقام مسؤولي المبيعات:** لا تصل إلى الوسيط إلا من `POST /contacts/:id/reveal`.

## 9. الاختبارات

| النوع           | المكان                                                     | الأداة                     |
| --------------- | ---------------------------------------------------------- | -------------------------- |
| وحدة في الخادم  | `apps/api/tests/unit/<area>/`                              | Vitest                     |
| API وتكامل      | `apps/api/tests/feature/<area>/`                           | Supertest وTestcontainers  |
| وحدة في الحزم   | بجانب الملف: `*.test.ts`                                   | Vitest                     |
| النظام كاملًا   | `apps/e2e/tests/`                                          | Playwright                 |
| لقطات ومراجعة لوحة المفاتيح | `apps/e2e/screens/`                            | Playwright                 |
| الأداء          | `perf/`                                                    | k6                         |

تحمل الاختبارات رقم المتطلب في اسمها، مثل `FR-CNT-01`، فالبحث عن الرقم يوصلك إلى الاختبار والكود معًا.

## 10. أين أبحث؟

| أريد أن…                  | أبدأ من                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| أفهم مجالًا في الخادم     | `docs/areas/<area>.md`                                                                       |
| أغيّر نصًا في الواجهة     | `packages/i18n/src/messages/ar.json` و`en.json`                                              |
| أعدّل شاشة                | `packages/ui/src/views/`                                                                     |
| أغيّر شكل طلب أو جواب     | `packages/contracts/src/`                                                                    |
| أعدّل مسارًا أو صلاحيته   | `apps/api/src/controllers/<area>/`                                                           |
| أعدّل خطوات حالة استخدام  | `apps/api/src/services/<area>/`                                                              |
| أعدّل قاعدة عمل           | `apps/api/src/policies/<area>/`                                                              |
| أعدّل استعلامًا           | `apps/api/src/repositories/<area>/`                                                          |
| أعدّل جدولًا              | `apps/api/src/models/<area>/`، ثم `pnpm db:generate`                                         |
| أضيف صفحة جديدة           | شاشة في `packages/ui/src/views/`، ثم `page.tsx` في التطبيق، ثم رابط في `packages/ui/src/utils/app-config.ts` |
| أفهم سبب قرار             | `docs/decisions.md`                                                                          |
| أعرف ما أُنجز             | `docs/progress.md`                                                                           |

خطوات التشغيل المحلي والأوامر في `README.md`.

</div>
