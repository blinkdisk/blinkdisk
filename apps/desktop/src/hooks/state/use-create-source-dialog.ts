import type { ZCreateSourceFormType } from "@blinkdisk/schemas/source";
import {
  type DraftSourcePolicyTarget,
  isPolicyTargetEqual,
} from "@desktop/lib/policy-target";
import type { SourceSelection } from "@desktop/lib/source-selection";
import { Store, useStore } from "@tanstack/react-store";

type DialogState = {
  id: number;
  isOpen: boolean;
  defaultValues: Partial<ZCreateSourceFormType> | null;
  batch?: { items: SourceSelection[]; index: number };
  waitingFor?: DraftSourcePolicyTarget;
};

let nextId = 0;
const initialState: DialogState = {
  id: 0,
  isOpen: false,
  defaultValues: null,
};
const store = new Store<DialogState>(initialState);

function reset() {
  store.setState(() => initialState);
}

function openCreateSource(
  values?: Partial<ZCreateSourceFormType> | SourceSelection[],
) {
  if (store.state.isOpen) return;
  if (store.state.waitingFor) {
    resume();
    return;
  }
  if (Array.isArray(values) && !values.length) return;
  store.setState(() => ({
    id: ++nextId,
    isOpen: true,
    defaultValues: Array.isArray(values)
      ? (values[0] ?? null)
      : (values ?? null),
    batch:
      Array.isArray(values) && values.length > 1
        ? { items: values, index: 0 }
        : undefined,
  }));
}

function resume() {
  store.setState((state) => ({
    ...state,
    isOpen: true,
    waitingFor: undefined,
  }));
}

export function useCreateSourceDialog() {
  const state = useStore(store);

  // Delayed validation, mutations and closing animations belong to one review.
  const isCurrent = () => store.state === state && state.isOpen;

  function close() {
    if (store.state !== state) return;
    if (state.waitingFor) reset();
    else store.setState(() => ({ ...state, isOpen: false }));
  }

  function advance(draft?: DraftSourcePolicyTarget) {
    if (!isCurrent()) return;
    const { batch } = state;
    const next = batch?.items[batch.index + 1];
    if (!batch || !next) {
      close();
      return;
    }

    store.setState(() => ({
      id: ++nextId,
      isOpen: !draft,
      defaultValues: next,
      batch: { ...batch, index: batch.index + 1 },
      waitingFor: draft,
    }));
  }

  function resumeDraft(target: DraftSourcePolicyTarget) {
    if (store.state !== state || !state.waitingFor) return;
    if (isPolicyTargetEqual(target, state.waitingFor)) resume();
  }

  function onClosed() {
    const current = store.state;
    if (current.id === state.id && !current.isOpen && !current.waitingFor)
      reset();
  }

  return {
    ...state,
    openCreateSource,
    advance,
    resumeDraft,
    isCurrent,
    close,
    onClosed,
    reset,
  };
}
