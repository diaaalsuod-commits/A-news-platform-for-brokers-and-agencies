import type {
  AreaUnit,
  CatalogSnapshot,
  LangCode,
  MilestoneTiming,
  Money,
  NoteVisibility,
  OwnershipType,
  ProjectStage,
  UnitStatus,
} from '@reih/contracts';
import { Decimal } from 'decimal.js';
import {
  area,
  type Display,
  money,
  moneyPerArea,
  pickDescription,
  pickName,
  marketDate,
} from '../../support/localization/index.js';

// FR-CAT-04, FR-CAT-06, BR-11: the frozen snapshot of one catalog version, built from what was read
// in one database snapshot. Pure: no Nest, no database. What a PDF must not show never enters it.

/** At most this many licensed pictures of a project are printed (Q11 of the Phase 7 plan). */
export const MAX_IMAGES_PER_PROJECT = 3;

type Text = string | null | undefined;
interface Names {
  nameAr: Text;
  nameEn: Text;
}
export interface ListedItem extends Names {
  id: string;
  icon?: string | null;
  categoryId?: string | null;
}

export interface SnapshotSettings {
  language: LangCode;
  currencyCode: string;
  areaUnit: AreaUnit;
  showPrices: boolean;
  showPaymentPlans: boolean;
  showAmenities: boolean;
  showDeveloper: boolean;
  showBrokerContact: boolean;
}

export interface SnapshotNote {
  note: string | null;
  noteVisibility: NoteVisibility;
}

export interface SnapshotUnit extends SnapshotNote {
  unit: {
    id: string;
    unitNumber: string;
    internalAreaSqm: string;
    floorLabel: string | null;
    view: string | null;
    /** Already null for a unit on request (decision of 2026-11-14). */
    priceAed: string | null;
    status: UnitStatus;
  };
  propertyType: Names;
  layout: Names & { bedrooms: number | null };
}

export interface SnapshotProject extends SnapshotNote {
  paymentPlanId: string | null;
  project: {
    id: string;
    nameAr: string;
    nameEn: string;
    descriptionAr: string | null;
    descriptionEn: string | null;
    developer: Names & { logoKey: string | null };
    community: Names;
    location: { lng: number; lat: number };
    stage: ProjectStage;
    expectedLaunchDate: string | null;
    expectedHandover: { quarter: number; year: number } | null;
    ownershipType: OwnershipType;
    leaseTermYears: number | null;
    serviceChargeAedPerSqm: string | null;
    lastVerifiedAt: Date;
    lastVerificationSource: string;
  };
  /** Licensed media in display order (BR-14). */
  media: { type: string; title: string; fileKey: string }[];
  plans: {
    id: string;
    name: string;
    isDefault: boolean;
    milestones: {
      labelAr: string | null;
      labelEn: string;
      percentage: string;
      timing: MilestoneTiming;
      dueDate: string | null;
      constructionPct: number | null;
      monthsAfterHandover: number | null;
    }[];
  }[];
  /** Both in admin's list order (FR-ADM-04), as the caller sorted them. */
  amenities: ListedItem[];
  amenityCategories: ListedItem[];
  units: SnapshotUnit[];
}

export interface SnapshotInput {
  catalog: { id: string; title: string; clientName: string | null; versionNo: number };
  settings: SnapshotSettings;
  requestedAt: Date;
  rate: { code: string; aedPerUnit: string; effectiveDate: string } | null;
  agency: Names & {
    marketingName: string;
    primaryColor: string;
    secondaryColor: string;
    phone: string | null;
    email: string | null;
    website: string | null;
    address: string | null;
    orn: string | null;
    logoKey: string | null;
  };
  broker: {
    fullName: string | null;
    jobTitle: string | null;
    mobile: string | null;
    whatsapp: string | null;
    email: string;
    brn: string | null;
    photoKey: string | null;
  };
  /** Published projects only, in the catalog's order (FR-CAT-04). */
  projects: SnapshotProject[];
}

/** FR-CAT-02: only a note marked for the client is printed; an internal one stays out. */
export function clientNote({ note, noteVisibility }: SnapshotNote): string | null {
  return noteVisibility === 'client' && note ? note : null;
}

/** FR-CAT-02: the plan the broker chose, else the default plan, else the first one. */
export function chosenPlan<P extends { id: string; isDefault: boolean }>(
  plans: readonly P[],
  chosenId: string | null,
): P | null {
  return (
    plans.find((plan) => plan.id === chosenId) ??
    plans.find((plan) => plan.isDefault) ??
    plans[0] ??
    null
  );
}

// A price × percentage needs more digits than decimal.js's default 20.
const Precise = Decimal.clone({ precision: 60 });

/**
 * BR-02: what each milestone comes to for one price, display only. Each amount is rounded on its
 * own; the total is the price itself, never the sum of the rounded amounts.
 */
export function milestoneAmounts(
  priceAed: string,
  percentages: readonly string[],
  display: Display,
): { amounts: Money[]; total: Money } {
  return {
    amounts: percentages.map((percentage) =>
      money(
        new Precise(priceAed).times(percentage).dividedBy(100).toFixed(2, Decimal.ROUND_HALF_UP),
        display,
      ),
    ),
    total: money(priceAed, display),
  };
}

/** BR-11: the frozen snapshot of one version. */
export function buildSnapshot(input: SnapshotInput): CatalogSnapshot {
  const { settings, rate } = input;
  const language = settings.language;
  const display: Display = {
    areaUnit: settings.areaUnit,
    rate: rate && { code: rate.code, aedPerUnit: rate.aedPerUnit },
  };
  const name = (row: Names) => pickName(row, language);
  const fileKeys = new Set<string>();
  const keep = (key: string | null) => {
    if (key) fileKeys.add(key);
    return key;
  };

  const projects = input.projects.map((entry) => {
    const { project } = entry;
    const units = entry.units.map((item) => {
      const price = settings.showPrices ? item.unit.priceAed : null;
      return {
        id: item.unit.id,
        unitNumber: item.unit.unitNumber,
        propertyType: name(item.propertyType),
        layout: name(item.layout),
        bedrooms: item.layout.bedrooms ?? 0,
        size: area(item.unit.internalAreaSqm, settings.areaUnit),
        floorLabel: item.unit.floorLabel,
        view: item.unit.view,
        status: item.unit.status,
        price: price === null ? null : money(price, display),
        pricePerArea:
          price === null
            ? null
            : moneyPerArea({ amountAed: price, areaSqm: item.unit.internalAreaSqm }, display),
        note: clientNote(item),
      };
    });

    const plan = settings.showPaymentPlans ? chosenPlan(entry.plans, entry.paymentPlanId) : null;
    const priced = settings.showPrices
      ? entry.units.find((item) => item.unit.priceAed !== null)
      : undefined;
    const images = entry.media
      .filter((file) => file.type === 'image')
      .slice(0, MAX_IMAGES_PER_PROJECT)
      .map((file) => ({ key: keep(file.fileKey) as string, title: file.title }));
    const { amenities, amenityCategories: categories } = entry;

    return {
      id: project.id,
      name: name(project),
      description: pickDescription(project, language),
      developer: settings.showDeveloper
        ? { name: name(project.developer), logoKey: keep(project.developer.logoKey) }
        : null,
      community: name(project.community),
      location: project.location,
      stage: project.stage,
      isPreliminary: project.stage === 'upcoming',
      expectedLaunchDate: project.expectedLaunchDate,
      expectedHandover: project.expectedHandover,
      ownershipType: project.ownershipType,
      leaseTermYears: project.leaseTermYears,
      serviceCharge:
        settings.showPrices && project.serviceChargeAedPerSqm !== null
          ? moneyPerArea({ amountAed: project.serviceChargeAedPerSqm, areaSqm: '1' }, display)
          : null,
      verification: {
        date: marketDate(project.lastVerifiedAt),
        source: project.lastVerificationSource,
      },
      images,
      paymentPlan: plan && {
        name: plan.name,
        milestones: plan.milestones.map(({ labelAr, labelEn, ...milestone }) => ({
          ...milestone,
          label: pickName({ nameAr: labelAr, nameEn: labelEn }, language),
        })),
        forUnit:
          priced && priced.unit.priceAed !== null
            ? {
                unitNumber: priced.unit.unitNumber,
                ...milestoneAmounts(
                  priced.unit.priceAed,
                  plan.milestones.map((milestone) => milestone.percentage),
                  display,
                ),
              }
            : null,
      },
      amenities: settings.showAmenities
        ? categories
            .map((category) => ({
              name: name(category),
              items: amenities
                .filter((amenity) => amenity.categoryId === category.id)
                .map((amenity) => ({ name: name(amenity), icon: amenity.icon ?? null })),
            }))
            .filter((group) => group.items.length > 0)
        : null,
      note: clientNote(entry),
      units,
    };
  });

  const { agency, broker } = input;
  return {
    schemaVersion: 1,
    catalog: input.catalog,
    requestedAt: input.requestedAt.toISOString(),
    language,
    areaUnit: settings.areaUnit,
    rate: rate && {
      currency: rate.code,
      aedPerUnit: rate.aedPerUnit,
      effectiveDate: rate.effectiveDate,
    },
    show: {
      prices: settings.showPrices,
      paymentPlans: settings.showPaymentPlans,
      amenities: settings.showAmenities,
      developer: settings.showDeveloper,
      brokerContact: settings.showBrokerContact,
    },
    agency: {
      name: name(agency),
      marketingName: agency.marketingName,
      primaryColor: agency.primaryColor,
      secondaryColor: agency.secondaryColor,
      phone: agency.phone,
      email: agency.email,
      website: agency.website,
      address: agency.address,
      orn: agency.orn,
      logoKey: keep(agency.logoKey),
    },
    broker: settings.showBrokerContact
      ? {
          fullName: broker.fullName ?? broker.email,
          jobTitle: broker.jobTitle,
          mobile: broker.mobile,
          whatsapp: broker.whatsapp,
          email: broker.email,
          brn: broker.brn,
          photoKey: keep(broker.photoKey),
        }
      : null,
    projects,
    fileKeys: [...fileKeys].sort(),
  };
}
