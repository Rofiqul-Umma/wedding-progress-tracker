import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { FormDescriptor } from '@presentation/components/forms/types';

export type TaskDetailVariant = 'dashboard' | 'preview';

/** Which entity a read-only preview dialog should show. */
export type PreviewTarget =
  | { kind: 'task'; id: string; variant?: TaskDetailVariant }
  | { kind: 'vendor'; id: string }
  | { kind: 'shopping'; id: string }
  | { kind: 'seserahan'; id: string }
  | { kind: 'guest'; id: string }
  | { kind: 'note'; id: string };

/** Target for the sticky note editor modal (empty object creates a new note). */
export interface NoteEditorTarget {
  noteId?: string;
}

/** A full-size image shown over the app (attachment / reference photo). */
export interface ImageView {
  src: string;
  alt: string;
}

interface UiContextValue {
  form: FormDescriptor | null;
  openForm: (f: FormDescriptor) => void;
  closeForm: () => void;
  noteEditor: NoteEditorTarget | null;
  openNoteEditor: (noteId?: string) => void;
  closeNoteEditor: () => void;
  preview: PreviewTarget | null;
  openPreview: (p: PreviewTarget) => void;
  closePreview: () => void;
  image: ImageView | null;
  openImage: (src: string, alt: string) => void;
  closeImage: () => void;
  shareOpen: boolean;
  openShare: () => void;
  closeShare: () => void;
  navOpen: boolean;
  openNav: () => void;
  closeNav: () => void;
}

const UiContext = createContext<UiContextValue | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [form, setForm] = useState<FormDescriptor | null>(null);
  const [noteEditor, setNoteEditor] = useState<NoteEditorTarget | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [image, setImage] = useState<ImageView | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const openForm = useCallback((f: FormDescriptor) => setForm(f), []);
  const closeForm = useCallback(() => setForm(null), []);
  const openNoteEditor = useCallback((noteId?: string) => setNoteEditor({ noteId }), []);
  const closeNoteEditor = useCallback(() => setNoteEditor(null), []);
  const openPreview = useCallback((p: PreviewTarget) => setPreview(p), []);
  const closePreview = useCallback(() => setPreview(null), []);
  const openImage = useCallback((src: string, alt: string) => setImage({ src, alt }), []);
  const closeImage = useCallback(() => setImage(null), []);
  const openShare = useCallback(() => setShareOpen(true), []);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const openNav = useCallback(() => setNavOpen(true), []);
  const closeNav = useCallback(() => setNavOpen(false), []);

  const value = useMemo(
    () => ({
      form,
      openForm,
      closeForm,
      noteEditor,
      openNoteEditor,
      closeNoteEditor,
      preview,
      openPreview,
      closePreview,
      image,
      openImage,
      closeImage,
      shareOpen,
      openShare,
      closeShare,
      navOpen,
      openNav,
      closeNav,
    }),
    [
      form,
      openForm,
      closeForm,
      noteEditor,
      openNoteEditor,
      closeNoteEditor,
      preview,
      openPreview,
      closePreview,
      image,
      openImage,
      closeImage,
      shareOpen,
      openShare,
      closeShare,
      navOpen,
      openNav,
      closeNav,
    ],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiContextValue {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi must be used within a UiProvider');
  return ctx;
}
