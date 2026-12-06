import { lazy, Suspense, useEffect } from 'react';
import { Providers } from './providers';
import { Sidebar } from '@presentation/components/layout/Sidebar';
import { Topbar } from '@presentation/components/layout/Topbar';
import { MobileDrawer } from '@presentation/components/layout/MobileDrawer';
import { DashboardTaskDetail } from '@presentation/components/dashboard/TaskDetail';
import { Modal } from '@presentation/components/ui/Modal';
import { NoteEditorModal } from '@presentation/components/notes/NoteEditorModal';
import { PreviewModal } from '@presentation/components/ui/PreviewModal';
import { ImageViewer } from '@presentation/components/ui/ImageViewer';
import { ShareModal } from '@presentation/components/ShareModal';
import { AuthGate } from '@presentation/components/AuthGate';
import { DashboardPage } from '@presentation/pages/DashboardPage';
import { VendorsPage } from '@presentation/pages/VendorsPage';
import { BudgetPage } from '@presentation/pages/BudgetPage';
import { TasksPage } from '@presentation/pages/TasksPage';
import { ShoppingPage } from '@presentation/pages/ShoppingPage';
import { SeserahanPage } from '@presentation/pages/SeserahanPage';
import { ContactsPage } from '@presentation/pages/ContactsPage';
import { GuestsPage } from '@presentation/pages/GuestsPage';
import { NotesPage } from '@presentation/pages/NotesPage';
import { ReportsPage } from '@presentation/pages/ReportsPage';
import { SettingsPage } from '@presentation/pages/SettingsPage';
import { usePlan } from '@presentation/state/PlanStore';
import { useNav } from '@presentation/state/NavStore';
import { useUi } from '@presentation/state/UiStore';
import { useAccount } from '@presentation/state/AccountStore';
import { useForms } from '@presentation/hooks/useForms';

const UsersAdminPage = lazy(() => import('@presentation/pages/UsersAdminPage'));

const PAGE_COMPONENTS = {
  dashboard: DashboardPage,
  vendors: VendorsPage,
  budget: BudgetPage,
  tasks: TasksPage,
  shopping: ShoppingPage,
  seserahan: SeserahanPage,
  contacts: ContactsPage,
  guests: GuestsPage,
  notes: NotesPage,
  reports: ReportsPage,
  settings: SettingsPage,
} as const;

function Shell() {
  const { state } = usePlan();
  const { page, go, selectedTaskId } = useNav();
  const account = useAccount();
  const {
    form,
    closeForm,
    noteEditor,
    shareOpen,
    closeShare,
    openForm,
  } = useUi();
  const { taskForm } = useForms();

  const isAdmin = account.user?.role === 'admin';

  useEffect(() => {
    if (page === 'users' && !isAdmin) {
      go('dashboard');
    }
  }, [go, isAdmin, page]);

  const effectivePage = page === 'users' && !isAdmin ? 'dashboard' : page;
  const Page = effectivePage === 'users' ? null : PAGE_COMPONENTS[effectivePage];
  const selectedTask =
    state.tasks.find((task) => task.id === selectedTaskId) ?? state.tasks[0];

  return (
    <>
      <div id="app-shell" className="flex h-[100dvh] overflow-hidden">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="flex min-h-0 flex-1">
            <section
              key={effectivePage}
              className="fade-in min-w-0 flex-1 overflow-auto pt-6 pl-[1.625rem] pr-[calc(1.625rem+var(--sa-right))] pb-[calc(2.5rem+var(--sa-bottom))] max-[860px]:pt-[18px] max-[860px]:pl-[calc(1rem+var(--sa-left))] max-[860px]:pr-[calc(1rem+var(--sa-right))]"
            >
              {effectivePage === 'users' && isAdmin ? (
                <Suspense fallback={<div className="py-12 text-center text-sm text-muted">…</div>}>
                  <UsersAdminPage />
                </Suspense>
              ) : (
                Page && <Page />
              )}
            </section>
            {effectivePage === 'dashboard' && (
              <DashboardTaskDetail task={selectedTask} onEdit={(task) => openForm(taskForm(task))} />
            )}
          </div>
        </main>
      </div>

      <MobileDrawer />

      {form && <Modal form={form} onClose={closeForm} />}
      {noteEditor && <NoteEditorModal />}
      <PreviewModal />
      {shareOpen && <ShareModal onClose={closeShare} />}
      <ImageViewer />
    </>
  );
}

export function App() {
  return (
    <Providers>
      <AuthGate>
        <Shell />
      </AuthGate>
    </Providers>
  );
}
