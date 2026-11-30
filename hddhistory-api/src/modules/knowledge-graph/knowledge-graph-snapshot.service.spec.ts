import { ServiceUnavailableException } from '@nestjs/common';

import { KgSnapshotRows } from './interface/kg-snapshot.interface';
import {
  KG_SNAPSHOT_UNAVAILABLE_MESSAGE,
  KnowledgeGraphSnapshotService,
} from './knowledge-graph-snapshot.service';

const T0 = new Date('2026-09-30T08:00:00.000Z').getTime();
const MINUTE = 60 * 1000;

function graph(name: string): KgSnapshotRows {
  return {
    entities: [{ id: 'e1', type: 'figure', name }],
    relations: [],
    periods: [],
    sources: [],
    claims: [],
  };
}

function makeService() {
  const repository = { loadSnapshot: jest.fn() };
  const service = new KnowledgeGraphSnapshotService(repository as any);
  // Silence the Nest logger in test output.
  (service as any).logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { service, repository };
}

/** Lets a background reload settle. */
const flush = () => new Promise(resolve => setImmediate(resolve));

describe('KnowledgeGraphSnapshotService', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(T0);
  });
  afterEach(() => jest.useRealTimers());

  it('loads lazily on first use and shares one load between callers', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot.mockResolvedValue(graph('A'));

    expect(repository.loadSnapshot).not.toHaveBeenCalled();
    const [a, b] = await Promise.all([service.get(), service.get()]);

    expect(repository.loadSnapshot).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(a.entities.get('e1')?.name).toBe('A');
  });

  it('serves the cached snapshot inside the 10-minute window', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot.mockResolvedValue(graph('A'));

    const first = await service.get();
    jest.setSystemTime(T0 + 9 * MINUTE);
    const second = await service.get();

    expect(second).toBe(first);
    expect(repository.loadSnapshot).toHaveBeenCalledTimes(1);
  });

  it('after 10 minutes returns the old snapshot and reloads in the background', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot
      .mockResolvedValueOnce(graph('A'))
      .mockResolvedValueOnce(graph('B'));

    await service.get();
    jest.setSystemTime(T0 + 10 * MINUTE);

    const stale = await service.get();
    expect(stale.entities.get('e1')?.name).toBe('A');
    expect(repository.loadSnapshot).toHaveBeenCalledTimes(2);

    await flush();
    const fresh = await service.get();
    expect(fresh.entities.get('e1')?.name).toBe('B');
    expect(repository.loadSnapshot).toHaveBeenCalledTimes(2);
  });

  it('throws 503 with the Vietnamese message when nothing is loaded and Neo4j fails', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot.mockRejectedValue(new Error('connection refused'));

    const error = await service.get().catch(e => e);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.message).toBe(KG_SNAPSHOT_UNAVAILABLE_MESSAGE);
  });

  it('retries the first load on the next call after a failure', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(graph('A'));

    await expect(service.get()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    const snapshot = await service.get();

    expect(snapshot.entities.get('e1')?.name).toBe('A');
  });

  it('keeps the old snapshot when a background reload fails, and backs off', async () => {
    const { service, repository } = makeService();
    repository.loadSnapshot
      .mockResolvedValueOnce(graph('A'))
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(graph('B'));

    const first = await service.get();
    jest.setSystemTime(T0 + 11 * MINUTE);
    expect(await service.get()).toBe(first);
    await flush();

    // Still the old one, and no new attempt inside the back-off window.
    expect(await service.get()).toBe(first);
    expect(repository.loadSnapshot).toHaveBeenCalledTimes(2);

    jest.setSystemTime(T0 + 12 * MINUTE + 1);
    expect(await service.get()).toBe(first);
    await flush();
    expect((await service.get()).entities.get('e1')?.name).toBe('B');
    expect(repository.loadSnapshot).toHaveBeenCalledTimes(3);
  });
});
