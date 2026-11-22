import * as migration_20261122_162525_initial from './20261122_162525_initial';

export const migrations = [
  {
    up: migration_20261122_162525_initial.up,
    down: migration_20261122_162525_initial.down,
    name: '20261122_162525_initial'
  },
];
