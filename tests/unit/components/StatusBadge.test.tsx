/** @jest-environment jsdom */
// tests/unit/components/StatusBadge.test.tsx

import { render, screen } from "@testing-library/react";
import { StatusBadge } from "@/components/evidence/StatusBadge";
import { EvidenceStatus } from "@prisma/client";

const statuses: EvidenceStatus[] = [
  "PENDING",
  "PROCESSING",
  "TAGGED",
  "ACCEPTED",
  "REJECTED",
];

describe("StatusBadge", () => {
  it.each(statuses)("renders %s status with accessible label", (status) => {
    const { container } = render(<StatusBadge status={status} />);
    const badge = container.querySelector("[aria-label]") as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.getAttribute("aria-label")).toContain("Evidence status");
  });

  it("shows spinner for PROCESSING status", () => {
    const { container } = render(<StatusBadge status="PROCESSING" />);
    const spinner = container.querySelector(".animate-spin");
    expect(spinner).toBeInTheDocument();
  });

  it("does NOT show spinner for non-PROCESSING status", () => {
    const { container } = render(<StatusBadge status="ACCEPTED" />);
    const spinner = container.querySelector(".animate-spin");
    expect(spinner).not.toBeInTheDocument();
  });

  it("renders ACCEPTED with green color class", () => {
    const { container } = render(<StatusBadge status="ACCEPTED" />);
    const badge = container.firstChild as HTMLElement;
    expect(badge.className).toContain("green");
  });

  it("renders REJECTED with red color class", () => {
    const { container } = render(<StatusBadge status="REJECTED" />);
    const badge = container.firstChild as HTMLElement;
    expect(badge.className).toContain("red");
  });
});
