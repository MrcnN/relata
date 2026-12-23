import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AuthPage } from './pages/AuthPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { EditorPage } from './pages/EditorPage.jsx';
import { ShareViewPage } from './pages/ShareViewPage.jsx';
import { useAuthStore } from './store/useAuthStore.js';
import { useSchemaStore } from './store/useSchemaStore.js';

function extractShareSlug(pathname) {
  const match = String(pathname || '').match(/^\/share\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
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

  if (shareSlugRoute) {
    return <ShareViewPage slug={shareSlugRoute} onNavigateHome={navigateHome} />;
  }

  if (isBootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-relata-dark-canvas text-relata-white">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-relata-eyebrow" aria-hidden="true" />
          <span>Oturum kontrol ediliyor...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (!activeProjectId) {
    return <DashboardPage onOpenProject={(project) => loadProject(project)} />;
  }

  return (
    <EditorPage
      onBackToDashboard={() => clearActiveProject()}
      onPreviewShare={(slug) => navigateToShare(slug)}
    />
  );
}
