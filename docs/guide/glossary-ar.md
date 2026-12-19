<div dir="rtl">

# مسرد مصطلحات REIH

يربط هذا الملف كل مصطلح في المشروع باسمه في الكود ومكانه. التعريفات من القسم 1.5 في [docs/srs.md](../srs.md) ومن الكود كما هو في 19 ديسمبر 2026.

المصطلحات العربية هي نفسها التي تظهر في الواجهة (`packages/i18n/src/messages/ar.json`) حيث توجد. وقد يرد في [هيكلية الكود](../code-structure-ar.md) اسم «مدخل البيانات»، وهو نفسه «مشغّل البيانات» هنا.

**كيف تقرأ عمود «أين يوجد»؟** اسم الجدول أولًا، ثم ملف النموذج (model) أو الخدمة. كل المسارات من جذر المستودع، ولاختصار التكرار:

- جداول المحتوى في `apps/api/src/models/content/`
- جداول الإدارة في `apps/api/src/models/admin/`
- القيم الثابتة (enums) كلها في `packages/contracts/src/enums.ts`

## 1. الجغرافيا والمشاريع

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| محافظة | Governorate | التقسيم الإداري الأول في سوريا، مثل دمشق أو ريف دمشق. | `areas.level = 'governorate'` | جدول `areas`، `apps/api/src/models/content/area.model.ts`، والخدمة `apps/api/src/services/content/area.service.ts` |
| حي | District | حي أو منطقة معروفة داخل محافظة، مثل المزة، وكل مشروع يتبع حيًا واحدًا. | `areas.level = 'district'`، و`parent_id`، و`projects.district_id` | الجدول نفسه `areas`، والقاعدة `apps/api/src/policies/content/area.policy.ts` |
| مطوّر | Developer | الشركة التي تبني المشروع وتبيعه، وهي بيانات في النظام لا مستخدم. | `developers` | جدول `developers`، `apps/api/src/models/content/developer.model.ts`، والخدمة `apps/api/src/services/content/developer.service.ts` |
| مشروع على الخارطة | Off-plan project | مشروع يبيعه مطوّره قبل البناء أو أثناءه، ويعرض REIH مشاريع المطوّرين وحدها دون إعادة بيع أو إيجار. | `projects` | جدول `projects`، `apps/api/src/models/content/project.model.ts`، والخدمة `apps/api/src/services/content/project.service.ts` |
| مرحلة المشروع | Stage | أين وصل المشروع في البناء: قادم، أو قيد الإنشاء، أو جاهز. | `ProjectStage`: ‏`upcoming`، `under_construction`، `ready` | العمود `projects.stage` |
| قادم / مبدئي | Upcoming / Preliminary | مشروع أُعلن ولم يُطلق بعد، فيظهر معه وسم «مبدئي» في كل مكان حتى في PDF (BR-06). | `stage = 'upcoming'`، ومنه يُحسب `isPreliminary` | لا عمود له، ويُحسب في `apps/api/src/services/projects/project-query.service.ts` و`apps/api/src/policies/catalog/snapshot.policy.ts` |
| حالة النشر | Publish status | هل يراه الوسطاء: مسودة، أو منشور، أو مؤرشف. وهي غير المرحلة. | `PublishStatus`: ‏`draft`، `published`، `archived` | العمود `projects.status`، والانتقالات في `apps/api/src/policies/content/project.policy.ts` |
| التسليم | Handover | تسليم الوحدات للمشترين: المتوقّع ربع وسنة، والفعلي تاريخ، ولا يحل أحدهما محل الآخر (BR-05). | `handover_quarter` و`handover_year`، و`actual_handover_date` | أعمدة في `projects`، وفي الـ API ‏`expectedHandover` و`actualHandoverDate` |
| نوع الملكية | Ownership type | نوع سند الملكية: طابو أخضر، أو حكم محكمة، أو أسهم تنظيمية، أو سجل مؤقت. | `OwnershipType`: ‏`green_title_deed`، `court_ruling`، `regulatory_shares`، `temporary_register` | العمود `projects.ownership_type` |

## 2. الوحدات وخطط الدفع

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| وحدة | Unit | شقة أو ما يشبهها داخل مشروع، وهي التي تحمل السعر والحالة لا المشروع (BR-01). | `units`، و`price_syp`، و`UnitStatus` | جدول `units`، `apps/api/src/models/content/unit.model.ts`، والخدمة `apps/api/src/services/content/unit.service.ts` |
| سجل الوحدة | Unit history | سطر دائم لكل تغيير في سعر الوحدة أو حالتها، لا يُعدَّل ولا يُحذف (BR-16). | `unit_history`: ‏`field`، `old_value`، `new_value`، `changed_by` | جدول `unit_history`، `apps/api/src/models/content/unit-history.model.ts`، ويكتبه trigger اسمه `units_history` داخل القاعدة، لا الكود |
| خطة الدفع | Payment plan | جدول دفعات باسم، مجموع نسبها 100% تمامًا، ولكل مشروع خطة افتراضية واحدة (BR-02). | `payment_plans`، و`is_default` | جدول `payment_plans`، `apps/api/src/models/content/payment-plan.model.ts`، والخدمة `apps/api/src/services/content/payment-plan.service.ts` |
| دفعة | Milestone | جزء من خطة الدفع: نسبة مئوية وموعد، مثل «عند التسليم». | `payment_plan_milestones`، و`MilestoneTiming` | جدول `payment_plan_milestones`، `apps/api/src/models/content/payment-plan-milestone.model.ts`، والقاعدة `apps/api/src/policies/content/payment-plan.policy.ts` |

## 3. مسؤولو المبيعات والتحقق

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| مسؤول المبيعات | Sales contact | موظف مبيعات لدى المطوّر، يستطيع الوسيط إظهار رقمه. | `sales_contacts`، و`project_sales_contacts` لإسناده إلى المشاريع | جدول `sales_contacts`، `apps/api/src/models/content/sales-contact.model.ts`، والخدمة `apps/api/src/services/content/sales-contact.service.ts` |
| إظهار الرقم | Reveal | طلب الوسيط رؤية أرقام مسؤول واحد، ويُسجَّل كل إظهار بالمستخدم والوكالة والمشروع والوقت (BR-10). | `contact_reveals`، و`RevealContactService` | جدول `contact_reveals`، `apps/api/src/models/contacts/contact-reveal.model.ts`، والخدمة `apps/api/src/services/contacts/reveal-contact.service.ts` |
| التحقق | Verification | تأكيد مشغّل البيانات أن أسعار المشروع وتوفّره صحيحة، مع التاريخ والمصدر. | `project_verifications`، و`projects.last_verified_at` | جدول `project_verifications`، `apps/api/src/models/content/project-verification.model.ts`، والدالة `verify` في `apps/api/src/services/content/project-publishing.service.ts` |
| بيانات قديمة | Stale data | بيانات مضى على آخر تحقق منها أيام أكثر من الحد المضبوط، وهو 14 يومًا في البداية (BR-07). | `isStale`، و`stale_threshold_days` | الحد في جدول `settings`، `apps/api/src/models/admin/settings.model.ts`، والقاعدة في `apps/api/src/policies/content/project.policy.ts` |

## 4. العملات

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| العملة الأساسية | Base currency | الليرة السورية (SYP)، وهي العملة الوحيدة التي تُخزَّن بها الأسعار وتُرتَّب وتُفلتر (BR-03). | `MARKET.baseCurrency`، و`BASE_CURRENCY` | `packages/contracts/src/market.ts` و`packages/contracts/src/admin.ts`، وسطرها في جدول `currencies` |
| عملة العرض | Display currency | عملة يختارها المستخدم ليرى بها السعر المحوّل بجانب السعر بالليرة، لا بدلًا منه. | `users.pref_currency`، و`currencies.is_enabled` | جدول `currencies`، `apps/api/src/models/admin/currency.model.ts`، والخدمة `apps/api/src/services/admin/currency.service.ts` |
| سعر الصرف | Exchange rate | كم ليرة سورية تساوي وحدة واحدة من عملة العرض ابتداءً من تاريخ معين، ويُستعمل الأحدث. | `exchange_rates.syp_per_unit`، و`RatesReader` | جدول `exchange_rates`، `apps/api/src/models/admin/exchange-rate.model.ts`، والقراءة من `apps/api/src/services/admin/rates-reader.service.ts` |

## 5. الكتالوجات

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| كتالوج | Catalog | مجموعة مشاريع ووحدات يختارها الوسيط لعميل ويصنع منها ملف PDF، وهو خاص بصاحبه (BR-12). | `catalogs` | جدول `catalogs`، `apps/api/src/models/catalog/catalog.model.ts`، والخدمة `apps/api/src/services/catalog/catalog.service.ts` |
| عنصر الكتالوج | Catalog item | مشروع داخل الكتالوج (و`unit_id` فارغ)، أو وحدة تحت مشروعها. | `catalog_items` | جدول `catalog_items` في ملف النموذج نفسه، والقاعدة `apps/api/src/policies/catalog/item.policy.ts` |
| إصدار الكتالوج ولقطته | Catalog version / snapshot | ملف PDF واحد تم توليده، ومعه نسخة مجمّدة من كل ما طُبع فيه، فلا يتغيّر بعدها (BR-11). | `catalog_versions`، والعمود `snapshot`، و`CatalogSnapshot` | جدول `catalog_versions` في ملف النموذج نفسه، وبناء اللقطة في `apps/api/src/policies/catalog/snapshot.policy.ts` |
| عنصر يتيم | Orphan item | عنصر لم يعد مشروعه منشورًا، فيُعلَّم في المنشئ ويُترك خارج الإصدارات الجديدة. | `orphaned` في `CatalogDetail` | لا عمود له، ويُحسب عند كل قراءة في الدالة `detail` من `apps/api/src/services/catalog/catalog.service.ts` |
| ملاحظة للعميل / داخلية | Client / internal note | ملاحظة على عنصر: الأولى تُطبع، والثانية لا تدخل اللقطة أبدًا (FR-CAT-02). | `NoteVisibility`: ‏`client`، `internal` | العمود `catalog_items.note_visibility` |

## 6. الوكالة والتراخيص

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يوجد |
| --- | --- | --- | --- | --- |
| وكالة | Agency | مكتب الوساطة العقارية الذي يعمل فيه الوسطاء، وتكون نشطة أو موقوفة. | `agencies`، و`AgencyStatus` | جدول `agencies`، `apps/api/src/models/agency/agency.model.ts`، والخدمة `apps/api/src/services/agency/agency.service.ts` |
| الهوية | Branding | شعار الوكالة وألوانها واسمها التسويقي وبيانات اتصالها كما تظهر في الكتالوج. | `agency_branding` | جدول `agency_branding` في ملف النموذج نفسه، والدالة `getBranding` في الخدمة نفسها |
| رقم رخصة الوسيط | Broker license number | رقم اختياري في ملف الوسيط، يُسجَّل كما هو ويُطبع في الكتالوج إن وُجد. | `users.broker_license_no`، و`brokerLicenseNo` | جدول `users`، `apps/api/src/models/auth/user.model.ts` |
| رقم رخصة المكتب | Office license number | رقم اختياري لرخصة مكتب الوساطة، حتى 30 محرفًا كما هو مكتوب في الرخصة. | `agency_branding.office_license_no`، و`officeLicenseNo` | جدول `agency_branding`، `apps/api/src/models/agency/agency.model.ts` |
| رقم السجل التجاري | Commercial registration number | رقم تسجيل الوكالة، وهو إلزامي ولا يتكرر بين وكالتين. | `agencies.commercial_registration_no`، و`commercialRegistrationNo` | جدول `agencies`، `apps/api/src/models/agency/agency.model.ts` |
| ملاحظتا المصدر والترخيص | Source and license note | من أين جاء ملف الوسائط وبأي حق يُستعمل، ودونهما لا يراه الوسيط ولا يدخل كتالوجًا (BR-14). | `source_note` و`license_note`، و`isLicensed` | جدول `media_files`، `apps/api/src/models/content/media-file.model.ts`، والقاعدة في `apps/api/src/policies/content/project.policy.ts` |

**انتبه:** «ترخيص» ملف الوسائط لا علاقة له بأرقام الرخص. الأول حق استعمال صورة، والثانية هوية وسيط أو مكتب.

## 7. الأدوار الأربعة

الدور في العمود `users.role` من `apps/api/src/models/auth/user.model.ts`، وقيمه `userRoleValues` في `packages/contracts/src/enums.ts`. يفحصه `RolesGuard` في `apps/api/src/middleware/guards.ts` بالدالة `hasRequiredRole` من `apps/api/src/policies/auth/roles.policy.ts`.

| المصطلح | بالإنجليزية | معناه | اسمه في الكود | أين يعمل |
| --- | --- | --- | --- | --- |
| وسيط | Broker | يستكشف المشاريع ويُظهر الأرقام ويصنع الكتالوجات، وينتمي إلى وكالة. | `broker` | `apps/broker-web` |
| مسؤول الوكالة | Agency Admin | له كل حقوق الوسيط، ويدير فوقها هوية وكالته وأعضاءها. | `agency_admin` | `apps/broker-web` |
| مشغّل بيانات | Data Operator | يُدخل المشاريع والوحدات والوسائط وينشرها ويتحقق منها، وليس له وكالة. | `data_operator` | `apps/ops-web` |
| مسؤول المنصة | Platform Admin | يدير الوكالات والموظفين والقوائم المرجعية والعملات والإعدادات، وليس له وكالة. | `platform_admin` | `apps/ops-web` |

## 8. أزواج يسهل الخلط بينها

| لا تخلط بين | الفرق |
| --- | --- |
| `stage` و`status` في المشروع | الأول وضع البناء، والثاني هل يراه الوسيط. قد يكون مشروع «جاهز» و«مسودة» معًا. |
| الأرشفة والإيقاف | يُؤرشَف مشروع أو مطوّر، وتُوقَف وكالة. |
| مجال `projects` وجدول `projects` | الجدول يملكه `content`. أما مجال `projects` فيعرض البطاقة فقط ولا يملك أي جدول. |
| مجال `contacts` وجدول `sales_contacts` | الجدول يملكه `content`. أما مجال `contacts` فيملك سجل الإظهار `contact_reveals` فقط. |
| `retry` و`generate` في الكتالوج | الأول يعيد رسم الإصدار نفسه من لقطته، والثاني يصنع إصدارًا جديدًا ببيانات اليوم. |

</div>
