import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface FieldValidationOptions {
  hintId?: string;
  errorId: string;
  customError?: string | null;
}

/**
 * Implements the `validate-input-after-interaction` pattern:
 * - Tracks blur & submit attempts so errors stay hidden while typing initially.
 * - Starts every field with `aria-invalid="false"`.
 * - Links `errorId` into `aria-describedby` ONLY while invalid & visible.
 * - Applies `.user-invalid-fallback` / `.user-valid-fallback` whenever validation feedback is shown.
 */
export function useFieldValidation({ hintId, errorId, customError }: FieldValidationOptions) {
  const [interacted, setInteracted] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const [nativeInvalid, setNativeInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const syncValidity = useCallback(
    (el: HTMLInputElement | null) => {
      if (!el) return;
      el.setCustomValidity(customError || '');
      setNativeInvalid(!el.validity.valid);
    },
    [customError],
  );

  // Re-sync ValidityState after every render where `customError` changes so fixes,
  // language switches, or programmatic fills never lag by one keystroke.
  useEffect(() => {
    syncValidity(inputRef.current);
  }, [syncValidity]);

  const showInvalid = (blurred || interacted) && (nativeInvalid || Boolean(customError));
  const showValid = (blurred || interacted) && !nativeInvalid && !customError;

  const describedBy = useMemo(() => {
    const ids: string[] = [];
    if (hintId) ids.push(hintId);
    if (showInvalid) ids.push(errorId);
    return ids.length > 0 ? ids.join(' ') : undefined;
  }, [errorId, hintId, showInvalid]);

  const inputProps = {
    ref: inputRef,
    'aria-invalid': showInvalid ? ('true' as const) : ('false' as const),
    'aria-describedby': describedBy,
    'data-error': errorId,
    className: [
      'mwg-input',
      showInvalid ? 'user-invalid-fallback' : '',
      showValid ? 'user-valid-fallback' : '',
    ]
      .filter(Boolean)
      .join(' '),
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      setBlurred(true);
      setInteracted(true);
      syncValidity(e.currentTarget);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setInteracted(true);
      if (blurred) {
        syncValidity(e.currentTarget);
      }
    },
    onInvalid: (e: React.FormEvent<HTMLInputElement>) => {
      setBlurred(true);
      setInteracted(true);
      syncValidity(e.currentTarget);
    },
  };

  const reset = useCallback(() => {
    setInteracted(false);
    setBlurred(false);
    setNativeInvalid(false);
    if (inputRef.current) {
      inputRef.current.setCustomValidity('');
    }
  }, []);

  const markSubmitted = useCallback(() => {
    setBlurred(true);
    setInteracted(true);
    syncValidity(inputRef.current);
  }, [syncValidity]);

  return {
    inputRef,
    inputProps,
    showInvalid,
    markSubmitted,
    reset,
  };
}
