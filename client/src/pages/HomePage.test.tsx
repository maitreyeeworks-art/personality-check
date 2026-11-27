import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "./HomePage";

vi.mock("../api", () => ({
  getQuestions: vi.fn().mockResolvedValue([])
}));

describe("HomePage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("requires consent before saving the name or starting the assessment", () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Name or alias"), { target: { value: "Avery" } });
    fireEvent.click(screen.getByRole("button", { name: /start the assessment/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/accept the consent/i);
    expect(localStorage.getItem("pqa_name")).toBeNull();
  });

  it("stores consent, alias, and a response draft in this tab before navigating", () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Name or alias"), { target: { value: "  Avery  " } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /start the assessment/i }));
    expect(localStorage.getItem("pqa_name")).toBe("Avery");
    expect(localStorage.getItem("pqa_consent")).toBe("accepted");
    expect(sessionStorage.getItem("pqa_answers")).toBe("{}");
    expect(localStorage.getItem("pqa_answers")).toBeNull();
  });
});
