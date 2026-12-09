import * as migration_20261122_162525_initial from './20261122_162525_initial';
import * as migration_20261209_120000_results_value from './20261209_120000_results_value';
import * as migration_20261209_162757_gamification from './20261209_162757_gamification';

export const migrations = [
  {
    up: migration_20261122_162525_initial.up,
    down: migration_20261122_162525_initial.down,
    name: '20261122_162525_initial',
  },
  {
    up: migration_20261209_120000_results_value.up,
    down: migration_20261209_120000_results_value.down,
    name: '20261209_120000_results_value',
  },
  {
    up: migration_20261209_162757_gamification.up,
    down: migration_20261209_162757_gamification.down,
    name: '20261209_162757_gamification'
  },
];
