import { describe, expect, it } from "vitest";
import {
  CriteriaEvaluator,
  type CriteriaSettings,
  type OfferFacts,
} from "../../../packages/core/src/criteria/criteriaEvaluator.ts";

function buildOfferFacts(overrides: Partial<OfferFacts> = {}): OfferFacts {
  return {
    contractType: "permanent",
    remotePolicy: "hybrid",
    location: { city: "Lyon", departmentCode: "69", regionName: "Auvergne-Rhône-Alpes" },
    salary: { period: "yearly", minimum: 45000, maximum: 55000 },
    requiredExperience: { minimumYears: 3, maximumYears: 5 },
    ...overrides,
  };
}

const allBlockingCriteria: CriteriaSettings = {
  contract: { mode: "blocking", acceptedContractTypes: ["permanent", "freelance"] },
  remote: { mode: "blocking", acceptedRemotePolicies: ["full_remote", "hybrid"] },
  location: { mode: "blocking", acceptedZones: [{ kind: "city", name: "Lyon" }] },
  salary: { mode: "blocking", minimumYearlySalary: 45000, minimumDailyRate: 450 },
  experience: { mode: "blocking", minimumYears: 2, maximumYears: 6 },
};

describe("CriteriaEvaluator", () => {
  it("keeps an offer that meets every criterion, with nothing to report", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts());

    expect(evaluation).toEqual({
      isRejected: false,
      failedBlockingCriteria: [],
      failedPreferenceCriteria: [],
      missingInformation: [],
    });
  });

  it("rejects an offer whose contract type is not accepted by a blocking criterion", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractType: "fixed_term" }));

    expect(evaluation.isRejected).toBe(true);
    expect(evaluation.failedBlockingCriteria).toEqual(["contract"]);
  });

  it("keeps an offer that fails a preference criterion but reports it as unmet", () => {
    const evaluator = new CriteriaEvaluator({
      contract: { mode: "preference", acceptedContractTypes: ["permanent"] },
    });

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractType: "freelance" }));

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.failedPreferenceCriteria).toEqual(["contract"]);
  });

  it("rejects an offer whose remote policy is not accepted", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ remotePolicy: "on_site" }));

    expect(evaluation.failedBlockingCriteria).toEqual(["remote"]);
  });

  it("matches a city zone ignoring case and accents", () => {
    const evaluator = new CriteriaEvaluator({
      location: { mode: "blocking", acceptedZones: [{ kind: "city", name: "saint-etienne" }] },
    });

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ location: { city: "Saint-Étienne", departmentCode: "42", regionName: "Auvergne-Rhône-Alpes" } }),
    );

    expect(evaluation.isRejected).toBe(false);
  });

  it("matches a department zone on the offer department code", () => {
    const evaluator = new CriteriaEvaluator({
      location: { mode: "blocking", acceptedZones: [{ kind: "department", code: "69" }] },
    });

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ location: { city: "Villeurbanne", departmentCode: "69", regionName: "Auvergne-Rhône-Alpes" } }),
    );

    expect(evaluation.isRejected).toBe(false);
  });

  it("matches a region zone on the offer region name", () => {
    const evaluator = new CriteriaEvaluator({
      location: { mode: "blocking", acceptedZones: [{ kind: "region", name: "Île-de-France" }] },
    });

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ location: { city: "Nanterre", departmentCode: "92", regionName: "ile-de-france" } }),
    );

    expect(evaluation.isRejected).toBe(false);
  });

  it("rejects an offer located outside every accepted zone", () => {
    const evaluator = new CriteriaEvaluator({
      location: {
        mode: "blocking",
        acceptedZones: [
          { kind: "city", name: "Lyon" },
          { kind: "department", code: "42" },
        ],
      },
    });

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ location: { city: "Bordeaux", departmentCode: "33", regionName: "Nouvelle-Aquitaine" } }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["location"]);
  });

  it("accepts a full remote offer whatever its location", () => {
    const evaluator = new CriteriaEvaluator({
      location: { mode: "blocking", acceptedZones: [{ kind: "city", name: "Lyon" }] },
    });

    const evaluation = evaluator.evaluate(
      buildOfferFacts({
        remotePolicy: "full_remote",
        location: { city: "Bordeaux", departmentCode: "33", regionName: "Nouvelle-Aquitaine" },
      }),
    );

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.missingInformation).toEqual([]);
  });

  it("rejects a yearly salary whose upper bound is below the minimum yearly salary", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ salary: { period: "yearly", minimum: 35000, maximum: 42000 } }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("accepts a yearly salary range whose upper bound reaches the minimum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ salary: { period: "yearly", minimum: 40000, maximum: 45000 } }),
    );

    expect(evaluation.isRejected).toBe(false);
  });

  it("compares a freelance daily rate with the minimum daily rate, not the yearly salary", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const acceptedEvaluation = evaluator.evaluate(
      buildOfferFacts({ contractType: "freelance", salary: { period: "daily", maximum: 500 } }),
    );
    const rejectedEvaluation = evaluator.evaluate(
      buildOfferFacts({ contractType: "freelance", salary: { period: "daily", maximum: 400 } }),
    );

    expect(acceptedEvaluation.isRejected).toBe(false);
    expect(rejectedEvaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("accepts an offer whose required experience range overlaps the accepted range", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);
    const requiredExperiences = [
      { minimumYears: 3, maximumYears: 5 },
      { minimumYears: 5, maximumYears: 8 },
      { minimumYears: 1 },
    ];

    const evaluations = requiredExperiences.map((requiredExperience) =>
      evaluator.evaluate(buildOfferFacts({ requiredExperience })),
    );

    expect(evaluations.map((evaluation) => evaluation.isRejected)).toEqual([false, false, false]);
  });

  it("rejects an offer requiring more experience than the accepted maximum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ requiredExperience: { minimumYears: 8 } }));

    expect(evaluation.failedBlockingCriteria).toEqual(["experience"]);
  });

  it("rejects an offer whose maximum required experience is below the accepted minimum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({ requiredExperience: { minimumYears: 0, maximumYears: 1 } }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["experience"]);
  });

  it("applies only the bound that is configured in the accepted experience range", () => {
    const minimumOnlyEvaluator = new CriteriaEvaluator({ experience: { mode: "blocking", minimumYears: 2 } });
    const maximumOnlyEvaluator = new CriteriaEvaluator({ experience: { mode: "blocking", maximumYears: 6 } });

    const veryExperiencedOfferEvaluation = minimumOnlyEvaluator.evaluate(
      buildOfferFacts({ requiredExperience: { minimumYears: 15 } }),
    );
    const beginnerOfferEvaluation = maximumOnlyEvaluator.evaluate(
      buildOfferFacts({ requiredExperience: { minimumYears: 0, maximumYears: 1 } }),
    );

    expect(veryExperiencedOfferEvaluation.isRejected).toBe(false);
    expect(beginnerOfferEvaluation.isRejected).toBe(false);
  });

  it("keeps an offer missing the information a blocking criterion needs and reports it as missing", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);
    const offerWithoutSalary = buildOfferFacts();
    delete offerWithoutSalary.salary;

    const evaluation = evaluator.evaluate(offerWithoutSalary);

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.missingInformation).toEqual(["salary"]);
  });

  it("reports missing information for preference criteria too", () => {
    const evaluator = new CriteriaEvaluator({
      remote: { mode: "preference", acceptedRemotePolicies: ["full_remote"] },
    });
    const offerWithoutRemotePolicy = buildOfferFacts();
    delete offerWithoutRemotePolicy.remotePolicy;

    const evaluation = evaluator.evaluate(offerWithoutRemotePolicy);

    expect(evaluation.failedPreferenceCriteria).toEqual([]);
    expect(evaluation.missingInformation).toEqual(["remote"]);
  });

  it("does not check criteria that are not configured", () => {
    const evaluator = new CriteriaEvaluator({});

    const evaluation = evaluator.evaluate({});

    expect(evaluation).toEqual({
      isRejected: false,
      failedBlockingCriteria: [],
      failedPreferenceCriteria: [],
      missingInformation: [],
    });
  });

  it("reports every failed blocking criterion, in a fixed order", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({
        contractType: "internship",
        remotePolicy: "on_site",
        location: { city: "Bordeaux", departmentCode: "33", regionName: "Nouvelle-Aquitaine" },
        salary: { period: "yearly", maximum: 30000 },
        requiredExperience: { minimumYears: 10 },
      }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["contract", "remote", "location", "salary", "experience"]);
  });
});
