import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert: mocks.insert, update: mocks.update }) },
}));

import { clearAll, getAll, upsert } from "@/lib/store";
import { deleteReminder } from "@/lib/reminders";

describe("Deleting a reminder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearAll();
    mocks.insert.mockResolvedValue({ error: null });
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockResolvedValue({ error: null });
  });

  it("blanks the reminder fields and keeps the rest of the offer", async () => {
    await upsert("offres", { prenom: "Mickael", modele: "C3", rappelDate: "2026-12-10T09:00", rappelRaison: "Relancer" });
    const item = getAll("offres")[0];
    if (!item) throw new Error("offer missing");

    await deleteReminder("offres", item);

    const after = getAll("offres")[0];
    expect(after?.rappelDate).toBe("");
    expect(after?.rappelRaison).toBe("");
    expect(after?.prenom).toBe("Mickael");
    expect(after?.modele).toBe("C3");
    expect(mocks.update).toHaveBeenCalledWith({
      data: { prenom: "Mickael", modele: "C3", rappelDate: "", rappelRaison: "", rappelNotified: false },
    });
  });

  it("leaves the reminder of another order untouched", async () => {
    await upsert("commandes", { modele: "C4", rappelDate: "2026-12-11T09:00", rappelRaison: "Livraison" });
    await upsert("commandes", { modele: "C5", rappelDate: "2026-12-12T09:00", rappelRaison: "Papiers" });
    const target = getAll("commandes").find((i) => i.modele === "C4");
    if (!target) throw new Error("order missing");

    await deleteReminder("commandes", target);

    expect(getAll("commandes").find((i) => i.modele === "C4")?.rappelDate).toBe("");
    expect(getAll("commandes").find((i) => i.modele === "C5")?.rappelDate).toBe("2026-12-12T09:00");
  });
});
