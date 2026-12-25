import { Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuthStore } from './store/useAuthStore.js';
import { useSchemaStore } from './store/useSchemaStore.js';

const AuthPage = lazy(() =>
  import('./pages/AuthPage.jsx').then((m) => ({ default: m.AuthPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
const EditorPage = lazy(() =>
  import('./pages/EditorPage.jsx').then((m) => ({ default: m.EditorPage }))
);
const ShareViewPage = lazy(() =>
  import('./pages/ShareViewPage.jsx').then((m) => ({ default: m.ShareViewPage }))
);

function extractShareSlug(pathname) {
  const match = String(pathname || '').match(/^\/share\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function FullscreenLoader({ message }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-relata-dark-canvas text-relata-white">
      <div className="flex items-center gap-2.5 text-sm font-medium">
        <Loader2 className="h-5 w-5 animate-spin text-relata-eyebrow" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [shareSlugRoute, setShareSlugRoute] = useState(() =>
    extractShareSlug(window.location.pathname)
  );

  const user = useAuthStore((state) => state.user);
  const isBootstrapping = useAuthStore((state) => state.isBootstrapping);
  const bootstrapAuth = useAuthStore((state) => state.bootstrapAuth);

  const activeProjectId = useSchemaStore((state) => state.activeProjectId);
  const loadProject = useSchemaStore((state) => state.loadProject);
  const clearActiveProject = useSchemaStore((state) => state.clearActiveProject);

  useEffect(() => {
    const handlePopState = () => {
      setShareSlugRoute(extractShareSlug(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!shareSlugRoute) {
      bootstrapAuth();
    }
  }, [shareSlugRoute, bootstrapAuth]);

  const navigateToShare = (slug) => {
    window.history.pushState({}, '', `/share/${encodeURIComponent(slug)}`);
    setShareSlugRoute(slug);
  };

  const navigateHome = () => {
    window.history.pushState({}, '', '/');
    setShareSlugRoute(null);
  };

  let view = null;

  if (shareSlugRoute) {
    view = <ShareViewPage slug={shareSlugRoute} onNavigateHome={navigateHome} />;
  } else if (isBootstrapping) {
    return <FullscreenLoader message="Oturum kontrol ediliyor..." />;
  } else if (!user) {
    view = <AuthPage />;
  } else if (!activeProjectId) {
    view = <DashboardPage onOpenProject={(project) => loadProject(project)} />;
  } else {
    view = (
      <EditorPage
        onBackToDashboard={() => clearActiveProject()}
        onPreviewShare={(slug) => navigateToShare(slug)}
      />
    );
  }

  return <Suspense fallback={<FullscreenLoader message="Ekran yükleniyor..." />}>{view}</Suspense>;
}
