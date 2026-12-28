const PAYLOAD_SCRIPT_PATTERN = /<script\b[^>]*\bid="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/;

const UNWRAPPED_TAGS = new Set(["Reactive", "ShallowReactive", "Ref", "ShallowRef"]);

const NEGATIVE_INDEX_CONSTANTS = new Map<number, number | undefined>([
  [-1, undefined],
  [-2, undefined],
  [-3, Number.NaN],
  [-4, Number.POSITIVE_INFINITY],
  [-5, Number.NEGATIVE_INFINITY],
  [-6, -0],
]);

function extractSerializedPayload(pageHtml: string): string {
  const payloadMatch = PAYLOAD_SCRIPT_PATTERN.exec(pageHtml);
  const serializedPayload = payloadMatch?.[1];
  if (serializedPayload === undefined) {
    throw new Error("The page has no __NUXT_DATA__ payload");
  }
  return serializedPayload;
}

/** Rebuilds the values of a devalue flat list, where numbers inside containers are indexes of that list. */
class PayloadHydrator {
  private readonly flatValues: unknown[];
  private readonly hydratedByIndex = new Map<number, unknown>();

  constructor(flatValues: unknown[]) {
    this.flatValues = flatValues;
  }

  hydrate(valueIndex: number): unknown {
    if (valueIndex < 0) {
      return NEGATIVE_INDEX_CONSTANTS.get(valueIndex);
    }
    if (this.hydratedByIndex.has(valueIndex)) {
      return this.hydratedByIndex.get(valueIndex);
    }
    const flatValue = this.flatValues[valueIndex];
    if (Array.isArray(flatValue)) {
      return this.hydrateArray(valueIndex, flatValue as unknown[]);
    }
    if (typeof flatValue === "object" && flatValue !== null) {
      return this.hydrateObject(valueIndex, flatValue as Record<string, unknown>);
    }
    this.hydratedByIndex.set(valueIndex, flatValue);
    return flatValue;
  }

  private hydrateArray(valueIndex: number, flatArray: unknown[]): unknown {
    const tag = flatArray[0];
    if (typeof tag === "string") {
      return this.hydrateTaggedArray(valueIndex, tag, flatArray[1]);
    }
    const hydratedArray: unknown[] = [];
    this.hydratedByIndex.set(valueIndex, hydratedArray);
    for (const childIndex of flatArray) {
      hydratedArray.push(this.hydrateChild(childIndex));
    }
    return hydratedArray;
  }

  private hydrateTaggedArray(valueIndex: number, tag: string, tagArgument: unknown): unknown {
    let hydratedValue: unknown;
    if (UNWRAPPED_TAGS.has(tag)) {
      hydratedValue = this.hydrateChild(tagArgument);
    } else if (tag === "Date" && (typeof tagArgument === "string" || typeof tagArgument === "number")) {
      hydratedValue = new Date(tagArgument);
    }
    this.hydratedByIndex.set(valueIndex, hydratedValue);
    return hydratedValue;
  }

  private hydrateObject(valueIndex: number, flatObject: Record<string, unknown>): unknown {
    const hydratedObject: Record<string, unknown> = {};
    this.hydratedByIndex.set(valueIndex, hydratedObject);
    for (const [propertyName, childIndex] of Object.entries(flatObject)) {
      const hydratedChild = this.hydrateChild(childIndex);
      if (hydratedChild !== undefined) {
        hydratedObject[propertyName] = hydratedChild;
      }
    }
    return hydratedObject;
  }

  private hydrateChild(childIndex: unknown): unknown {
    return typeof childIndex === "number" ? this.hydrate(childIndex) : childIndex;
  }
}

export function parseNuxtPayload(pageHtml: string): unknown {
  const flatValues: unknown = JSON.parse(extractSerializedPayload(pageHtml));
  if (!Array.isArray(flatValues)) {
    throw new Error("The __NUXT_DATA__ payload is not a list");
  }
  return new PayloadHydrator(flatValues as unknown[]).hydrate(0);
}
