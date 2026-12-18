import * as migration_20261122_162525_initial from './20261122_162525_initial';
import * as migration_20261209_120000_results_value from './20261209_120000_results_value';
import * as migration_20261209_162757_gamification from './20261209_162757_gamification';
import * as migration_20261218_191403_grace_roles_student_results from './20261218_191403_grace_roles_student_results';
import * as migration_20261218_194113_wa_points from './20261218_194113_wa_points';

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
    name: '20261209_162757_gamification',
  },
  {
    up: migration_20261218_191403_grace_roles_student_results.up,
    down: migration_20261218_191403_grace_roles_student_results.down,
    name: '20261218_191403_grace_roles_student_results',
  },
  {
    up: migration_20261218_194113_wa_points.up,
    down: migration_20261218_194113_wa_points.down,
    name: '20261218_194113_wa_points'
  },
];
