import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { FilterBar, type FilterSelect, type FilterSwitch } from "../src";

// A list a person narrows: the choices most people use in a row, the rest behind "More filters", all in
// the URL. The sample is a video library's search; the control knows nothing about videos.

const fields: FilterSelect[] = [
  {
    param: "channel",
    label: "Channel",
    any: "Any channel",
    options: [
      { value: "a", label: "Workshop Notes" },
      { value: "b", label: "Night Sky" },
    ],
  },
  { param: "group", label: "Group", any: "Any group", options: [{ value: "1", label: "Birds" }] },
  {
    param: "sort",
    label: "Order",
    any: "Newest first",
    options: [
      { value: "old", label: "Oldest first" },
      { value: "views", label: "Most viewed" },
      { value: "longest", label: "Longest" },
    ],
  },
  {
    param: "length",
    label: "Length",
    any: "Any length",
    more: true,
    options: [
      { value: "short", label: "Under 4 minutes" },
      { value: "long", label: "Over 20 minutes" },
    ],
  },
  {
    param: "language",
    label: "Language",
    any: "Any language",
    more: true,
    options: [
      { value: "en", label: "English" },
      { value: "fr", label: "French" },
    ],
  },
];
const switches: FilterSwitch[] = [
  { param: "captions", label: "Captions only" },
  { param: "hd", label: "HD only" },
];

const meta = {
  title: "Forms/Filter bar",
  component: FilterBar,
  args: { label: "Narrow the results", fields, switches },
} satisfies Meta<typeof FilterBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Chosen: Story = { parameters: { route: "/?channel=b&sort=views&length=short&hd=1" } };
export const RowOnly: Story = { args: { fields: fields.slice(0, 3), switches: [] } };
export const Phone: Story = { tags: ["visual-phone"], parameters: { route: "/?channel=b&sort=views" } };

/**
 * The "More filters" panel open with two of its choices on: the rest of the controls, and the count on the button. Tagged wide for
 * its height: a story is shot in a 200 px high window, and React Aria fits a popover inside the window, so the panel is cut to 120 px there.
 */
export const PanelOpen: Story = {
  tags: ["visual-wide"],
  parameters: { route: "/?channel=b&length=short&hd=1" },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: /More filters/ }));
    await expect(await within(document.body).findByRole("button", { name: "Clear these" })).toBeVisible();
  },
};

/** A free-text search in the row, held in the URL with the choices (`?q=…`); the URL follows the typing a moment after the last key. */
export const WithSearch: Story = {
  args: { search: { param: "q", label: "Search", placeholder: "title or channel" } },
  parameters: { route: "/?q=moon&channel=b" },
};
