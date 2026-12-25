import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { clearReportedError, DataView, ErrorNotice, reportError } from "../src";

const meta = {
  title: "Feedback/ErrorBoundary",
  tags: ["visual-wide"],
  beforeEach: () => () => clearReportedError(),
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Broken(): React.ReactNode {
  throw new TypeError("Cannot read properties of null (reading 'verdict')");
}

/** One section cannot draw its data: it says so in its place, and the rest of the page stays. */
export const SectionFailed: Story = {
  tags: ["no-visual"], // it throws on purpose, which a shot counts as a failure
  render: () => (
    <div className="grid max-w-xl gap-4">
      <h2 className="type-heading">Library check</h2>
      <DataView state={{ status: "ready", data: 1 }} isEmpty={() => false} skeleton={null} empty={null}>
        {() => <Broken />}
      </DataView>
      <p className="type-body">The rest of the page still works.</p>
    </div>
  ),
};

function Report() {
  React.useEffect(() => reportError(new Error("The upload worker stopped.")), []);
  return null;
}

/** An error nothing on the page can show: the notice, with its details. */
export const Notice: Story = {
  render: () => (
    <>
      <Report />
      <ErrorNotice />
    </>
  ),
};
