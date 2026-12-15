import { describe, expect, it } from "vitest";
import {
  CriteriaEvaluator,
  type CriteriaSettings,
  type OfferFacts,
} from "../../../packages/core/src/criteria/criteriaEvaluator.ts";

function buildOfferFacts(overrides: Partial<OfferFacts> = {}): OfferFacts {
  return {
    contractTypes: ["permanent"],
    remotePolicy: "hybrid",
    location: { city: "Lyon", departmentCode: "69", regionName: "Auvergne-Rhône-Alpes" },
    yearlySalary: { minimum: 45000, maximum: 55000 },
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

  it("rejects an offer none of whose contract types is accepted by a blocking criterion", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractTypes: ["fixed_term"] }));

    expect(evaluation.isRejected).toBe(true);
    expect(evaluation.failedBlockingCriteria).toEqual(["contract"]);
  });

  it("keeps an offer open to several contract types as soon as one of them is accepted", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractTypes: ["fixed_term", "freelance"] }));

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.failedBlockingCriteria).toEqual([]);
  });

  it("reports the contract type as missing when the offer lists none", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractTypes: [] }));

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.missingInformation).toEqual(["contract"]);
  });

  it("keeps an offer that fails a preference criterion but reports it as unmet", () => {
    const evaluator = new CriteriaEvaluator({
      contract: { mode: "preference", acceptedContractTypes: ["permanent"] },
    });

    const evaluation = evaluator.evaluate(buildOfferFacts({ contractTypes: ["freelance"] }));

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

    const evaluation = evaluator.evaluate(buildOfferFacts({ yearlySalary: { minimum: 35000, maximum: 42000 } }));

    expect(evaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("accepts a yearly salary range whose upper bound reaches the minimum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ yearlySalary: { minimum: 40000, maximum: 50000 } }));

    expect(evaluation.isRejected).toBe(false);
  });

  it("accepts a yearly salary exactly equal to the minimum yearly salary", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(buildOfferFacts({ yearlySalary: { minimum: 40000, maximum: 45000 } }));

    expect(evaluation.isRejected).toBe(false);
  });

  it("compares the single amount of an offer that gives only one bound", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const acceptedEvaluation = evaluator.evaluate(buildOfferFacts({ yearlySalary: { minimum: 46000 } }));
    const rejectedEvaluation = evaluator.evaluate(buildOfferFacts({ yearlySalary: { minimum: 44000 } }));

    expect(acceptedEvaluation.isRejected).toBe(false);
    expect(rejectedEvaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("compares a daily rate with the minimum daily rate, not the yearly salary", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);
    const freelanceOffer = buildOfferFacts({ contractTypes: ["freelance"] });
    delete freelanceOffer.yearlySalary;

    const acceptedEvaluation = evaluator.evaluate({ ...freelanceOffer, dailyRate: { maximum: 500 } });
    const rejectedEvaluation = evaluator.evaluate({ ...freelanceOffer, dailyRate: { maximum: 400 } });

    expect(acceptedEvaluation.isRejected).toBe(false);
    expect(rejectedEvaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("accepts a daily rate exactly equal to the minimum daily rate", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);
    const freelanceOffer = buildOfferFacts({ contractTypes: ["freelance"] });
    delete freelanceOffer.yearlySalary;

    const evaluation = evaluator.evaluate({ ...freelanceOffer, dailyRate: { minimum: 400, maximum: 450 } });

    expect(evaluation.isRejected).toBe(false);
  });

  it("accepts an offer with both a yearly salary and a daily rate as soon as one of them reaches its minimum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({
        contractTypes: ["permanent", "freelance"],
        yearlySalary: { minimum: 38000, maximum: 42000 },
        dailyRate: { minimum: 450, maximum: 550 },
      }),
    );

    expect(evaluation.isRejected).toBe(false);
  });

  it("rejects an offer with both a yearly salary and a daily rate when neither reaches its minimum", () => {
    const evaluator = new CriteriaEvaluator(allBlockingCriteria);

    const evaluation = evaluator.evaluate(
      buildOfferFacts({
        contractTypes: ["permanent", "freelance"],
        yearlySalary: { minimum: 38000, maximum: 42000 },
        dailyRate: { minimum: 350, maximum: 400 },
      }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["salary"]);
  });

  it("reports the salary as missing when the offer gives only a compensation the criterion sets no minimum for", () => {
    const evaluator = new CriteriaEvaluator({ salary: { mode: "blocking", minimumYearlySalary: 45000 } });
    const freelanceOffer = buildOfferFacts({ contractTypes: ["freelance"] });
    delete freelanceOffer.yearlySalary;

    const evaluation = evaluator.evaluate({ ...freelanceOffer, dailyRate: { maximum: 300 } });

    expect(evaluation.isRejected).toBe(false);
    expect(evaluation.missingInformation).toEqual(["salary"]);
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
    delete offerWithoutSalary.yearlySalary;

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
        contractTypes: ["fixed_term"],
        remotePolicy: "on_site",
        location: { city: "Bordeaux", departmentCode: "33", regionName: "Nouvelle-Aquitaine" },
        yearlySalary: { maximum: 30000 },
        requiredExperience: { minimumYears: 10 },
      }),
    );

    expect(evaluation.failedBlockingCriteria).toEqual(["contract", "remote", "location", "salary", "experience"]);
  });
});
