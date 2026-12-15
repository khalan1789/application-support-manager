import type { AmountRange, ContractType } from "../offers/offer.ts";
import { normalizeText } from "../text/normalizeText.ts";
import type { CriterionMode } from "./criterionMode.ts";

export type { CriterionMode };

export type CriterionName = "contract" | "remote" | "location" | "salary" | "experience";
export type RemotePolicy = "full_remote" | "hybrid" | "on_site";

export type { ContractType };

export type OfferFacts = {
  contractTypes?: ContractType[];
  remotePolicy?: RemotePolicy;
  location?: { city: string; departmentCode: string; regionName: string };
  yearlySalary?: AmountRange;
  dailyRate?: AmountRange;
  requiredExperience?: { minimumYears: number; maximumYears?: number };
};

export type LocationZone =
  | { kind: "city"; name: string }
  | { kind: "department"; code: string }
  | { kind: "region"; name: string };

export type CriteriaSettings = {
  contract?: { mode: CriterionMode; acceptedContractTypes: readonly ContractType[] };
  remote?: { mode: CriterionMode; acceptedRemotePolicies: readonly RemotePolicy[] };
  location?: { mode: CriterionMode; acceptedZones: readonly LocationZone[] };
  salary?: { mode: CriterionMode; minimumYearlySalary?: number; minimumDailyRate?: number };
  experience?: { mode: CriterionMode; minimumYears?: number; maximumYears?: number };
};

export type CriteriaEvaluation = {
  isRejected: boolean;
  failedBlockingCriteria: CriterionName[];
  failedPreferenceCriteria: CriterionName[];
  missingInformation: CriterionName[];
};

type CriterionOutcome = "met" | "unmet" | "missing";

type NonNullableCriteria = { [Name in keyof CriteriaSettings]-?: NonNullable<CriteriaSettings[Name]> };

function checkContract(criterion: NonNullableCriteria["contract"], facts: OfferFacts): CriterionOutcome {
  const offeredContractTypes = facts.contractTypes;
  if (offeredContractTypes === undefined || offeredContractTypes.length === 0) {
    return "missing";
  }
  return offeredContractTypes.some((contractType) => criterion.acceptedContractTypes.includes(contractType))
    ? "met"
    : "unmet";
}

function checkRemote(criterion: NonNullableCriteria["remote"], facts: OfferFacts): CriterionOutcome {
  if (facts.remotePolicy === undefined) {
    return "missing";
  }
  return criterion.acceptedRemotePolicies.includes(facts.remotePolicy) ? "met" : "unmet";
}

function isZoneMatching(zone: LocationZone, location: NonNullable<OfferFacts["location"]>): boolean {
  switch (zone.kind) {
    case "city":
      return normalizeText(zone.name) === normalizeText(location.city);
    case "region":
      return normalizeText(zone.name) === normalizeText(location.regionName);
    case "department":
      return zone.code === location.departmentCode;
  }
}

function checkLocation(criterion: NonNullableCriteria["location"], facts: OfferFacts): CriterionOutcome {
  if (facts.remotePolicy === "full_remote") {
    return "met";
  }
  const location = facts.location;
  if (location === undefined) {
    return "missing";
  }
  return criterion.acceptedZones.some((zone) => isZoneMatching(zone, location)) ? "met" : "unmet";
}

function checkSalary(criterion: NonNullableCriteria["salary"], facts: OfferFacts): CriterionOutcome {
  const comparisons = [
    { range: facts.yearlySalary, threshold: criterion.minimumYearlySalary },
    { range: facts.dailyRate, threshold: criterion.minimumDailyRate },
  ].flatMap((compensation) => {
    const upperBound = compensation.range === undefined ? undefined : (compensation.range.maximum ?? compensation.range.minimum);
    if (upperBound === undefined || compensation.threshold === undefined) {
      return [];
    }
    return [{ upperBound, threshold: compensation.threshold }];
  });
  if (comparisons.length === 0) {
    return "missing";
  }
  return comparisons.some((comparison) => comparison.upperBound >= comparison.threshold) ? "met" : "unmet";
}

function checkExperience(criterion: NonNullableCriteria["experience"], facts: OfferFacts): CriterionOutcome {
  const requiredExperience = facts.requiredExperience;
  if (requiredExperience === undefined) {
    return "missing";
  }
  const isAboveAcceptedRange = criterion.maximumYears !== undefined && requiredExperience.minimumYears > criterion.maximumYears;
  const isBelowAcceptedRange =
    requiredExperience.maximumYears !== undefined &&
    criterion.minimumYears !== undefined &&
    requiredExperience.maximumYears < criterion.minimumYears;
  return isAboveAcceptedRange || isBelowAcceptedRange ? "unmet" : "met";
}

type CriterionCheck = {
  name: CriterionName;
  check: (settings: CriteriaSettings, facts: OfferFacts) => { mode: CriterionMode; outcome: CriterionOutcome } | undefined;
};

function buildCheck<Name extends keyof CriteriaSettings>(
  settingsKey: Name,
  checkCriterion: (criterion: NonNullableCriteria[Name], facts: OfferFacts) => CriterionOutcome,
): CriterionCheck["check"] {
  return (settings, facts) => {
    const criterion = settings[settingsKey] as NonNullableCriteria[Name] | undefined;
    if (criterion === undefined) {
      return undefined;
    }
    return { mode: criterion.mode, outcome: checkCriterion(criterion, facts) };
  };
}

const CRITERION_CHECKS: readonly CriterionCheck[] = [
  { name: "contract", check: buildCheck("contract", checkContract) },
  { name: "remote", check: buildCheck("remote", checkRemote) },
  { name: "location", check: buildCheck("location", checkLocation) },
  { name: "salary", check: buildCheck("salary", checkSalary) },
  { name: "experience", check: buildCheck("experience", checkExperience) },
];

export class CriteriaEvaluator {
  private readonly settings: CriteriaSettings;

  constructor(settings: CriteriaSettings) {
    this.settings = settings;
  }

  evaluate(facts: OfferFacts): CriteriaEvaluation {
    const failedBlockingCriteria: CriterionName[] = [];
    const failedPreferenceCriteria: CriterionName[] = [];
    const missingInformation: CriterionName[] = [];

    for (const criterionCheck of CRITERION_CHECKS) {
      const checkResult = criterionCheck.check(this.settings, facts);
      if (checkResult === undefined || checkResult.outcome === "met") {
        continue;
      }
      if (checkResult.outcome === "missing") {
        missingInformation.push(criterionCheck.name);
      } else if (checkResult.mode === "blocking") {
        failedBlockingCriteria.push(criterionCheck.name);
      } else {
        failedPreferenceCriteria.push(criterionCheck.name);
      }
    }

    return {
      isRejected: failedBlockingCriteria.length > 0,
      failedBlockingCriteria,
      failedPreferenceCriteria,
      missingInformation,
    };
  }
}
