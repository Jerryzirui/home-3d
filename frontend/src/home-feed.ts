// The home switcher in the panel's bar: whether an editor has it on, and then the homes by name. Kept by Home Assistant for
// every home and told at once and at every change (home_3d/homes/switcher/subscribe), to people who may only view too.

import { subscribeHomeChoice, type HomeChoice } from "./api.ts";
import type { HomeAssistant } from "./types.ts";

export class HomeFeed {
  /** null: this Home Assistant has no switcher (an older one); undefined: not known yet. */
  now: HomeChoice | null | undefined;
  private off: Promise<(() => void) | void> | null = null;
  private readonly changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  follow(hass: HomeAssistant): void {
    this.off ??= subscribeHomeChoice(hass, this.tell).catch(() => this.tell(null));
  }

  stop(): void {
    void this.off?.then((off) => off?.());
    this.off = null;
  }

  /** Someone who may only view stays in a home chosen here while the switcher is on, or not known yet. */
  get lets(): boolean {
    return this.now === undefined || !!this.now?.on;
  }

  private readonly tell = (now: HomeChoice | null): void => {
    this.now = now;
    this.changed();
  };
}
