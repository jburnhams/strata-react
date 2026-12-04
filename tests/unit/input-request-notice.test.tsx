import { describe, expect, it } from "vite-plus/test";
import { render, screen } from "@testing-library/react";
import { InputRequestNotice } from "../../src";

describe("InputRequestNotice", () => {
  it("a cancelled request names what was asked and says the call may have done part of its work", () => {
    render(<InputRequestNotice tool="send_invoice" inputs={["confirm"]} outcome="cancelled" />);
    const notice = screen.getByRole("region", { name: "Cancelled" });
    expect(notice).toHaveTextContent("send_invoice asked for “confirm”, which no one answered");
    expect(notice).toHaveTextContent("It may have done part of its work, so check the result before running it again.");
  });

  it("lists several inputs with a final “and”", () => {
    render(<InputRequestNotice tool="send_invoice" inputs={["confirm", "email", "reason"]} outcome="answered" />);
    expect(screen.getByRole("region", { name: "Answered" })).toHaveTextContent(
      "send_invoice got “confirm”, “email” and “reason” and ran again.",
    );
  });

  it("says it asked for input when the server does not name the inputs", () => {
    render(<InputRequestNotice tool="send_invoice" outcome="cancelled" />);
    expect(screen.getByRole("region", { name: "Cancelled" })).toHaveTextContent(
      "send_invoice asked for input, which no one answered, so the call was cancelled.",
    );
  });

  it("a waiting request says the call waits for someone", () => {
    render(<InputRequestNotice tool="send_invoice" inputs={["confirm"]} outcome="waiting" />);
    expect(screen.getByRole("region", { name: "Waiting for an answer" })).toHaveTextContent(
      "The call waits until someone answers.",
    );
  });
});
