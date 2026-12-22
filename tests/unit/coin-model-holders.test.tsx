import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { CoinModelBoard } from "../../src/components/coin-model";
import { renderWithStrata } from "../../src/testing";

describe("CoinModelBoard holders without coins", () => {
  it.each(["pair", "match"] as const)("draws the value of a drawn sum in %s", (task) => {
    renderWithStrata(
      <CoinModelBoard
        stimulus={{
          kind: "coin_model",
          task,
          instruction: "Join the purses.",
          holders: [
            { id: "a", coins: [], value: 7 },
            { id: "b", coins: [], label: "bar", value: 7 },
          ],
        }}
      />,
    );
    expect(screen.getByText("7p")).toBeInTheDocument();
    expect(screen.getByText("bar")).toBeInTheDocument();
  });
});
