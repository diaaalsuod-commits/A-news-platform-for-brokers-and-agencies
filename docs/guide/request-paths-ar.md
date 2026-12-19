<div dir="rtl">

# ثلاثة طلبات من الضغطة إلى قاعدة البيانات

يتتبّع هذا الملف ثلاثة طلبات حقيقية في REIH خطوة خطوة، من ضغطة المستخدم في المتصفح إلى قاعدة البيانات ثم العودة. كُتب من الكود نفسه كما هو في 19 ديسمبر 2026، بعد انتهاء Phase S.

- [المسار أ: إظهار أرقام مسؤول المبيعات](#path-a)
- [المسار ب: نشر مشروع](#path-b)
- [المسار ج: توليد كتالوج PDF](#path-c)

اقرأ قبله [هيكلية الكود](../code-structure-ar.md) لمعرفة الطبقات، وارجع إلى [مسرد المصطلحات](glossary-ar.md) عند أي مصطلح غير واضح.

**كيف تقرأ كل خطوة؟** لكل خطوة خمسة بنود: الملف والدالة، والطبقة، وماذا تفعل، ولماذا مكانها هناك، وماذا يحدث عند الفشل. وكل المسارات تبدأ من جذر المستودع.

## 0. ما تشترك فيه المسارات الثلاثة

كل طلب من الواجهة يمر بهذه المراحل قبل أن يصل إلى المتحكم. لذلك تُشرح هنا مرة واحدة، وتُذكر في المسارات باسم «المراحل المشتركة».

</div>

```mermaid
flowchart LR
  UI["الشاشة"] --> C["ApiClient"]
  C --> K["Caddy"]
  K --> G1["AuthGuard"]
  G1 --> G2["CsrfGuard"]
  G2 --> G3["RolesGuard"]
  G3 --> R["RateLimitGuard<br/>إن وُجد على المسار"]
  R --> Z["ZodValidationPipe"]
  Z --> CT["المتحكم"]
```

<div dir="rtl">

| المرحلة | الملف | ماذا تفعل | عند الفشل |
| --- | --- | --- | --- |
| `ApiClient` | `packages/ui/src/api/client.ts` | الطريق الوحيد من الواجهة إلى الـ API. يرسل ملفات تعريف الارتباط، ويضيف اللغة في `Accept-Language` ورمز CSRF في الترويسة `x-csrf-token`، ويحوّل كل فشل إلى `ApiError` | انقطاع الاتصال: `NETWORK_ERROR` من العميل نفسه، دون رمز HTTP |
| Caddy | `Caddyfile` | يوجّه كل ما يبدأ بـ `/api/` إلى الخادم، والباقي إلى تطبيق الويب | إذا كان الخادم متوقفًا يعيد Caddy الرمز 502، وتعرض الواجهة رسالة «الخدمة غير متاحة» |
| `AuthGuard` | `apps/api/src/middleware/guards.ts` | يقرأ ملف `reih_session` ويطلب الجلسة من `SessionService` | ‏401 `UNAUTHORIZED`، فتنقل الواجهة المستخدم إلى صفحة الدخول |
| `CsrfGuard` | `apps/api/src/middleware/guards.ts` | للطلبات POST وPUT وPATCH وDELETE: يقارن الترويسة بملف تعريف الارتباط | ‏403 `CSRF_TOKEN_INVALID`، فيطلب `ApiClient` رمزًا جديدًا ويعيد المحاولة مرة واحدة |
| `RolesGuard` | `apps/api/src/middleware/guards.ts` | يقارن دور المستخدم بما أعلنه المسار في `@Roles(...)` | ‏403 `FORBIDDEN`. والمسار الذي نسي إعلان الدور مرفوض أيضًا |
| `ZodValidationPipe` | `apps/api/src/support/http/zod-validation.pipe.ts` | يتحقق من الرقم والجسم بمخطط من `packages/contracts` | ‏400 `VALIDATION_FAILED` مع الحقول المرفوضة في `details.issues` |
| `HttpExceptionFilter` | `apps/api/src/middleware/http-exception.filter.ts` | يعطي كل خطأ الشكل نفسه `{ error: { code, message, details } }` بلغة المستخدم، ويسجّل كل 403 | أي خطأ غير متوقع: 500 `INTERNAL_ERROR`. التفاصيل في سجل الخادم فقط |

ترتيب الحُرّاس الثلاثة مسجّل في `apps/api/src/providers/identity.module.ts`، والمرشّح مسجّل في `apps/api/src/providers/http.module.ts`.

<a id="path-a"></a>

## المسار أ: إظهار أرقام مسؤول المبيعات

**المتطلبات:** FR-CNT-01 وFR-CNT-03 وBR-10. **الطلب:** `POST /api/v1/contacts/:contactId/reveal`، وجسمه `{ projectId }`. **من يستعمله:** الوسيط ومسؤول الوكالة.

**الفكرة في جملة:** بطاقة المشروع لا تحوي أي رقم، والرقم يخرج من الخادم في جواب واحد فقط، وبعد أن يُسجَّل الإظهار.

</div>

```mermaid
sequenceDiagram
  actor B as الوسيط
  participant UI as الشاشة والخطاف
  participant C as ContactController
  participant S as RevealContactService
  participant X as agency و content
  participant P as reveal.policy
  participant DB as contact_reveals
  B->>UI: يضغط إظهار الرقم
  UI->>C: POST /contacts/:id/reveal
  Note over C: الحراس ثم حد المحاولات ثم zod
  C->>S: reveal(user, contactId, projectId)
  S->>X: هل الوكالة نشطة؟ وهل المسؤول متاح؟
  X-->>S: الحقائق
  S->>P: refusalOf(facts)
  alt مرفوض
    P-->>S: سبب الرفض
    S-->>UI: 403 دون كتابة أي سطر
  else مسموح
    S->>DB: إدراج سطر الإظهار
    DB-->>S: وقت الإظهار
    S-->>UI: 200 مع الأرقام
  end
```

<div dir="rtl">

### أ-1. الضغطة على الزر

- **الملف:** `packages/ui/src/views/project/seller-section.tsx`، `SellerSection` و`Contact`
- **الطبقة:** `views` في الواجهة
- **ماذا تفعل:** تعرض اسم المسؤول ولغاته ونقاطًا ثابتة مكان الرقم. عند الضغط تستدعي `onReveal`.
- **لماذا هنا:** الشاشة تعرض وتستقبل الضغط فقط، ولا تعرف عنوان الـ API ولا قواعد الرفض.
- **عند الفشل:** تعرض الرسالة المترجمة في عنصر `role="alert"`. إذا كان الرفض نهائيًا اختفى الزر، وإلا بقي ليحاول الوسيط من جديد.

### أ-2. الخطاف يرسل الطلب

- **الملف:** `packages/ui/src/hooks/use-reveals.ts`، `useReveals`
- **الطبقة:** `hooks` في الواجهة
- **ماذا تفعل:** ترسل `POST` عبر `ApiClient`، وتحفظ الجواب في حالة المكوّن فقط. والضغط المزدوج يرسل طلبًا واحدًا، لأن `running` يتذكر الطلب الجاري.
- **لماذا هنا:** تستعمله شاشتان: لوحة المشروع وقائمة الوحدات. والأرقام لا توضع في ذاكرة TanStack Query ولا في `sessionStorage`، فتختفي عند إغلاق البطاقة.
- **عند الفشل:** تسأل `refusalOf` في `packages/ui/src/view-models/project-model.ts`: هل الرفض يخص الوكالة كلها، أم هذا المسؤول، أم يمكن تكرار المحاولة؟

### أ-3. المراحل المشتركة

- **الملف:** `apps/api/src/middleware/guards.ts`، `AuthGuard` و`CsrfGuard` و`RolesGuard`
- **الطبقة:** `middleware`
- **ماذا تفعل:** الجلسة، ثم رمز CSRF، ثم الدور. المسموح هنا `broker` و`agency_admin`.
- **لماذا هنا:** هذا الفحص واحد لكل المسارات، فلو كُتب في كل متحكم لأمكن نسيانه.
- **عند الفشل:** ‏401 `UNAUTHORIZED`، أو 403 `CSRF_TOKEN_INVALID`، أو 403 `FORBIDDEN`.

### أ-4. حد المحاولات

- **الملف:** `apps/api/src/middleware/rate-limit.ts`، `RateLimitGuard`
- **الطبقة:** `middleware`، والأرقام من `apps/api/src/policies/contacts/rate-limits.policy.ts`
- **ماذا تفعل:** تعدّ محاولات المستخدم في Redis: عشرون محاولة كل 15 دقيقة. وتُحسب المحاولة ولو رُفضت لاحقًا، لأن العدّ يسبق المتحكم.
- **لماذا هنا:** العدّ آلية عامة لأي مسار، أما الرقم 20 فقرار عمل، فمكانه `policies`.
- **عند الفشل:** ‏429 `TOO_MANY_REQUESTS` مع الترويسة `Retry-After`. وإذا تعطل Redis فالجواب 503 `SERVICE_UNAVAILABLE` ولا يُكشف رقم، لأن المسار اختار `whenRedisDown: 'reject'`.

### أ-5. المتحكم

- **الملف:** `apps/api/src/controllers/contacts/contact.controller.ts`، `ContactController` و`reveal`
- **الطبقة:** `controllers`
- **ماذا تفعل:** يتحقق من `contactId` ومن الجسم، ثم يستدعي الخدمة. ويضع `Cache-Control: no-store` على الجواب.
- **لماذا هنا:** هذه كلها أمور HTTP. ولا يحوي المتحكم أي شرط عمل.
- **عند الفشل:** ‏400 `VALIDATION_FAILED`. والمخطط `revealContactRequestSchema` في `packages/contracts/src/contact.ts` صارم (`strict`)، فالجسم الذي يذكر وكالة مرفوض: المستخدم ووكالته من الجلسة دائمًا.

### أ-6. الخدمة تجمع الحقائق

- **الملف:** `apps/api/src/services/contacts/reveal-contact.service.ts`، `RevealContactService` و`reveal`
- **الطبقة:** `services`
- **ماذا تفعل:** تسأل مجالين آخرين عبر واجهتيهما العامتين:
  - `isActive` في `apps/api/src/services/agency/agency.service.ts`: هل الوكالة نشطة الآن؟
  - `findForProject` في `apps/api/src/services/content/sales-contact-reader.service.ts`: المسؤول مع أرقامه، إن كان نشطًا ومُسندًا إلى مشروع منشور. والاستعلام نفسه `findVisible` في `apps/api/src/repositories/content/sales-contact.repository.ts`.
- **لماذا هنا:** ترتيب الخطوات هو حالة الاستخدام UC-02.8. ومجال `contacts` لا يقرأ جداول `agency` ولا `content` مباشرة، لأنه لا يملكها.
- **عند الفشل:** إذا تعطلت القاعدة: 500 `INTERNAL_ERROR`.

### أ-7. القاعدة تقرر

- **الملف:** `apps/api/src/policies/contacts/reveal.policy.ts`، `refusalOf`
- **الطبقة:** `policies`
- **ماذا تفعل:** تأخذ حقيقتين (`agencyActive` و`contactAvailable`) وتعيد سبب الرفض أو `null`. ويُفحص شرط الوكالة أولًا.
- **لماذا هنا:** هذه هي BR-10 بكلمات TypeScript فقط، دون NestJS أو قاعدة بيانات، فتُختبر في أجزاء من الثانية.
- **عند الفشل:** ترمي الخدمة 403 `AGENCY_SUSPENDED` أو 403 `CONTACT_NOT_AVAILABLE`. ولا يُكتب سطر، لأن الرفض ليس إظهارًا.

### أ-8. التسجيل في القاعدة

- **الملف:** `apps/api/src/repositories/contacts/contact-reveal.repository.ts`، `ContactRevealRepository` و`add`
- **الطبقة:** `repositories`، والجدول في `apps/api/src/models/contacts/contact-reveal.model.ts`
- **ماذا تفعل:** يضيف سطرًا إلى `contact_reveals`: المستخدم والوكالة والمسؤول والمشروع، والوقت تضعه القاعدة.
- **لماذا هنا:** SQL في هذه الطبقة وحدها، و`contacts` هو المجال الوحيد الذي يكتب في هذا الجدول.
- **عند الفشل:** يفشل الطلب كله بـ 500 `INTERNAL_ERROR` ولا يخرج أي رقم، لأن الخدمة تنتظر الكتابة قبل أن تعيد الجواب.

### أ-9. العودة إلى الشاشة

- **الملف:** `packages/ui/src/views/project/seller-section.tsx`، `Numbers`
- **الطبقة:** `views` في الواجهة
- **ماذا تفعل:** يفحص `ApiClient` الجواب بالمخطط `revealedContactSchema`، ثم تظهر الأرقام مع أزرار الاتصال وواتساب والنسخ (FR-CNT-03).
- **لماذا هنا:** الأزرار عرض فقط، وتستعمل الرقم الذي عاد في هذا الجواب.
- **عند الفشل:** إذا منع المتصفح النسخ ظهرت رسالة تطلب النسخ يدويًا، ويبقى الرقم ظاهرًا.

### أ: الأخطاء في جدول

| الرمز | HTTP | متى | هل يبقى الزر؟ |
| --- | --- | --- | --- |
| `UNAUTHORIZED` | 401 | لا جلسة، أو انتهت | ينتقل إلى صفحة الدخول |
| `FORBIDDEN` | 403 | دور غير مسموح | نعم |
| `TOO_MANY_REQUESTS` | 429 | المحاولة 21 خلال 15 دقيقة | نعم، مع الوقت المتبقي |
| `SERVICE_UNAVAILABLE` | 503 | Redis متوقف | نعم |
| `VALIDATION_FAILED` | 400 | رقم أو جسم غير صالح | نعم |
| `AGENCY_SUSPENDED` | 403 | الوكالة موقوفة | لا، لكل المسؤولين |
| `CONTACT_NOT_AVAILABLE` | 403 | المسؤول غير نشط، أو غير مُسند، أو المشروع غير منشور | لا، لهذا المسؤول فقط |
| `INTERNAL_ERROR` | 500 | تعذّر التسجيل في القاعدة | نعم |

### أ: قرارات للشرح في المناقشة

1. **باب واحد للأرقام.** بطاقة المشروع تستعمل `listForProject` التي لا تقرأ أعمدة الأرقام أصلًا، فالحماية ليست إخفاءً في الواجهة. والاختبار `apps/api/tests/feature/contacts/contact-numbers-guard.e2e.test.ts` يستدعي كل مسار GET يصل إليه الوسيط، ويتأكد أن لا هاتف ولا واتساب ولا بريد لمسؤول مبيعات في أي جواب.
2. **التسجيل قبل الإرجاع.** لو عاد الرقم أولًا ثم فشل التسجيل، لخرج رقم بلا أثر. بالترتيب الحالي أسوأ احتمال هو سطر مسجّل لم يصل جوابه. وللسبب نفسه يرفض المسار العمل دون Redis.
3. **الوكالة تُفحص مرتين.** إيقاف الوكالة ينهي جلسات أعضائها عبر الحدث `AgencySuspended`، ومع ذلك تسأل الخدمة عن حالة الوكالة عند كل إظهار. فلو تأخر إنهاء الجلسة لا يخرج رقم.

**سؤال متوقع:** هل هذا هو الحد اليومي FR-CNT-02؟ لا. حد 20 كل 15 دقيقة حماية أمنية (NFR-08). أما الحد اليومي فمتطلب Should لم يُبنَ بعد، وقيمته `daily_reveal_limit` محفوظة في الإعدادات دون أن تُطبَّق.

<a id="path-b"></a>

## المسار ب: نشر مشروع

**المتطلبات:** FR-DAT-05 وBR-08 وBR-14. **الطلب:** `POST /api/v1/content/projects/:id/publish`، دون جسم. **من يستعمله:** مشغّل البيانات فقط.

**الفكرة في جملة:** لا يُنشر مشروع ناقص، وعند الرفض تعود كل النواقص دفعة واحدة، ومع كل نقص رابط إلى مكان إصلاحه.

</div>

```mermaid
flowchart TD
  A["زر النشر في project-status.tsx"] --> B["الحراس، ثم ProjectsController.publish"]
  B --> C["ProjectPublishingService: بداية المعاملة"]
  C --> D["lock: قفل صف المشروع FOR UPDATE"]
  D -->|"غير موجود"| E1["404 NOT_FOUND"]
  D --> F["transitionRefusal: هل تسمح الحالة؟"]
  F -->|"لا"| E2["409 PROJECT_ARCHIVED<br/>أو PROJECT_ALREADY_PUBLISHED"]
  F -->|"نعم"| G["PublishGate يجمع الحقائق<br/>publishBlockers يقرر"]
  G -->|"نواقص"| E3["422 PUBLISH_BLOCKED<br/>مع القائمة، ولا يتغير شيء"]
  G -->|"لا نقص"| H["setStatus published، ثم نهاية المعاملة"]
  H --> I["الحدث ProjectPublished"]
  I --> J["200 مع المشروع، وتتحدث الشاشة"]
  E3 --> K["نافذة قائمة النواقص"]
```

<div dir="rtl">

### ب-1. الضغطة على زر النشر

- **الملف:** `packages/ui/src/views/content/project-status.tsx`، `ProjectStatusActions`
- **الطبقة:** `views` في الواجهة
- **ماذا تفعل:** يظهر الزر للمسودة فقط. عند الضغط ترسل `POST` مباشرة دون نافذة تأكيد، لأن الخادم هو الذي يفحص. وهي جزء من الشاشة `ProjectEditorScreen` التي تعرضها `apps/ops-web/src/app/[locale]/projects/[id]/page.tsx`.
- **لماذا هنا:** الواجهة لا تكرر شروط النشر. لو كررتها لاختلفت النسختان مع الوقت.
- **عند الفشل:** إذا كان الخطأ `PUBLISH_BLOCKED` فتحت قائمة النواقص (الخطوة ب-9)، وإلا عرضت رسالة الخطأ.

### ب-2. المراحل المشتركة ثم المتحكم

- **الملف:** `apps/api/src/controllers/content/projects.controller.ts`، `ProjectsController` و`publish`
- **الطبقة:** `controllers`
- **ماذا تفعل:** يعلن الدور `data_operator` للمتحكم كله، ويتحقق من الرقم، ثم يستدعي `publish` في الخدمة، ثم يقرأ المشروع من جديد ويعيده.
- **لماذا هنا:** استقبال HTTP فقط. وقاعدة النشر ليست هنا.
- **عند الفشل:** ‏401 `UNAUTHORIZED`، أو 403 `CSRF_TOKEN_INVALID`، أو 403 `FORBIDDEN` (حتى لمسؤول المنصة)، أو 400 `VALIDATION_FAILED`.

### ب-3. الخدمة تفتح المعاملة وتقفل المشروع

- **الملف:** `apps/api/src/services/content/project-publishing.service.ts`، `ProjectPublishingService` و`publish` و`transition`
- **الطبقة:** `services`، والقفل `lock` في `apps/api/src/repositories/content/project.repository.ts`
- **ماذا تفعل:** كل ما يلي حتى الخطوة ب-6 يجري داخل معاملة واحدة، وصف المشروع مقفل `FOR UPDATE` من أولها.
- **لماذا هنا:** حدود المعاملة جزء من حالة الاستخدام UC-05.5. والقفل يضمن أن ما فُحص هو ما سيُنشر، فلا يعدّل أحد المشروع بين الفحص والنشر.
- **عند الفشل:** ‏404 `NOT_FOUND` إذا لم يوجد المشروع. وأي خطأ داخل المعاملة يلغيها كلها.

### ب-4. هل تسمح الحالة الحالية؟

- **الملف:** `apps/api/src/policies/content/project.policy.ts`، `transitionRefusal`
- **الطبقة:** `policies`
- **ماذا تفعل:** تقارن حالة المشروع بالانتقال المطلوب: `publish` أو `unpublish` أو `archive` أو `restore`.
- **لماذا هنا:** جدول الانتقالات قاعدة خالصة، تستعمله العمليات الأربع نفسها.
- **عند الفشل:** ‏409 `PROJECT_ARCHIVED` أو 409 `PROJECT_ALREADY_PUBLISHED`.

### ب-5. بوابة النشر تجمع الحقائق والقاعدة تقرر

- **الملف:** `apps/api/src/services/content/publish-gate.service.ts`، `PublishGate` و`blockersOf`
- **الطبقة:** `services`، والقرار في `publishBlockers` من `apps/api/src/policies/content/project.policy.ts`
- **ماذا تفعل:** تقرأ من القاعدة حالة المطوّر (مع قفل `FOR SHARE`) وعدد الصور المرخّصة، وتأخذ الباقي من الصف المقفل، ثم تمرر كل ذلك إلى القاعدة الخالصة التي تعيد قائمة رموز.
- **لماذا هنا:** القراءة تحتاج قاعدة بيانات فهي خدمة، والقرار لا يحتاجها فهو policy. وفُصلت البوابة عن خدمة النشر لأن تعديل المشروع والوسائط يستعملانها أيضًا.
- **عند الفشل:** ‏422 `PUBLISH_BLOCKED`، والقائمة في `details.blockers`، ولا يتغيّر أي شيء.

**قائمة النواقص كاملة،** بترتيب `publishBlockerValues` في `packages/contracts/src/content.ts`:

| الرمز | متى يظهر | أين يُصلَح | هل يحدث عبر الـ API؟ |
| --- | --- | --- | --- |
| `developer_missing` | لا مطوّر | تبويب التفاصيل | لا، العمود إلزامي |
| `developer_archived` | المطوّر مؤرشف | تبويب التفاصيل | نعم |
| `district_missing` | لا حي | تبويب التفاصيل | لا، العمود إلزامي |
| `location_missing` | لا موقع | تبويب التفاصيل | لا، العمود إلزامي |
| `location_outside_market` | الموقع خارج مستطيل سوريا | تبويب التفاصيل | نعم |
| `stage_missing` | لا مرحلة | تبويب التفاصيل | لا، العمود إلزامي |
| `expected_handover_missing` | لا تسليم متوقّع والمشروع ليس جاهزًا | تبويب التفاصيل | نعم |
| `licensed_image_missing` | لا صورة لها مصدر وترخيص | تبويب الوسائط | نعم |
| `verification_missing` | لم يُتحقَّق من المشروع قط | نافذة التحقق | نعم |

الرموز الأربعة التي «لا تحدث» باقية عمدًا كي تكون قاعدة FR-DAT-05 كاملة في مكان واحد، لا موزّعة بين الكود وقيود القاعدة.

### ب-6. تغيير الحالة

- **الملف:** `apps/api/src/repositories/content/project.repository.ts`، `setStatus`
- **الطبقة:** `repositories`، والجدول في `apps/api/src/models/content/project.model.ts`
- **ماذا تفعل:** تكتب في `projects` الحالة `published` ووقت النشر `published_at` ومن قام بالتغيير، ثم تنتهي المعاملة.
- **لماذا هنا:** `content` يملك جدول `projects`، وهذا المستودع مكان استعلاماته.
- **عند الفشل:** تُلغى المعاملة ويبقى المشروع مسودة: 500 `INTERNAL_ERROR`.

### ب-7. الحدث بعد اكتمال المعاملة

- **الملف:** `apps/api/src/events/event-bus.ts`، `EventBus` و`publish`
- **الطبقة:** `events`، والحدث `ProjectPublished` في `apps/api/src/events/domain-events.ts`
- **ماذا تفعل:** يعلن أن مشروعًا نُشر. لا يوجد مستمع لهذا الحدث حتى الآن.
- **لماذا هنا:** لو احتاج مجال آخر أن يتصرف عند النشر، يضيف مستمعًا في `listeners` دون أن يتغيّر `content`.
- **عند الفشل:** لا شيء اليوم. ولو أضيف مستمع وفشل، لعاد 500 والمشروع منشور فعلًا، لأن الحدث بعد المعاملة.

### ب-8. تحديث الشاشة

- **الملف:** `packages/ui/src/hooks/use-project-updated.ts`، `useProjectUpdated`
- **الطبقة:** `hooks` في الواجهة
- **ماذا تفعل:** تضع المشروع العائد في ذاكرة TanStack Query، وتعيد تحميل قائمتي المشاريع و«يحتاج تحققًا».
- **لماذا هنا:** تستعمله كل أزرار الحالة ونافذة التحقق.
- **عند الفشل:** إذا فشل تحميل قائمة، عرضت القائمة خطأها مع زر إعادة المحاولة، والنشر نفسه تمّ.

### ب-9. عرض النواقص

- **الملف:** `packages/ui/src/view-models/publish-blockers-model.ts`، `publishBlockersOf` و`PUBLISH_BLOCKER_FIX`
- **الطبقة:** `view-models` في الواجهة، والنافذة `PublishChecklistDialog` في `packages/ui/src/views/content/project-status.tsx`
- **ماذا تفعل:** تقرأ الرموز من الخطأ، وتعطي كل رمز مكان إصلاحه: تبويبًا في المشروع أو نافذة التحقق.
- **لماذا هنا:** منطق خالص بلا React، فله اختبار وحدة. ونوعه `Record<PublishBlocker, BlockerFix>`، فأي رمز جديد بلا مكان إصلاح يوقف `pnpm typecheck`.
- **عند الفشل:** إذا لم تعرف الواجهة أي رمز في القائمة، عرضت رسالة `PUBLISH_BLOCKED` العامة.

### ب-10. الوسيط يرى المشروع

- **الملف:** `apps/api/src/repositories/content/project-read.repository.ts`، `published`
- **الطبقة:** `repositories`، ويصل إليه غير `content` عبر `ProjectReadModel` في `apps/api/src/services/content/project-read-model.service.ts`
- **ماذا تفعل:** الخريطة والبحث والبطاقة والوحدات تشترط كلها `status = 'published'`، فيظهر المشروع في الطلب التالي (BR-08). والاستثناء الوحيد أسماء المشاريع وأرقام الوحدات في منشئ الكتالوج (`projectNames` و`unitNumbers`)، كي يبقى للعنصر اليتيم اسم يُعرض.
- **لماذا هنا:** الشرط مكتوب في مكان القراءة الوحيد، فلا تستطيع شاشة جديدة أن تنساه.
- **عند الفشل:** المشروع غير المنشور والمشروع غير الموجود لهما الجواب نفسه: 404 `NOT_FOUND`.

### ب: الأخطاء في جدول

| الرمز | HTTP | متى |
| --- | --- | --- |
| `UNAUTHORIZED` | 401 | لا جلسة |
| `FORBIDDEN` | 403 | أي دور غير مشغّل البيانات |
| `VALIDATION_FAILED` | 400 | رقم المشروع ليس UUID |
| `NOT_FOUND` | 404 | لا مشروع بهذا الرقم |
| `PROJECT_ARCHIVED` | 409 | المشروع مؤرشف |
| `PROJECT_ALREADY_PUBLISHED` | 409 | المشروع منشور |
| `PUBLISH_BLOCKED` | 422 | يوجد نقص واحد على الأقل |

### ب: قرارات للشرح في المناقشة

1. **كل النواقص مرة واحدة، وبرموز ثابتة.** لا تتوقف القاعدة عند أول نقص، فلا يكتشف المشغّل النواقص واحدًا بعد آخر. والخادم يعيد رمزًا لا جملة، والترجمة في `packages/i18n`.
2. **الفحص والنشر في معاملة واحدة مع أقفال.** المشروع `FOR UPDATE`، ثم مطوّره `FOR SHARE`، وبهذا الترتيب دائمًا. فلو أُرشف المطوّر في اللحظة نفسها انتظر أحد الطلبين الآخر، ولا ينتج مشروع منشور لمطوّر مؤرشف. والدليل في `apps/api/tests/feature/content/content-publish-race.e2e.test.ts`.
3. **المنشور يبقى صالحًا للنشر.** الفحص لا يجري عند النشر فقط: `assertStillPublishable` ترفض أي تعديل لاحق يصنع نقصًا، مثل حذف آخر صورة مرخّصة من مشروع منشور، بالرمز نفسه 422 `PUBLISH_BLOCKED`.

<a id="path-c"></a>

## المسار ج: توليد كتالوج PDF

**المتطلبات:** FR-CAT-04 وFR-CAT-05 وFR-CAT-06 وBR-11. **الطلب:** `POST /api/v1/catalogs/:catalogId/generate`، دون جسم. **من يستعمله:** صاحب الكتالوج وحده، وسيطًا كان أو مسؤول وكالة.

**الفكرة في جملة:** يجمّد الخادم كل ما سيُطبع في لقطة (snapshot) ويجيب فورًا، ثم ترسم عملية مستقلة ملف PDF من اللقطة وحدها.

</div>

```mermaid
sequenceDiagram
  actor B as الوسيط
  participant UI as الشاشة
  participant API as CatalogService
  participant DB as catalog_versions
  participant Q as Redis catalog-pdf
  participant W as pdf-worker
  participant F as FILES_DIR
  B->>UI: يضغط إنشاء PDF
  UI->>API: POST /catalogs/:id/generate
  API->>API: قراءة متسقة ثم buildSnapshot
  API->>DB: إصدار جديد queued مع اللقطة
  API->>Q: إضافة مهمة فيها رقم الإصدار فقط
  API-->>UI: 202 queued
  Q->>W: المهمة
  W->>DB: claim ثم generating
  W->>W: HTML ثم خرائط ثم PDF
  W->>F: كتابة الملف
  W->>DB: ready مع مسار الملف
  loop كل ثانيتين ما دام الإصدار يعمل
    UI->>API: GET /catalogs/:id/versions/:no
    API-->>UI: الحالة والتقدم
  end
  B->>UI: يضغط تنزيل
  UI->>API: قراءة الإصدار لرابط جديد
  UI->>API: GET /files/... برابط موقع
  API-->>B: ملف PDF
```

<div dir="rtl">

### الجزء الأول: الطلب داخل الخادم

### ج-1. الضغطة على زر الإنشاء

- **الملف:** `packages/ui/src/views/catalog/catalog-versions.tsx`، `GenerateButton` و`useGeneration`
- **الطبقة:** `views` في الواجهة، والطلب نفسه `generate` في `packages/ui/src/hooks/use-catalogs.ts`
- **ماذا تفعل:** ترسل الطلب، ويبقى الزر معطّلًا ما دام آخر إصدار يعمل. والشاشة الكاملة هي `CatalogBuilderScreen` في `packages/ui/src/views/catalog/catalog-builder.tsx`.
- **لماذا هنا:** تعطيل الزر راحة للمستخدم فقط. المنع الحقيقي في الخادم (الخطوة ج-5).
- **عند الفشل:** رسالة مترجمة فوق قائمة الإصدارات.

### ج-2. المتحكم

- **الملف:** `apps/api/src/controllers/catalog/catalog.controller.ts`، `CatalogController` و`generate`
- **الطبقة:** `controllers`
- **ماذا تفعل:** بعد المراحل المشتركة، يتحقق من الرقم ويستدعي الخدمة، ويجيب بالرمز 202، أي «قُبل الطلب ولم يكتمل العمل بعد».
- **لماذا هنا:** اختيار رمز HTTP مسؤولية هذه الطبقة.
- **عند الفشل:** ‏401 `UNAUTHORIZED`، أو 403 `FORBIDDEN`، أو 400 `VALIDATION_FAILED`.

### ج-3. قراءة متسقة لكل ما سيُطبع

- **الملف:** `apps/api/src/services/catalog/catalog.service.ts`، `CatalogService` و`generate` و`readForSnapshot`
- **الطبقة:** `services`، والمعاملة `withSnapshot` من `apps/api/src/support/database/database.service.ts`
- **ماذا تفعل:** تقرأ الكتالوج وعناصره، والمشاريع والوحدات والصور وخطط الدفع من `ProjectReadModel`، والأسماء من `ReferenceDataReader`، وآخر سعر صرف من `RatesReader`. كل ذلك في معاملة واحدة للقراءة فقط، `REPEATABLE READ`. ثم تقرأ هوية الوكالة بـ `getBranding` وبيانات الوسيط بـ `catalogProfile` خارج هذه المعاملة.
- **لماذا هنا:** الخدمة هي التي تنسّق بين المجالات، وكل مجال يُقرأ من خدمته العامة.
- **عند الفشل:** ‏404 `NOT_FOUND` إذا كان الكتالوج لغيره أو محذوفًا أو غير موجود، والجواب واحد للثلاثة (BR-12). و400 `CATALOG_EMPTY` إذا لم يبق فيه مشروع منشور. والمشروع الذي أُلغي نشره يُترك خارج الإصدار دون خطأ.

### ج-4. بناء اللقطة

- **الملف:** `apps/api/src/policies/catalog/snapshot.policy.ts`، `buildSnapshot`
- **الطبقة:** `policies`
- **ماذا تفعل:** تحوّل ما قُرئ إلى اللقطة التي يعرّفها `catalogSnapshotSchema` في `packages/contracts/src/catalog.ts`: النصوص بلغة الكتالوج، والمبالغ محسوبة كنصوص عشرية، وسعر الصرف، والألوان والشعار، وأسماء الملفات اللازمة في `fileKeys`.
- **لماذا هنا:** ما يُطبع وما لا يُطبع قاعدة عمل خالصة. والملاحظة الداخلية والقسم المخفي لا يدخلان اللقطة أصلًا، فلا يستطيع قالب PDF أن يكشفهما بالخطأ.
- **عند الفشل:** لا ترفض شيئًا. مدخلاتها فُحصت في الخطوة السابقة.

### ج-5. حفظ الإصدار

- **الملف:** `apps/api/src/repositories/catalog/catalog.repository.ts`، `lockOwned` و`versions` و`lastVersionNo` و`insertVersion`
- **الطبقة:** `repositories`، والجدول `catalog_versions` في `apps/api/src/models/catalog/catalog.model.ts`
- **ماذا تفعل:** في معاملة ثانية: قفل صف الكتالوج، ثم التأكد أن لا إصدار آخر يعمل، ثم رقم الإصدار التالي، ثم سطر جديد حالته `queued` ومعه اللقطة وسعر الصرف المستعمل (`exchange_rate_id` و`syp_per_unit_used`).
- **لماذا هنا:** القفل يجعل ضغطتين متزامنتين تمران واحدة بعد الأخرى. ومعنى «إصدار يعمل» قاعدة في `isRunning` من `apps/api/src/policies/catalog/version.policy.ts`.
- **عند الفشل:** ‏409 `GENERATION_IN_PROGRESS`.

### ج-6. إضافة المهمة إلى الطابور

- **الملف:** `apps/api/src/support/queue/catalog-pdf.queue.ts`، `CatalogPdfQueue` و`add`
- **الطبقة:** `support`، ويستدعيها `enqueue` في خدمة الكتالوج
- **ماذا تفعل:** تضيف إلى الطابور `catalog-pdf` مهمة فيها رقم الإصدار فقط، بعد اكتمال المعاملة. ثلاث محاولات، وبينها انتظار يبدأ من 5 ثوانٍ ويتضاعف.
- **لماذا هنا:** الطابور بنية تحتية لا تعرف شيئًا عن الكتالوج. واسمه وشكل المهمة في `packages/contracts/src/queues.ts`، لأن الخادم والعامل يتشاركانهما.
- **عند الفشل:** إذا رفض Redis المهمة، يُعلَّم الإصدار `failed` بالرمز `QUEUE_UNAVAILABLE`، ويعود 503 `SERVICE_UNAVAILABLE`. فيبقى الإصدار ظاهرًا وقابلًا لإعادة المحاولة.

### الجزء الثاني: العامل `pdf-worker`

لا توجد هنا أجوبة HTTP، لأن العامل لا يستقبل طلبات. الفشل يُكتب رمزًا في `catalog_versions.error_message`، وتقرؤه الشاشة.

### ج-7. استلام المهمة

- **الملف:** `apps/pdf-worker/src/jobs/catalog-pdf.processor.ts`، `CatalogPdfProcessor` و`process`
- **الطبقة:** `jobs` في العامل، والتحديث `claim` في `apps/pdf-worker/src/database/versions.repository.ts`
- **ماذا تفعل:** تأخذ مهمة واحدة في كل مرة، وتنقل الإصدار إلى `generating`، ثم تفحص اللقطة بالمخطط نفسه الذي كتبها به الخادم.
- **لماذا هنا:** عملية منفصلة، لأن رسم PDF يحتاج متصفحًا وذاكرة ووقتًا، ولا يجوز أن يبطئ الـ API.
- **عند الفشل:** إذا لم يعد الإصدار ينتظر، تُتجاهل المهمة. وإذا كانت اللقطة غير صالحة فالرمز `SNAPSHOT_INVALID` دون إعادة محاولة، لأن الإعادة لن تغيّر شيئًا.

### ج-8. الرسم

- **الملف:** `apps/pdf-worker/src/render/renderer.ts`، `PlaywrightRenderer` و`render`
- **الطبقة:** `render` في العامل، والصفحة `catalogHtml` في `apps/pdf-worker/src/render/templates.ts`، وخادم الملفات المحلي `apps/pdf-worker/src/render/page-server.ts`
- **ماذا تفعل:** تبني صفحة HTML من اللقطة، ويفتحها Chromium، فيرسم خريطة لكل مشروع ويحوّلها إلى صورة، ثم يطبع الصفحة بحجم A4 مع الخطوط العربية.
- **لماذا هنا:** العامل ينسّق ويعرض فقط. كل المبالغ محسوبة في الخادم. ولا تستطيع الصفحة أن تصل إلا إلى الخادم المحلي ومصدر الخرائط.
- **عند الفشل:** `MAP_UNAVAILABLE` إذا لم تكتمل خريطة أو خرجت فارغة، أو `FILE_MISSING` إذا غاب ملف صورة، أو `RENDER_TIMEOUT` بعد 120 ثانية، أو `RENDER_FAILED` لغير ذلك.

### ج-9. حفظ الملف وإنهاء الإصدار

- **الملف:** `apps/pdf-worker/src/storage/pdf-files.ts`، `PdfFiles` و`write`
- **الطبقة:** `storage` في العامل، ثم `ready` في `apps/pdf-worker/src/database/versions.repository.ts`
- **ماذا تفعل:** تكتب الملف باسم مؤقت ثم تعيد تسميته إلى `catalog-pdfs/<versionId>/<runUuid>.pdf`، فلا يوجد أبدًا ملف ناقص بالاسم النهائي. ولكل تشغيل اسمه، فلا يحذف تشغيلٌ ملفَ تشغيلٍ آخر للإصدار نفسه. ثم يصبح الإصدار `ready` بنسبة 100.
- **لماذا هنا:** الملف أولًا ثم الحالة، فلا يصبح الإصدار جاهزًا قبل وجود ملفه.
- **عند الفشل:** يعود الإصدار إلى `queued` ما دامت هناك محاولات (`retryLater`)، وبعد المحاولة الثالثة يصبح `failed` (`fail`). وإذا توقف العامل مرتين في منتصف المهمة نفسها فالرمز `STALLED`.

### الجزء الثالث: المتابعة والتنزيل

### ج-10. متابعة التقدم

- **الملف:** `packages/ui/src/hooks/use-catalogs.ts`، `useVersionPoll`
- **الطبقة:** `hooks` في الواجهة، والجواب من `version` في `apps/api/src/services/catalog/catalog.service.ts`
- **ماذا تفعل:** تقرأ الإصدار كل ثانيتين ما دام `queued` أو `generating`، وتتوقف عند النهاية أو عند مغادرة الصفحة.
- **لماذا هنا:** الفترة نفسها `VERSION_POLL_MS` منطق خالص في `packages/ui/src/view-models/catalog-versions-model.ts`.
- **عند الفشل:** مغادرة الصفحة لا توقف الإنشاء (FR-CAT-05). والإصدار الذي لم يتحدث منذ 10 دقائق يُعد ضائعًا، فيظهر زر إعادة المحاولة.

### ج-11. التنزيل

- **الملف:** `apps/api/src/controllers/files/files.controller.ts`، `FilesController` و`get`
- **الطبقة:** `controllers`، والتوقيع `sign` و`verify` في `apps/api/src/support/files/signed-urls.ts`
- **ماذا تفعل:** يقرأ زر التنزيل الإصدار من جديد ليأخذ رابطًا حديثًا، ثم يفتحه. والرابط موقّع بـ HMAC ويعمل من خمس إلى عشر دقائق.
- **لماذا هنا:** مسار الملفات `@Public()` لأن التوقيع هو إثبات الصلاحية، ولا يحصل على الرابط إلا صاحب الكتالوج.
- **عند الفشل:** ‏403 `FORBIDDEN` لتوقيع خاطئ أو منتهٍ، و404 `NOT_FOUND` إذا غاب الملف من القرص.

### ج-12. إعادة المحاولة

- **الملف:** `apps/api/src/services/catalog/catalog.service.ts`، `retry`
- **الطبقة:** `services`، والشرط `canRetry` في `apps/api/src/policies/catalog/version.policy.ts`، والكتابة `requeue` في `apps/api/src/repositories/catalog/catalog.repository.ts`
- **ماذا تفعل:** تعيد الإصدار نفسه إلى الطابور باللقطة المجمّدة نفسها. أما زر الإنشاء فيصنع إصدارًا جديدًا ببيانات اليوم.
- **لماذا هنا:** الإصدار وعدٌ ببيانات لحظة معينة، فإعادة المحاولة لا تغيّرها.
- **عند الفشل:** ‏409 `VERSION_NOT_RETRYABLE` إذا كان الإصدار جاهزًا أو ما زال يعمل، و503 `SERVICE_UNAVAILABLE` إذا رفض Redis المهمة.

### ج: الأخطاء في جدول

أجوبة الـ API:

| الرمز | HTTP | متى |
| --- | --- | --- |
| `UNAUTHORIZED` | 401 | لا جلسة |
| `FORBIDDEN` | 403 | دور غير مسموح، أو رابط تنزيل منتهٍ أو مغيَّر |
| `VALIDATION_FAILED` | 400 | رقم غير صالح |
| `NOT_FOUND` | 404 | كتالوج مستخدم آخر، أو محذوف، أو غير موجود، أو ملف غائب |
| `CATALOG_EMPTY` | 400 | لا مشروع منشورًا في الكتالوج |
| `GENERATION_IN_PROGRESS` | 409 | إصدار آخر يعمل |
| `VERSION_NOT_RETRYABLE` | 409 | إعادة محاولة لإصدار جاهز أو يعمل |
| `SERVICE_UNAVAILABLE` | 503 | Redis رفض المهمة |

رموز الإصدار الفاشل، من `catalogGenerationErrorValues` في `packages/contracts/src/catalog.ts`:

| الرمز | متى | محاولات تلقائية؟ |
| --- | --- | --- |
| `QUEUE_UNAVAILABLE` | لم تدخل المهمة إلى الطابور | لا |
| `SNAPSHOT_INVALID` | اللقطة لا تطابق المخطط | لا |
| `MAP_UNAVAILABLE` | تعذّر رسم خريطة | نعم |
| `FILE_MISSING` | ملف صورة أو شعار غائب | نعم |
| `RENDER_TIMEOUT` | تجاوزت الصفحة 120 ثانية | نعم |
| `RENDER_FAILED` | أي فشل آخر | نعم |
| `STALLED` | توقف العامل في منتصف المهمة | لا، بعد أن يتخلى BullMQ عنها |

### ج: قرارات للشرح في المناقشة

1. **لقطة كاملة، لا مراجع.** يحفظ الإصدار نسخة مما سيُطبع، لا أرقام المشاريع. لذلك لا يتغيّر الكتالوج القديم إذا تغيّر سعر أو شعار (BR-11)، وإعادة المحاولة بعد ساعة تعطي المحتوى نفسه. والثمن تكرار البيانات في عمود `jsonb`، وهو مقبول لأن التجميد هو المطلوب.
2. **طابور وعملية مستقلة.** يجيب الخادم بـ 202 فورًا، والعمل الثقيل في `pdf-worker`. لا يرسل الخادم في المهمة إلا رقم الإصدار، فالمصدر الوحيد للحقيقة هو قاعدة البيانات لا Redis.
3. **الملاحظات الداخلية تُستبعد عند بناء اللقطة لا عند الطباعة.** ما لا يجب أن يراه العميل لا يصل إلى العامل أصلًا. وهذا أقوى من شرط إخفاء داخل القالب.

## كيف تتدرب على الشرح؟

1. افتح ملف المتحكم في كل مسار، وقل ما يفعله دون قراءة، ثم انتقل إلى الخدمة.
2. ابحث عن رقم المتطلب، مثل `FR-CNT-01`، في `apps/api/tests/`. اسم الاختبار يقول ما المطلوب، وجسمه يثبته.
3. جرّب الفشل بنفسك: انشر مشروعًا بلا صورة، أو أوقف Redis ثم اطلب PDF.

| المسار | ابدأ من هذا الاختبار |
| --- | --- |
| أ | `apps/api/tests/feature/contacts/contact-reveal.e2e.test.ts` |
| ب | `apps/api/tests/feature/content/content-publish.e2e.test.ts` |
| ج، الخادم | `apps/api/tests/feature/catalog/catalog.e2e.test.ts` |
| ج، العامل | `apps/pdf-worker/test/worker.e2e.test.ts` |
| ج، النظام كاملًا | `apps/e2e/tests/catalog-pdf.spec.ts` |

</div>
