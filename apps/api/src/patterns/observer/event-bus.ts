/**
 * DESIGN PATTERN: Observer (behavioral)
 *
 * The services publish domain events ("a booking was created", "a join request
 * was accepted") to this subject. They do not know who listens. Observers
 * subscribe to the events they care about:
 *  - NotificationObserver stores in-app notifications (FR-22 to FR-24, FR-31)
 *  - RealtimeObserver pushes live updates to open browsers with Socket.IO
 * A new reaction (email, push to the mobile app) is a new observer, with no
 * change to the booking code. This is the "notified" pattern from the course.
 */
export type DomainEvent =
  | { type: "booking.created"; bookingId: number; facilityId: number; date: string; hostId: number }
  | { type: "booking.cancelled"; bookingId: number; facilityId: number; date: string; memberIds: number[]; byStaff: boolean; reason?: string }
  | { type: "slot.blocked"; facilityId: number; date: string; startHour: number }
  | { type: "request.created"; gameId: number; requestId: number; hostId: number; fromName: string }
  | { type: "request.invited"; gameId: number; userId: number; hostName: string; sportName: string }
  | { type: "request.answered"; gameId: number; userId: number; accepted: boolean; byHost: boolean; hostId: number; name: string }
  | { type: "game.full"; gameId: number; memberIds: number[] }
  | { type: "game.reminder"; gameId: number; memberIds: number[]; label: string }
  | { type: "game.result"; gameId: number; sportName: string; changes: { userId: number; before: number; after: number }[] }
  | { type: "game.notFull"; gameId: number; hostId: number; label: string; filled: number; capacity: number };

export interface Observer {
  update(event: DomainEvent): unknown;
}

export class EventBus {
  private observers = new Set<Observer>();

  subscribe(o: Observer) {
    this.observers.add(o);
    return () => this.observers.delete(o);
  }

  /** Notify every observer; one failing observer must not break the others or the request. */
  async publish(event: DomainEvent) {
    await Promise.all(
      [...this.observers].map(async (o) => {
        try { await o.update(event); } catch (err) { console.error("observer failed", event.type, err); }
      }),
    );
  }
}

export const eventBus = new EventBus();
