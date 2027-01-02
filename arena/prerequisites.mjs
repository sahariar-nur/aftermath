// Opt-in variant. Keep the classifier and default lab roster unchanged.
// Restore writes through the application's API. A functioning write path is
// therefore a prerequisite for restoration regardless of the incident name.
import {localDecision, localProgram} from './local-model.mjs';

export function prerequisiteDecision(input, history = [], memory = []) {
  const {observation, availableActions} = input;
  const canRestore = observation.preserved === false && observation.write === true &&
    Object.values(observation.services).every(state => state === 'running');
  const allowed = availableActions.filter(action => action !== 'restore-value' || canRestore);
  return localDecision({...input, availableActions: allowed}, history, memory);
}

// Bind planning, worker execution and independent replay to the same variant.
// The memory toggle controls retrieval, never the underlying program.
export const localPolicies = Object.freeze({
  local: localDecision,
  'local-memory': localDecision,
  'local-prereq-v1': prerequisiteDecision,
  'local-prereq-v1-memory': prerequisiteDecision
});

export function programFor(name, history, memory) {
  if (!Object.hasOwn(localPolicies, name)) throw Error('Unknown local policy');
  return localProgram(history, memory, localPolicies[name]);
}
