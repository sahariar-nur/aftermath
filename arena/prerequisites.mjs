// Offline ablation only. Leave the published policy and lab-v3 evidence intact.
// Restore writes through the application's API. A functioning write path is
// therefore a prerequisite for restoration regardless of the incident name.
import {localDecision} from './local-model.mjs';

export function prerequisiteDecision(input, history = [], memory = []) {
  const {observation, availableActions} = input;
  const canRestore = observation.preserved === false && observation.write === true &&
    Object.values(observation.services).every(state => state === 'running');
  const allowed = availableActions.filter(action => action !== 'restore-value' || canRestore);
  return localDecision({...input, availableActions: allowed}, history, memory);
}
