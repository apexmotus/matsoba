import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button, Modal } from './ui';

// Forms register whether they have unsaved edits; navigation away is confirmed while any do.
type Ctx = { setDirty: (id: string, dirty: boolean) => void };
const DirtyContext = createContext<Ctx>({ setDirty: () => {} });

export function DirtyGuardProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirtySet] = useState<Set<string>>(new Set());

  const setDirty = useCallback((id: string, isDirty: boolean) => {
    setDirtySet((prev) => {
      if (prev.has(id) === isDirty) return prev;
      const next = new Set(prev);
      if (isDirty) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const hasDirty = dirty.size > 0;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => hasDirty && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!hasDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasDirty]);

  const value = useMemo(() => ({ setDirty }), [setDirty]);

  return (
    <DirtyContext.Provider value={value}>
      {children}
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        footer={
          <>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>Stay</Button>
            <Button
              variant="danger"
              onClick={() => {
                setDirtySet(new Set());
                blocker.proceed?.();
              }}
            >
              Discard changes
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">You have changes on this page that haven't been saved.</p>
      </Modal>
    </DirtyContext.Provider>
  );
}

/** Reports a form's dirty state to the guard; clears it when the form unmounts. */
export function useDirty(id: string, isDirty: boolean) {
  const { setDirty } = useContext(DirtyContext);
  useEffect(() => {
    setDirty(id, isDirty);
  }, [id, isDirty, setDirty]);
  useEffect(() => () => setDirty(id, false), [id, setDirty]);
}
