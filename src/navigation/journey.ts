import type { Navigator, Place } from './navigator';

/** How close the cards must be to one stage of a journey before the next begins, so it never halts. */
const NEAR = 0.1;

interface Trip {
  from: Place;
  to: Place;
  /** False for a move through the browser's history, which leaves no way back of its own. */
  link?: boolean;
}

const same = (a: Place | undefined, b: Place | undefined): boolean => a?.id === b?.id && a?.level === b?.level;

/**
 * Travels along links: out until both ends share a view, across, then in. Like the navigator it only
 * sets targets. The springs do the moving, so a journey can change direction at any moment.
 */
export class Journey {
  private stages: (() => void)[] = [];
  private trip: Trip | undefined;
  private stagesTo: Place | undefined;
  /** Links followed and not yet returned from, oldest first. */
  private readonly followed: Trip[] = [];

  /** `highest` is the level closest to the topic that a link may arrive at. */
  constructor(
    private readonly nav: Navigator,
    private readonly highest: () => number = () => 0,
  ) {}

  /** The link being travelled right now, in the direction it was followed. */
  get current(): { from: string; to: string } | undefined {
    return this.trip && { from: this.trip.from.id, to: this.trip.to.id };
  }

  /** Where the journey that is under way ends. */
  get heading(): Place | undefined {
    return this.trip && this.stagesTo;
  }

  /** Whether that link is being travelled back to where it was followed from. */
  get returning(): boolean {
    return this.trip !== undefined && this.trip !== this.followed.at(-1);
  }

  /** The card that `back` would return to, if any. */
  get returnsTo(): string | undefined {
    const last = this.followed.at(-1);
    // Someone who has gone deeper since arriving first comes back up, one level at a time.
    return last && (this.trip || this.nav.place().level <= last.to.level) ? last.from.id : undefined;
  }

  /** The place `back` would return to, if any. */
  get wayBack(): Place | undefined {
    return this.returnsTo === undefined ? undefined : this.followed.at(-1)?.from;
  }

  /**
   * Goes to a place in the browser's history. `cameFrom` is where `back` returned to from there, so
   * Escape does the same as when you were there before.
   */
  visit(to: Place, cameFrom: Place | undefined, direct = false): void {
    // Back over the last link is the same as Escape.
    const returns = this.wayBack && same(this.wayBack, to) && this.back(direct);
    this.remember(to, cameFrom);
    if (!returns) this.travel({ from: this.nav.place(), to, link: false }, to, direct);
  }

  /** Makes the way back right for being at a place in the browser's history. */
  remember(at: Place, cameFrom: Place | undefined): void {
    const left = this.followed.findIndex(({ from }) => same(from, at));
    if (left >= 0) this.followed.length = left;
    // Without a way back, forget every link that Escape would still return along from this level.
    const deepest = cameFrom ? at.level : at.level - 1;
    while ((this.followed.at(-1)?.to.level ?? -1) > deepest) this.followed.pop();
    if (cameFrom && !same(this.followed.at(-1)?.from, cameFrom)) {
      this.followed.push({ from: cameFrom, to: { ...at } });
    }
  }

  /** `direct` skips the way there, for people who prefer reduced motion. */
  follow(id: string, direct = false): void {
    const depth = this.nav.pathTo(id).length - 1;
    if (depth < 0) return;
    const trip = { from: this.nav.place(), to: { id, level: Math.max(this.highest(), depth - 1) } };
    this.followed.push(trip);
    this.travel(trip, trip.to, direct);
  }

  /** Returns to the card the last link was followed from. False if there is nothing to return to. */
  back(direct = false): boolean {
    if (this.returnsTo === undefined) return false;
    const trip = this.followed.pop();
    if (!trip) return false;
    this.travel(trip, trip.from, direct);
    return true;
  }

  /** Call while moving, with the largest distance left. True if the journey entered a new stage. */
  advance(distance: number): boolean {
    if (!this.trip || distance > NEAR) return false;
    const next = this.stages.shift();
    if (next) next();
    else this.trip = undefined;
    return true;
  }

  /** Stops on the way without changing depth. This is now where the link led, so `back` still works. */
  stop(): void {
    if (this.trip && this.trip === this.followed.at(-1)) {
      this.trip.to.level = Math.min(this.trip.to.level, this.nav.place().level);
    }
    this.stages = [];
    this.trip = undefined;
  }

  /** The person zoomed by hand: stop here, and forget links whose arrival point they have left. */
  interrupt(): void {
    const { id, level } = this.nav.place();
    const last = this.followed.at(-1);
    // Broken off before leaving on the way back: that link has still been followed.
    if (this.trip && this.trip.link !== false && this.trip !== last && same(this.trip.to, { id, level })) {
      this.followed.push(this.trip);
    }
    // Broken off before leaving: there is nothing to return to.
    if (last && this.trip === last && last.from.id === id && last.from.level === level) this.followed.pop();
    this.stages = [];
    this.trip = undefined;
    while ((this.followed.at(-1)?.to.level ?? 0) > level) this.followed.pop();
  }

  private travel(trip: Trip, to: Place, direct: boolean): void {
    const from = this.nav.place();
    const there = this.nav.pathTo(to.id);
    const shared = this.nav.pathTo(from.id).filter((card, index) => card === there[index]).length - 1;
    const meet = Math.min(shared, from.level, to.level);
    const stages = [() => this.nav.goTo(to)];
    // Skip what is already done or under way, so turning back halfway answers at once.
    if (!direct && shared <= meet) stages.unshift(() => this.nav.goTo({ id: to.id, level: meet }));
    if (!direct && from.level > meet) stages.unshift(() => this.nav.zoomTo(meet));
    this.trip = trip;
    this.stagesTo = to;
    this.stages = stages;
    this.stages.shift()?.();
  }
}
