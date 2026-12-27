import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  createTaxonomyApi,
  type ColourEntry,
  type ConceptBook,
  type Material,
  type WorldFactsIn,
  type WorldGapsReport,
} from "../../src/taxonomy";
import { server } from "../utils/server";

afterEach(() => {
  document.head.querySelector("base")?.remove();
});

describe("createTaxonomyApi", () => {
  it("calls proxied /api/taxonomy/v1/* endpoints by default and returns typed payloads", async () => {
    const book: ConceptBook = {
      version: 3,
      concepts: [
        {
          id: 1,
          name: "door",
          heading: "door",
          kind: "noun",
          category: "objects",
          description: "a swinging barrier",
          meaning: "oewn-03226149-n",
          merged: {},
          plural: "doors",
          pronunciation: null,
          subject_group: "",
          variants: "",
          kind_of: ["barrier"],
          names: [],
          world: {
            variant: "",
            measure: "h",
            size_m: 2.05,
            mass_kg: 0,
            shape_hint: "box",
            restitution: 0.1,
            friction: 0.6,
            material_family: "wood",
            density_kg_m3: 700,
            typical_materials: ["wood"],
            usual_colours: ["brown"],
            affordances: ["openable"],
            wear_slot: null,
            actions: ["open"],
            states: ["open", "closed"],
            sound_actions: { use: "creak" },
            parts: [{ concept_id: 2, name: "handle", role: "grip", count: 1, joint: "hinge" }],
            basis: "typical",
            source: "test",
          },
          world_variants: {},
        },
      ],
      called: {},
    };
    const colours: ColourEntry[] = [{ name: "grey", hex: "#9e9e9e", aliases: ["gray"], basic: true }];
    const materials: Material[] = [
      {
        concept_id: 10,
        name: "oak",
        family: "wood",
        density_kg_m3: 700,
        friction: 0.5,
        restitution: 0.1,
        basis: "typical",
        source: "ref",
      },
    ];
    const gaps: WorldGapsReport = {
      checked: 1,
      with_world: 1,
      complete: 1,
      required: ["size_m", "mass_kg"],
      word_list: null,
      gaps: [],
    };
    let savedBody: WorldFactsIn | null = null;

    server.use(
      http.get("/api/taxonomy/v1/concepts", () => HttpResponse.json(book)),
      http.get("/api/taxonomy/v1/colours", () => HttpResponse.json(colours)),
      http.get("/api/taxonomy/v1/materials", () => HttpResponse.json(materials)),
      http.get("/api/taxonomy/v1/world/gaps", () => HttpResponse.json(gaps)),
      http.put("/api/taxonomy/v1/concepts/1/world", async ({ request }) => {
        savedBody = (await request.json()) as WorldFactsIn;
        return HttpResponse.json(book.concepts[0]!.world);
      }),
    );

    const api = createTaxonomyApi();
    expect(api.url("/v1/concepts")).toBe("/api/taxonomy/v1/concepts");
    expect((await api.get("/v1/concepts")).concepts[0]?.world?.states).toEqual(["open", "closed"]);
    expect(await api.get("/v1/colours")).toEqual(colours);
    expect(await api.get("/v1/materials")).toEqual(materials);
    expect(await api.get("/v1/world/gaps")).toEqual(gaps);
    await api.put("/v1/concepts/{id}/world", {
      path: { id: 1 },
      json: {
        measure: "h",
        size_m: 2.05,
        mass_kg: 0,
        states: ["open", "closed"],
        parts: [{ part_id: 2, role: "grip", count: 1, joint: "hinge" }],
        basis: "typical",
        source: "test",
      },
    });
    expect(savedBody).toMatchObject({ size_m: 2.05, states: ["open", "closed"] });
  });

  it("prepends appBase() for root-relative mounts and respects direct or cross-origin bases", async () => {
    const baseEl = document.createElement("base");
    baseEl.setAttribute("href", "/game/");
    document.head.appendChild(baseEl);

    server.use(
      http.get("/game/api/taxonomy/v1/concepts/version", () => HttpResponse.json({ version: 7 })),
      http.get("http://taxonomy.test/api/v1/concepts/version", () => HttpResponse.json({ version: 9 })),
    );

    const proxied = createTaxonomyApi();
    expect(proxied.url("/v1/concepts/version")).toBe("/game/api/taxonomy/v1/concepts/version");
    expect((await proxied.get("/v1/concepts/version")).version).toBe(7);

    const alreadyPrefixed = createTaxonomyApi("/game/api/taxonomy");
    expect(alreadyPrefixed.url("/v1/concepts/version")).toBe("/game/api/taxonomy/v1/concepts/version");
    expect((await alreadyPrefixed.get("/v1/concepts/version")).version).toBe(7);

    const direct = createTaxonomyApi("http://taxonomy.test/api/");
    expect(direct.url("/v1/concepts/version")).toBe("http://taxonomy.test/api/v1/concepts/version");
    expect((await direct.get("/v1/concepts/version")).version).toBe(9);
  });
});
