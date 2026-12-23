import { describe, expectTypeOf, it } from "vite-plus/test";
import {
  EquationFromPictureBoard,
  type EquationFromPictureBoardProps,
  type EquationFromPictureStimulus,
  type TimesStimulus,
} from "../../src";

declare const times: TimesStimulus;
declare const sentences: EquationFromPictureStimulus;

describe("EquationFromPictureBoard props", () => {
  it("keeps each stimulus with its own response, in a union too (#603)", () => {
    type Any = EquationFromPictureBoardProps<EquationFromPictureStimulus | TimesStimulus>;
    expectTypeOf<{ stimulus: TimesStimulus; value: { lines: string[][] } }>().toExtend<Any>();
    expectTypeOf<{ stimulus: EquationFromPictureStimulus; value: { sentences: string[][] } }>().toExtend<Any>();
    expectTypeOf<{ stimulus: TimesStimulus; value: { sentences: string[][] } }>().not.toExtend<Any>();
    expectTypeOf<{ stimulus: EquationFromPictureStimulus; value: { lines: string[][] } }>().not.toExtend<Any>();
    // Written as an app writes it, with the stimulus type inferred.
    void (() => <EquationFromPictureBoard stimulus={times} value={{ lines: [] }} />);
    void (() => <EquationFromPictureBoard stimulus={sentences} value={{ sentences: [] }} />);
    void (() => <EquationFromPictureBoard stimulus={times} onSubmit={(r) => expectTypeOf(r.lines).not.toBeAny()} />);
    // @ts-expect-error a times sheet is not answered with sentences
    void (() => <EquationFromPictureBoard stimulus={times} value={{ sentences: [] }} />);
  });
});
