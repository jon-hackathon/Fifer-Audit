/** @jest-environment jsdom */
// tests/unit/components/TagBadge.test.tsx

import { render, screen } from "@testing-library/react";
import { TagBadge } from "@/components/evidence/TagBadge";
import { NistFamily, TagStatus } from "@prisma/client";

describe("TagBadge", () => {
  it("renders family code as text", () => {
    render(<TagBadge family={"AC" as NistFamily} status={"AI_SUGGESTED" as TagStatus} />);
    expect(screen.getByText("AC")).toBeInTheDocument();
  });

  it("has aria-label with family and status", () => {
    const { container } = render(
      <TagBadge
        family={"AU" as NistFamily}
        status={"ACCEPTED" as TagStatus}
        controlIds={["AU-2", "AU-6"]}
      />
    );
    const badge = container.querySelector("[aria-label]") as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.getAttribute("aria-label")).toContain("AU");
    expect(badge.getAttribute("aria-label")).toContain("AU-2");
  });

  it("applies line-through style for REJECTED tags", () => {
    const { container } = render(
      <TagBadge family={"AC" as NistFamily} status={"REJECTED" as TagStatus} />
    );
    const badge = container.firstChild as HTMLElement;
    expect(badge.className).toContain("line-through");
  });

  it("applies ring style for ACCEPTED tags", () => {
    const { container } = render(
      <TagBadge family={"CM" as NistFamily} status={"ACCEPTED" as TagStatus} />
    );
    const badge = container.firstChild as HTMLElement;
    expect(badge.className).toContain("ring-2");
  });

  it("renders without controlIds prop", () => {
    expect(() =>
      render(<TagBadge family={"RA" as NistFamily} status={"AI_SUGGESTED" as TagStatus} />)
    ).not.toThrow();
  });
});
