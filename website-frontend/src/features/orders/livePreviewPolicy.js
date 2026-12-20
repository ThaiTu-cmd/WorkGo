export function previewActions(session, userId, now = Date.now(), events = []) {
  if (!session || session.activeSlot == null) return { confirm: false, room: false, noShow: false };
  return {
    confirm: session.status === 'REQUESTED' && session.scheduleProposerId !== userId,
    room: session.status === 'CONFIRMED' && session.hostUserId === userId && session.roomStatus === 'NOT_CREATED',
    noShow: session.status === 'CONFIRMED' && now >= Date.parse(session.scheduledAt) + 15 * 60_000
      && events.some(event => event.type === 'CONTACT'),
  };
}
