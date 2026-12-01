import { describe, expect, it } from 'vitest';
import { coordinates, paymentState, confirmedLocation } from './subscriber-map.model';

describe('subscriber map payment states', () => {
  it('stays red with an older pending invoice even if more recent invoices were paid', () => {
    expect(paymentState({ pendingCount: 1, paidCount: 12 }).key).toBe('pending');
  });
  it('turns green only after the last pending invoice is paid', () => {
    expect(paymentState({ pendingCount: 0, paidCount: 13 }).key).toBe('paid');
  });
  it('does not claim payment for subscribers with no active invoices', () => {
    expect(paymentState({ pendingCount: 0, paidCount: 0 }).key).toBe('empty');
  });
  it('keeps precise coordinates returned by PostgreSQL as decimal strings', () => {
    expect(coordinates('1.213654', '-77.281123')).toEqual([1.213654, -77.281123]);
  });
  it.each([[null, null], ['', ''], [undefined, -77], [NaN, 0], [91, 0], [0, -181], ['bad', 1]])('omits unknown or invalid locations (%s, %s)', (lat, lng) => {
    expect(coordinates(lat, lng)).toBeNull();
  });
});

it.each(['city', 'street', 'neighborhood', null])('does not use approximate or unclassified points as homes: %s', locationAccuracy => {
  expect(confirmedLocation({ latitude: 1.21, longitude: -77.28, locationAccuracy })).toBe(false);
});
it.each(['address', 'manual'])('allows confirmed home locations: %s', locationAccuracy => {
  expect(confirmedLocation({ latitude: 1.21, longitude: -77.28, locationAccuracy })).toBe(true);
});
