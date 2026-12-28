type PathRule = { isAllow: boolean; patternLength: number; matcher: RegExp };

type RobotsGroup = { agents: string[]; rules: PathRule[]; crawlDelaySeconds: number | undefined };

const GENERIC_AGENT = "*";

function stripComment(line: string): string {
  const commentStart = line.indexOf("#");
  return (commentStart === -1 ? line : line.slice(0, commentStart)).trim();
}

function compilePattern(pattern: string): RegExp {
  const isAnchoredAtEnd = pattern.endsWith("$");
  const patternBody = isAnchoredAtEnd ? pattern.slice(0, -1) : pattern;
  const regexBody = patternBody
    .split("*")
    .map((literalPart) => literalPart.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${regexBody}${isAnchoredAtEnd ? "$" : ""}`);
}

function parseCrawlDelay(value: string): number | undefined {
  const seconds = Number(value);
  return value !== "" && Number.isFinite(seconds) ? seconds : undefined;
}

function splitDirective(line: string): { name: string; value: string } | undefined {
  const separatorIndex = line.indexOf(":");
  if (separatorIndex === -1) {
    return undefined;
  }
  return {
    name: line.slice(0, separatorIndex).trim().toLowerCase(),
    value: line.slice(separatorIndex + 1).trim(),
  };
}

function readGroups(robotsText: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let currentGroup: RobotsGroup | undefined;
  let hasCurrentGroupRules = false;

  for (const rawLine of robotsText.split(/\r?\n/)) {
    const directive = splitDirective(stripComment(rawLine));
    if (directive === undefined) {
      continue;
    }
    if (directive.name === "user-agent") {
      if (currentGroup === undefined || hasCurrentGroupRules) {
        currentGroup = { agents: [], rules: [], crawlDelaySeconds: undefined };
        hasCurrentGroupRules = false;
        groups.push(currentGroup);
      }
      currentGroup.agents.push(directive.value.toLowerCase());
    } else if (currentGroup !== undefined) {
      hasCurrentGroupRules = addDirective(currentGroup, directive) || hasCurrentGroupRules;
    }
  }
  return groups;
}

/** Returns true when the directive is a rule line (allow, disallow or crawl-delay). */
function addDirective(group: RobotsGroup, directive: { name: string; value: string }): boolean {
  if (directive.name === "allow" || directive.name === "disallow") {
    if (directive.value !== "") {
      group.rules.push({
        isAllow: directive.name === "allow",
        patternLength: directive.value.length,
        matcher: compilePattern(directive.value),
      });
    }
    return true;
  }
  if (directive.name === "crawl-delay") {
    group.crawlDelaySeconds = parseCrawlDelay(directive.value);
    return true;
  }
  return false;
}

function selectGroups(groups: RobotsGroup[], userAgentToken: string): RobotsGroup[] {
  const ownGroups = groups.filter((group) => group.agents.includes(userAgentToken.toLowerCase()));
  if (ownGroups.length > 0) {
    return ownGroups;
  }
  return groups.filter((group) => group.agents.includes(GENERIC_AGENT));
}

function firstCrawlDelay(groups: RobotsGroup[]): number | undefined {
  return groups.find((group) => group.crawlDelaySeconds !== undefined)?.crawlDelaySeconds;
}

/** The robots.txt rules that apply to one robot (RFC 9309 matching: longest rule wins, allow wins a tie). */
export class RobotsRules {
  readonly crawlDelaySeconds: number | undefined;
  private readonly rules: PathRule[];

  private constructor(rules: PathRule[], crawlDelaySeconds: number | undefined) {
    this.rules = rules;
    this.crawlDelaySeconds = crawlDelaySeconds;
  }

  static parse(robotsText: string, userAgentToken: string): RobotsRules {
    const selectedGroups = selectGroups(readGroups(robotsText), userAgentToken);
    const rules = selectedGroups.flatMap((group) => group.rules);
    return new RobotsRules(rules, firstCrawlDelay(selectedGroups));
  }

  static allowAll(): RobotsRules {
    return new RobotsRules([], undefined);
  }

  static disallowAll(): RobotsRules {
    return new RobotsRules([{ isAllow: false, patternLength: 1, matcher: compilePattern("/") }], undefined);
  }

  isAllowed(pathWithQuery: string): boolean {
    let bestRule: PathRule | undefined;
    for (const rule of this.rules) {
      if (!rule.matcher.test(pathWithQuery)) {
        continue;
      }
      if (
        bestRule === undefined ||
        rule.patternLength > bestRule.patternLength ||
        (rule.patternLength === bestRule.patternLength && rule.isAllow && !bestRule.isAllow)
      ) {
        bestRule = rule;
      }
    }
    return bestRule === undefined || bestRule.isAllow;
  }
}
