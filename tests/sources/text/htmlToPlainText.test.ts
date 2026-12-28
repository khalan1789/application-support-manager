import { describe, expect, it } from "vitest";
import { htmlToPlainText } from "../../../packages/sources/src/text/htmlToPlainText.ts";

describe("htmlToPlainText", () => {
  it("turns line breaks into new lines and paragraphs into blank lines", () => {
    expect(htmlToPlainText("<p>Contexte :<br />Mission longue<br>à Paris</p><p>Missions</p>")).toBe(
      "Contexte :\nMission longue\nà Paris\n\nMissions",
    );
  });

  it("removes the other tags and keeps their text", () => {
    expect(htmlToPlainText('<p><strong>Stack</strong> : <a href="https://example.com">TypeScript</a></p>')).toBe(
      "Stack : TypeScript",
    );
  });

  it("writes list items as dashed lines", () => {
    expect(htmlToPlainText("<ul><li>React</li><li>Node.js</li></ul>")).toBe("- React\n- Node.js");
  });

  it("drops the content of script and style tags", () => {
    expect(htmlToPlainText("<style>p { color: red; }</style><p>Offre</p><script>alert('x')</script>")).toBe("Offre");
  });

  it("decodes named and numeric HTML entities", () => {
    expect(htmlToPlainText("R&amp;D &lt;3 &quot;cloud&quot; l&#039;équipe l&#39;offre d&#x27;emploi 5&nbsp;jours")).toBe(
      "R&D <3 \"cloud\" l'équipe l'offre d'emploi 5 jours",
    );
  });

  it("collapses repeated spaces, trims each line and keeps at most one blank line", () => {
    expect(htmlToPlainText("<p>   Senior    developer  </p>\n\n\n<p></p><p>  Remote  </p>")).toBe(
      "Senior developer\n\nRemote",
    );
  });
});
