import { useCallback, useMemo, useRef, useState } from 'react';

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
 * - Applies `.user-invalid-fallback` / `.user-valid-fallback` when `:user-invalid` is unsupported.
 */
export function useFieldValidation({ hintId, errorId, customError }: FieldValidationOptions) {
  const [interacted, setInteracted] = useState(false);
  const [blurred, setBlurred] = useState(false);
  const [nativeInvalid, setNativeInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const supportsUserInvalid = useMemo(
    () =>
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('selector(:user-invalid)'),
    [],
  );

  const evaluate = useCallback(
    (el: HTMLInputElement | null) => {
      if (!el) return;
      if (customError) {
        el.setCustomValidity(customError);
      } else {
        el.setCustomValidity('');
      }
      setNativeInvalid(!el.validity.valid);
    },
    [customError],
  );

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
      !supportsUserInvalid && showInvalid ? 'user-invalid-fallback' : '',
      !supportsUserInvalid && showValid ? 'user-valid-fallback' : '',
    ]
      .filter(Boolean)
      .join(' '),
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      setBlurred(true);
      setInteracted(true);
      evaluate(e.currentTarget);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setInteracted(true);
      if (blurred) {
        evaluate(e.currentTarget);
      }
    },
    onInvalid: (e: React.FormEvent<HTMLInputElement>) => {
      setBlurred(true);
      setInteracted(true);
      evaluate(e.currentTarget);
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
    evaluate(inputRef.current);
  }, [evaluate]);

  return {
    inputRef,
    inputProps,
    showInvalid,
    markSubmitted,
    reset,
  };
}
